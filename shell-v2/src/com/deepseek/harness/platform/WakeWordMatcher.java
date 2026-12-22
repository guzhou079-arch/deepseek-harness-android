package com.deepseek.harness.platform;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 语音热词匹配（纯逻辑，旧 VoiceManager.rebuildWakeWordAliases/checkWakeWordMatch 的移植）。
 *
 * 输入识别文本，命中唤醒词后返回命中的词与它后面剩下的指令。内置同音/常见误识别扩展；
 * 多个候选同时命中时取最长词（旧实现遍历 HashSet，顺序不定，短词会先命中把指令切碎）。
 */
public final class WakeWordMatcher {

    public static final class Match {
        public final String wakeWord;
        public final String command;
        public final boolean hasCommand;

        public Match(String wakeWord, String command) {
            this.wakeWord = wakeWord == null ? "" : wakeWord;
            String c = command == null ? "" : command.trim();
            this.command = c;
            this.hasCommand = !c.isEmpty();
        }
    }

    private final String wakeWords;
    private final List<String> aliases;

    public WakeWordMatcher(String wakeWords) {
        this.wakeWords = wakeWords == null ? "" : wakeWords.trim();
        this.aliases = buildAliases(this.wakeWords);
    }

    public String wakeWords() {
        return wakeWords;
    }

    /** 当前参与匹配的全部别名（小写，按长度降序）。测试与诊断用。 */
    public List<String> aliases() {
        return aliases;
    }

    public Match match(String rawText) {
        if (rawText == null) return null;
        String text = rawText.trim();
        if (text.isEmpty()) return null;
        String lower = text.toLowerCase(Locale.ROOT);
        for (int i = 0; i < aliases.size(); i++) {
            String alias = aliases.get(i);
            if (alias.isEmpty()) continue;
            int idx = lower.indexOf(alias);
            if (idx < 0) continue;
            String command = text.substring(idx + alias.length()).trim();
            command = command.replaceAll("^[，,：:、\\s]+", "").trim();
            return new Match(alias, command);
        }
        return null;
    }

    private static List<String> buildAliases(String wakeWords) {
        Set<String> set = new LinkedHashSet<String>();
        if (wakeWords.isEmpty()) return new ArrayList<String>();
        String[] parts = wakeWords.split("[,，|/\\s]+");
        for (int i = 0; i < parts.length; i++) {
            String item = parts[i].trim().toLowerCase(Locale.ROOT);
            if (item.isEmpty()) continue;
            set.add(item);
            if (item.contains("小鲸鱼") || item.contains("小金鱼") || item.contains("小静")) {
                addAll(set, "小鲸鱼", "小金鱼", "小静鱼", "小金", "小鲸", "鲸鱼", "小静", "xiaojingyu");
            }
            if (item.contains("deepseek") || item.contains("deep") || item.contains("深度")) {
                addAll(set, "deepseek", "deep seek", "深度求索", "迪普西克", "地皮斯克", "deep", "seek");
            }
        }
        List<String> list = new ArrayList<String>(set);
        Collections.sort(list, new Comparator<String>() {
            public int compare(String a, String b) {
                int byLength = b.length() - a.length();
                if (byLength != 0) return byLength;
                return a.compareTo(b);
            }
        });
        return list;
    }

    private static void addAll(Set<String> set, String... values) {
        for (int i = 0; i < values.length; i++) set.add(values[i]);
    }
}
