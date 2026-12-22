package com.deepseek.harness.platform;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 特权命令里的「会改屏幕」的动作 → 屏幕操作条上的一句话。
 *
 * 旧实现只认命令开头那几种写法，`sh -c 'input tap …'`、`echo x; input tap …`、
 * `monkey`、`cmd activity`、`am start-activity`、`sendevent` 等都能绕过操作条。
 * 这里改为在整条命令里找命令边界上的屏幕动作（允许 sh -c/su -c 引号包裹与 ;/&&/| 复合），
 * 宁可偶尔多显示一条提示条，也不让真正的屏幕操作没有提示。
 */
public final class ShellOps {

    private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.DOTALL;
    private static final String BOUNDARY = "(?:^|[\\s;&|(`\"'])";
    private static final String TOKEN = "[^\\s;&|`\"'()]+";

    /** input [touchscreen] (tap|swipe|text|keyevent) [arg1 [arg2]] */
    private static final Pattern INPUT = Pattern.compile(
            BOUNDARY + "(?:/system/bin/)?input\\s+(?:touchscreen\\s+)?"
                    + "(tap|swipe|text|keyevent)(?:\\s+(" + TOKEN + ")(?:\\s+(" + TOKEN + "))?)?",
            FLAGS);
    private static final Pattern OPEN_APP = Pattern.compile(
            BOUNDARY + "(?:/system/bin/)?(?:am\\s+start(?:-activity)?(?:\\s|$|[;&|)`\"'])"
                    + "|cmd\\s+activity\\b|monkey(?:\\s|$|[;&|)`\"']))",
            FLAGS);
    private static final Pattern GENERIC_SCREEN = Pattern.compile(
            BOUNDARY + "(?:/system/bin/)?(?:sendevent|uiautomator)\\b",
            FLAGS);

    private ShellOps() {}

    public static String label(String command) {
        if (command == null) return null;
        String c = command.trim();
        if (c.isEmpty()) return null;

        Matcher input = INPUT.matcher(c);
        if (input.find()) {
            String action = input.group(1).toLowerCase(java.util.Locale.US);
            String arg1 = input.group(2);
            String arg2 = input.group(3);
            if ("tap".equals(action)) {
                String coords = "";
                if (arg1 != null && arg2 != null) coords = " (" + arg1 + ", " + arg2 + ")";
                else {
                    Matcher m = Pattern.compile("tap\\s+(-?\\d+)\\s+(-?\\d+)", FLAGS).matcher(c);
                    if (m.find()) coords = " (" + m.group(1) + ", " + m.group(2) + ")";
                }
                return "点按" + coords;
            }
            if ("swipe".equals(action)) return "滑动";
            if ("text".equals(action)) return "输入文字";
            String key = arg1 == null ? "" : arg1;
            if (key.startsWith("4") || key.toUpperCase(java.util.Locale.US).contains("BACK")) return "返回上一屏";
            if (key.startsWith("3") || key.toUpperCase(java.util.Locale.US).contains("HOME")) return "回到桌面";
            return "按键";
        }
        if (OPEN_APP.matcher(c).find()) return "打开应用";
        if (GENERIC_SCREEN.matcher(c).find()) return "操作屏幕";
        return null;
    }
}
