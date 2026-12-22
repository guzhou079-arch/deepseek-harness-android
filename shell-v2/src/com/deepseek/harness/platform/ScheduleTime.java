package com.deepseek.harness.platform;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * 定时任务的 when 解析（纯 Java，旧 MainActivity.handleScheduleRequest 的同一套格式）：
 * 纯数字 = 相对秒数；"HH:mm" = 今天/明天该时刻；"yyyy-MM-dd HH:mm[:ss]"（也接受 ISO 的 T）。
 */
public final class ScheduleTime {

    public static final class Parsed {
        public final long triggerAt;
        public final int dailyHour;
        public final int dailyMinute;
        public final int dailySecond;

        Parsed(long triggerAt, int dailyHour, int dailyMinute, int dailySecond) {
            this.triggerAt = triggerAt;
            this.dailyHour = dailyHour;
            this.dailyMinute = dailyMinute;
            this.dailySecond = dailySecond;
        }

        public boolean hasDailyTime() {
            return dailyHour >= 0;
        }
    }

    private ScheduleTime() {}

    public static boolean isNumeric(String s) {
        if (s == null || s.isEmpty()) return false;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch < '0' || ch > '9') return false;
        }
        return true;
    }

    /** 解析 when；格式错误/时间已过抛 IllegalArgumentException（中文原因直接给工具看）。 */
    public static Parsed parse(String when, long now) {
        if (when == null || when.trim().isEmpty()) {
            throw new IllegalArgumentException("缺少 when 参数（ISO 时间或相对秒数）");
        }
        String w = when.trim();
        if (isNumeric(w)) {
            long seconds;
            try {
                seconds = Long.parseLong(w);
            } catch (NumberFormatException bad) {
                throw new IllegalArgumentException("相对秒数必须是有效正整数");
            }
            if (seconds <= 0 || seconds > (Long.MAX_VALUE - now) / 1000L) {
                throw new IllegalArgumentException("相对秒数必须是有效正整数");
            }
            return new Parsed(now + seconds * 1000L, -1, 0, 0);
        }
        w = w.replace("T", " ").replace("Z", "");
        int hour = -1, minute = 0, second = 0;
        long at;
        try {
            if (w.length() <= 5) {
                SimpleDateFormat fmt = new SimpleDateFormat("HH:mm", Locale.US);
                fmt.setLenient(false);
                Date d = fmt.parse(w);
                Calendar cal = Calendar.getInstance();
                hour = cal.get(Calendar.HOUR_OF_DAY);
                minute = cal.get(Calendar.MINUTE);
                cal.setTime(d);
                hour = cal.get(Calendar.HOUR_OF_DAY);
                minute = cal.get(Calendar.MINUTE);
                Calendar today = Calendar.getInstance();
                today.setTimeInMillis(now);
                today.set(Calendar.HOUR_OF_DAY, hour);
                today.set(Calendar.MINUTE, minute);
                today.set(Calendar.SECOND, 0);
                today.set(Calendar.MILLISECOND, 0);
                at = today.getTimeInMillis();
                if (at <= now) {
                    today.add(Calendar.DAY_OF_MONTH, 1);
                    at = today.getTimeInMillis();
                }
            } else if (w.length() <= 16) {
                SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US);
                fmt.setLenient(false);
                at = fmt.parse(w).getTime();
                hour = Integer.parseInt(w.substring(11, 13));
                minute = Integer.parseInt(w.substring(14, 16));
            } else {
                SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US);
                fmt.setLenient(false);
                at = fmt.parse(w).getTime();
                hour = Integer.parseInt(w.substring(11, 13));
                minute = Integer.parseInt(w.substring(14, 16));
                second = Integer.parseInt(w.substring(17, 19));
            }
        } catch (ParseException bad) {
            throw new IllegalArgumentException("when 格式无法解析: " + when);
        } catch (RuntimeException bad) {
            throw new IllegalArgumentException("when 格式无法解析: " + when);
        }
        if (at <= now) throw new IllegalArgumentException("触发时间已过，请设置未来的时间");
        return new Parsed(at, hour, minute, second);
    }

    /** "多少分钟后" 文案（旧壳同款）。 */
    public static String describeDelay(long triggerAt, long now) {
        long secs = (triggerAt - now) / 1000L;
        if (secs >= 3600) return (secs / 3600) + "小时" + ((secs % 3600) / 60) + "分钟后";
        return (secs / 60) + "分钟后";
    }
}
