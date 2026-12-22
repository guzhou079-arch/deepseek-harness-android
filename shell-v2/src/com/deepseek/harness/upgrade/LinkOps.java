package com.deepseek.harness.upgrade;

import java.io.File;

/**
 * 软链操作抽象：纯 Java 没有可移植的 readlink/symlink 接口，Android 侧走
 * android.system.Os，桌面单测走 java.nio.file。迁移与内核链接修复只依赖本接口。
 */
public interface LinkOps {

    boolean isSymlink(File f);

    boolean isBrokenSymlink(File f);

    String readLink(File f);

    boolean createSymlink(File link, String target);

    boolean deleteLink(File f);
}
