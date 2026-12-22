package com.deepseek.harness.platform;

import com.deepseek.harness.bridge.MiniJson;

import java.util.List;

/**
 * /cua/snapshot 的树文本拼装（纯 Java，桌面单测可跑）。
 *
 * 每个输出的节点分配一个快照内唯一的元素 id（e1、e2…），按深度缩进；
 * maxElements / maxDepth 是硬上限，超限时置 truncated 而不是悄悄截断。
 * 默认行：{@code [e1] Button text="设置" clickable @48,120 300x70}；
 * details=true 追加完整类名、包名、资源 id、动作名与 enabled/focused。
 */
public final class CuaTreeBuilder {

    public static final int MAX_TEXT_CHARS = 500;

    private final int maxElements;
    private final int maxDepth;
    private final int maxTextChars;
    private final boolean details;
    private final StringBuilder out = new StringBuilder();
    private int count = 0;
    private boolean truncated = false;

    public CuaTreeBuilder(int maxElements, int maxDepth, boolean details) {
        this(maxElements, maxDepth, details, MAX_TEXT_CHARS);
    }

    public CuaTreeBuilder(int maxElements, int maxDepth, boolean details, int maxTextChars) {
        if (maxElements < 1) throw new IllegalArgumentException("maxElements must be >= 1");
        if (maxDepth < 1) throw new IllegalArgumentException("maxDepth must be >= 1");
        if (maxTextChars < 1) throw new IllegalArgumentException("maxTextChars must be >= 1");
        this.maxElements = maxElements;
        this.maxDepth = maxDepth;
        this.maxTextChars = maxTextChars;
        this.details = details;
    }

    public int maxElements() { return maxElements; }

    public int maxDepth() { return maxDepth; }

    public boolean details() { return details; }

    public int elementCount() { return count; }

    public boolean truncated() { return truncated; }

    public boolean atLimit() { return count >= maxElements; }

    public void markTruncated() { truncated = true; }

    /**
     * 记录一个保留节点。返回分配到的元素编号（1 起）；深度超限或元素数已满返回 -1 并置 truncated。
     */
    public int add(int depth, String className, String text, String desc,
                   int x, int y, int w, int h,
                   boolean clickable, boolean editable, boolean scrollable, boolean checkable,
                   boolean checked, boolean selected, boolean enabled, boolean focused,
                   List<String> actions, String viewId, String packageName) {
        if (depth > maxDepth) {
            truncated = true;
            return -1;
        }
        if (count >= maxElements) {
            truncated = true;
            return -1;
        }
        count++;
        int id = count;
        int indent = Math.min(depth, maxDepth) * 2;
        for (int i = 0; i < indent; i++) out.append(' ');
        out.append("[e").append(id).append("] ").append(roleOf(className));
        String cleanText = clean(text);
        String cleanDesc = clean(desc);
        if (!cleanText.isEmpty()) {
            out.append(" text=");
            MiniJson.quote(out, cleanText);
        }
        if (!cleanDesc.isEmpty() && !cleanDesc.equals(cleanText)) {
            out.append(" desc=");
            MiniJson.quote(out, cleanDesc);
        }
        if (clickable) out.append(" clickable");
        if (editable) out.append(" editable");
        if (scrollable) out.append(" scrollable");
        if (checkable) out.append(" checkable");
        if (checked) out.append(" checked");
        if (selected) out.append(" selected");
        if (!enabled) out.append(" disabled");
        out.append(" @").append(x).append(',').append(y).append(' ').append(w).append('x').append(h);
        if (details) {
            out.append(" {class=");
            MiniJson.quote(out, className == null ? "" : className);
            out.append(" pkg=");
            MiniJson.quote(out, packageName == null ? "" : packageName);
            out.append(" id=");
            MiniJson.quote(out, viewId == null ? "" : viewId);
            out.append(" actions=[");
            if (actions != null) {
                for (int i = 0; i < actions.size(); i++) {
                    if (i > 0) out.append(',');
                    String action = actions.get(i);
                    out.append(action == null ? "" : action.replace(",", "\\,"));
                }
            }
            out.append("] enabled=").append(enabled).append(" focused=").append(focused).append('}');
        }
        out.append('\n');
        return id;
    }

    public String tree() {
        return out.toString();
    }

    /** android.widget.Button → Button；空类名回退 Node。 */
    public static String roleOf(String className) {
        if (className == null || className.isEmpty()) return "Node";
        int dot = className.lastIndexOf('.');
        String role = dot >= 0 ? className.substring(dot + 1) : className;
        return role.isEmpty() ? "Node" : role;
    }

    private String clean(String value) {
        if (value == null) return "";
        String s = value.trim();
        if (s.length() > maxTextChars) s = s.substring(0, maxTextChars) + "…";
        return s;
    }
}
