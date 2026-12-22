package com.deepseek.harness.platform;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * NFC 读卡中转状态（纯 Java）。默认不抢占 NFC：必须显式 arm，10 分钟 TTL 到点自动失效；
 * 历史最多 20 条；seq 单调递增。读卡的 reader mode 开关与标签解析在 Android 的 NfcController。
 */
public final class NfcState {

    public static final long ARM_TTL_MS = 10L * 60L * 1000L;
    public static final int MAX_HISTORY = 20;

    private final Object lock = new Object();
    private long armedAt = 0L;
    private long seq = 0L;
    private Map<String, Object> last;
    private final ArrayList<Map<String, Object>> history = new ArrayList<Map<String, Object>>();

    public boolean arm(long now) {
        synchronized (lock) {
            armedAt = now;
            return true;
        }
    }

    public void disarm() {
        synchronized (lock) {
            armedAt = 0L;
        }
    }

    public boolean isArmed(long now) {
        synchronized (lock) {
            return armedAt > 0L && (now - armedAt) < ARM_TTL_MS;
        }
    }

    public long armedLeftSec(long now) {
        synchronized (lock) {
            if (armedAt <= 0L) return 0L;
            long left = ARM_TTL_MS - (now - armedAt);
            return left > 0L ? left / 1000L : 0L;
        }
    }

    /** 记录一张解析好的标签（tag 为 Map），补上 seq 后返回该序号。 */
    public long record(Map<String, Object> tag) {
        Map<String, Object> item = new LinkedHashMap<String, Object>();
        if (tag != null) item.putAll(tag);
        synchronized (lock) {
            seq++;
            item.put("seq", Long.valueOf(seq));
            last = item;
            Map<String, Object> copy = new LinkedHashMap<String, Object>(item);
            history.add(0, copy);
            while (history.size() > MAX_HISTORY) history.remove(history.size() - 1);
            return seq;
        }
    }

    /** /nfc/last：sinceSeq < 0 表示「最近一次不管新旧」；否则只认 seq 更大的。 */
    public Map<String, Object> lastPage(long sinceSeq) {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        out.put("ok", Boolean.TRUE);
        synchronized (lock) {
            if (last == null) {
                out.put("has", Boolean.FALSE);
                out.put("count", Long.valueOf(seq));
                return out;
            }
            long s = last.get("seq") instanceof Number ? ((Number) last.get("seq")).longValue() : 0L;
            if (sinceSeq >= 0 && s <= sinceSeq) {
                out.put("has", Boolean.FALSE);
                out.put("count", Long.valueOf(seq));
                return out;
            }
            out.put("has", Boolean.TRUE);
            out.put("count", Long.valueOf(seq));
            out.put("tag", new LinkedHashMap<String, Object>(last));
            return out;
        }
    }

    public List<Map<String, Object>> history() {
        synchronized (lock) {
            List<Map<String, Object>> out = new ArrayList<Map<String, Object>>();
            for (int i = 0; i < history.size(); i++) out.add(new LinkedHashMap<String, Object>(history.get(i)));
            return out;
        }
    }

    /** 清空最近一次 + 历史（不动 arm 状态、不回退 seq）。 */
    public Map<String, Object> clear() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        synchronized (lock) {
            last = null;
            history.clear();
            out.put("ok", Boolean.TRUE);
            out.put("count", Long.valueOf(seq));
        }
        return out;
    }

    public long currentSeq() {
        synchronized (lock) {
            return seq;
        }
    }

    /** 最近一次标签的 UID（没有则空串）。 */
    public String lastIdHex() {
        synchronized (lock) {
            if (last == null) return "";
            Object v = last.get("idHex");
            return v instanceof String ? (String) v : "";
        }
    }

    public long lastAt() {
        synchronized (lock) {
            if (last == null) return 0L;
            Object v = last.get("at");
            return v instanceof Number ? ((Number) v).longValue() : 0L;
        }
    }
}
