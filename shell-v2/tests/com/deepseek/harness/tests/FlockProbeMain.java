package com.deepseek.harness.tests;

import java.io.RandomAccessFile;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;

/**
 * 独立 JVM 直接对锁文件做 FileChannel.tryLock（fcntl 记录锁），证明桥持有的锁是真实
 * 内核文件锁而不是进程内 Map：另进程拿不到就打印 BUSY，能拿到就打印 GOT。
 */
public final class FlockProbeMain {

    public static void main(String[] args) throws Exception {
        RandomAccessFile raf = new RandomAccessFile(args[0], "rw");
        FileChannel channel = raf.getChannel();
        FileLock lock = channel.tryLock(0L, Long.MAX_VALUE, false);
        if (lock == null) {
            System.out.println("BUSY");
        } else {
            System.out.println("GOT");
            lock.release();
        }
        channel.close();
        raf.close();
    }
}
