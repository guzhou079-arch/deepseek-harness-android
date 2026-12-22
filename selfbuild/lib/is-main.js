'use strict';
// 「这个模块是不是被直接当入口跑的」——统一判定，别再各写一遍。
//
// 为什么不能只比 realpath：本机 App 进程（u0_a253）看不到 /storage/emulated 这一层
// （/storage 是 drwx--x--- shell:everybody），于是 realpathSync('/sdcard/...') 逐段
// lstat 到 /storage/emulated 就 ENOENT。老写法 `realpathSync(argv[1]) === realpathSync(url)`
// 两侧都抛 → try/catch 版本静默返回 false → **整个脚本一行不跑、exit 0、门禁全假**，
// 不 catch 的版本直接崩在栈里。两种都不行。
//
// 为什么不能只比 path.resolve：/sdcard 是软链接，一侧被 Node 解成 /storage/emulated/0，
// 另一侧原样留着 → 恒为假（release-receipts.mjs 里那段注释记的就是这个坑）。
//
// 所以按 inode 比：statSync 走的是 FUSE 直查，上面那些路径都能通，且天然免疫软链接
// 与路径写法差异。stat 也失败时退回 path.resolve 比较（最差情况等于老行为）。
const fs = require('node:fs');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

function isMain(moduleUrl) {
  const self = moduleUrl || (require.main && require.main.filename);
  if (!self) return false;
  let selfPath;
  try { selfPath = self.startsWith('file:') ? fileURLToPath(self) : self; } catch { return false; }
  const argv1 = process.argv[1];
  if (!argv1) return false;
  try {
    const a = fs.statSync(argv1);
    const b = fs.statSync(selfPath);
    return a.ino === b.ino && a.dev === b.dev;
  } catch {
    return path.resolve(argv1) === path.resolve(selfPath);
  }
}

module.exports = { isMain };
