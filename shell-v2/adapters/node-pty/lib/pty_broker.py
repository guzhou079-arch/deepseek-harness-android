#!/usr/bin/env python3
"""Python PTY broker：给 Node 侧 node-pty 兼容包提供真 PTY（openpty + 行规程 + resize）。

为什么需要它：node-pty 是原生 addon，Android/bionic 没有预编译产物，仓库也不带 .node/.so。
旧垫片用管道冒充 PTY——没有行规程（回显靠 shim 自己编）、没有 resize、没有作业控制、跑不了
vim/top。这里用随包 Python3 的 pty 模块开真 /dev/pts，Node 只负责中转帧。

帧协议（Node 与 broker 的 stdin/stdout，二进制）：
    [4 字节大端长度 L][1 字节 type][payload]，L = 1 + len(payload)
type：
    Node -> broker: S spawn(JSON) / I 终端输入字节 / R resize(JSON) / K signal(JSON) / P pause / Q resume
    broker -> Node: O 终端输出字节 / X exit(JSON{exitCode,signal}) / E error(JSON{code,message})

握手（同步拿 pid）：启动参数 --handshake <path>。broker 把子进程 pid 写入该文件；
exec 失败时写 "ERROR:<msg>"。Node 侧同步轮询这个文件再返回 IPty.pid（node-pty 的 pid
必须在 spawn() 返回时就有，异步拿会破坏调用方对进程组/前台的判断）。

环境与子进程：spawn 帧带 argv/cwd/env；broker 在子进程里 setsid + TIOCSCTTY 拿控制终端，
execvpe。输出读取线程阻塞在 master 上，子进程退出（EIO）后 waitpid 上报 X 帧。
"""
import errno
import fcntl
import json
import os
import pty
import select
import signal
import struct
import sys
import termios
import threading
import time

HANDSHAKE = None
OUT_LOCK = threading.Lock()
PAUSED = threading.Event()
CHILD_PID = 0
MASTER_FD = -1
SPAWNED = False


def write_all(fd, data):
    view = memoryview(data)
    while view:
        n = os.write(fd, view)
        view = view[n:]


def write_frame(ftype, payload=b""):
    body = ftype.encode("ascii") + payload
    frame = struct.pack(">I", len(body)) + body
    with OUT_LOCK:
        write_all(1, frame)


def send_json(ftype, obj):
    write_frame(ftype, json.dumps(obj, separators=(",", ":")).encode("utf-8"))


def read_exact(fd, n):
    chunks = []
    got = 0
    while got < n:
        try:
            part = os.read(fd, n - got)
        except OSError as e:
            if e.errno == errno.EINTR:
                continue
            raise
        if not part:
            return None
        chunks.append(part)
        got += len(part)
    return b"".join(chunks)


def read_frame(fd):
    head = read_exact(fd, 4)
    if head is None:
        return None
    length = struct.unpack(">I", head)[0]
    if length < 1 or length > 64 * 1024 * 1024:
        return ("!", b"")
    body = read_exact(fd, length)
    if body is None:
        return None
    return (chr(body[0]), body[1:])


def set_winsize(fd, cols, rows):
    if cols <= 0 or rows <= 0:
        return
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))


def write_handshake(text):
    if not HANDSHAKE:
        return
    tmp = HANDSHAKE + ".tmp"
    try:
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try:
            write_all(fd, (text + "\n").encode("utf-8"))
        finally:
            os.close(fd)
        os.replace(tmp, HANDSHAKE)
    except OSError:
        pass


def spawn_child(spec):
    global CHILD_PID, MASTER_FD, SPAWNED
    argv = spec.get("argv")
    if not isinstance(argv, list) or not argv or not all(isinstance(a, str) and a for a in argv):
        raise ValueError("spawn argv must be a non-empty list of strings")
    cwd = spec.get("cwd") or None
    env = spec.get("env")
    if env is not None:
        env = {str(k): str(v) for k, v in env.items()}
    cols = int(spec.get("cols") or 80)
    rows = int(spec.get("rows") or 24)

    master, slave = pty.openpty()
    set_winsize(master, cols, rows)
    err_r, err_w = os.pipe()
    # err_w 保持 CLOEXEC：exec 成功它自动关掉，父进程读 err_r 立刻 EOF；exec 失败才写回原因。
    pid = os.fork()
    if pid == 0:
        # 子进程：拿控制终端 → 重定向 stdio → chdir → exec；exec 失败把原因写回 err 管道。
        try:
            os.close(err_r)
            os.close(master)
            os.setsid()
            try:
                fcntl.ioctl(slave, termios.TIOCSCTTY, 0)
            except OSError:
                pass
            os.dup2(slave, 0)
            os.dup2(slave, 1)
            os.dup2(slave, 2)
            if slave > 2:
                os.close(slave)
            if cwd:
                os.chdir(cwd)
            clean_env = dict(env) if env is not None else dict(os.environ)
            os.execvpe(argv[0], argv, clean_env)
        except BaseException as exc:  # noqa: BLE001 - 任何 exec 前失败都要报给父进程
            try:
                write_all(err_w, (str(exc) + "\n").encode("utf-8"))
            except OSError:
                pass
            os._exit(127)
    # 父进程
    os.close(slave)
    os.close(err_w)
    err_data = b""
    while True:
        try:
            chunk = os.read(err_r, 512)
        except OSError as e:
            if e.errno == errno.EINTR:
                continue
            break
        if not chunk:
            break
        err_data += chunk
    os.close(err_r)
    if err_data:
        try:
            os.kill(pid, signal.SIGKILL)
        except OSError:
            pass
        try:
            os.waitpid(pid, 0)
        except OSError:
            pass
        raise RuntimeError("exec failed: " + err_data.decode("utf-8", "replace").strip())
    CHILD_PID = pid
    MASTER_FD = master
    SPAWNED = True
    write_handshake(str(pid))


def output_reader():
    global CHILD_PID
    fd = MASTER_FD
    while True:
        while PAUSED.is_set():
            time.sleep(0.02)
        try:
            ready, _, _ = select.select([fd], [], [], 0.2)
        except OSError:
            break
        if not ready:
            continue
        try:
            data = os.read(fd, 65536)
        except OSError as e:
            if e.errno == errno.EINTR:
                continue
            data = b""  # EIO：从端全关（子进程退出）
        if not data:
            break
        try:
            write_frame("O", data)
        except OSError:
            break
    code, sig = 0, 0
    try:
        _, status = os.waitpid(CHILD_PID, 0)
        if os.WIFEXITED(status):
            code = os.WEXITSTATUS(status)
        elif os.WIFSIGNALED(status):
            sig = os.WTERMSIG(status)
    except OSError:
        pass
    try:
        os.close(fd)
    except OSError:
        pass
    try:
        send_json("X", {"exitCode": code, "signal": sig})
    except OSError:
        pass
    time.sleep(0.02)
    os._exit(0)


def signal_child(name):
    if not SPAWNED or CHILD_PID <= 0:
        return
    if isinstance(name, str):
        num = getattr(signal, name, None)
        if num is None:
            try:
                num = int(name)
            except ValueError:
                raise ValueError("unknown signal: " + name)
    else:
        num = int(name)
    try:
        os.kill(CHILD_PID, num)
    except OSError:
        pass


def cleanup_child():
    if not SPAWNED or CHILD_PID <= 0:
        return
    try:
        os.kill(CHILD_PID, signal.SIGHUP)
    except OSError:
        return
    deadline = time.time() + 0.4
    while time.time() < deadline:
        try:
            got, _ = os.waitpid(CHILD_PID, os.WNOHANG)
        except OSError:
            return
        if got:
            return
        time.sleep(0.02)
    try:
        os.kill(CHILD_PID, signal.SIGKILL)
    except OSError:
        pass


def on_term(_signum, _frame):
    cleanup_child()
    os._exit(0)


def main():
    global HANDSHAKE
    args = sys.argv[1:]
    for i, arg in enumerate(args):
        if arg == "--handshake" and i + 1 < len(args):
            HANDSHAKE = args[i + 1]
    signal.signal(signal.SIGHUP, on_term)
    signal.signal(signal.SIGTERM, on_term)
    signal.signal(signal.SIGINT, on_term)

    reader = None
    while True:
        frame = read_frame(0)
        if frame is None:
            # Node 走了：杀掉终端子进程，不留孤儿 shell/vim
            cleanup_child()
            os._exit(0)
        ftype, payload = frame
        try:
            if ftype == "S":
                if SPAWNED:
                    raise RuntimeError("session already spawned")
                spec = json.loads(payload.decode("utf-8"))
                spawn_child(spec)
                if reader is None:
                    reader = threading.Thread(target=output_reader, name="pty-reader", daemon=True)
                    reader.start()
            elif ftype == "I":
                if SPAWNED:
                    write_all(MASTER_FD, payload)
            elif ftype == "R":
                if SPAWNED:
                    spec = json.loads(payload.decode("utf-8"))
                    set_winsize(MASTER_FD, int(spec.get("cols") or 0), int(spec.get("rows") or 0))
            elif ftype == "K":
                spec = json.loads(payload.decode("utf-8"))
                signal_child(spec.get("signal"))
            elif ftype == "P":
                PAUSED.set()
            elif ftype == "Q":
                PAUSED.clear()
            else:
                raise ValueError("unknown frame type: " + repr(ftype))
        except Exception as exc:  # noqa: BLE001 - 单帧失败回 E 帧，不让 broker 整个炸掉
            try:
                send_json("E", {"code": "SPAWN_FAILED" if ftype == "S" else "BROKER_ERROR", "message": str(exc)})
            except OSError:
                pass
            if ftype == "S" and not SPAWNED:
                write_handshake("ERROR:" + str(exc))
                time.sleep(0.02)
                os._exit(2)


if __name__ == "__main__":
    main()
