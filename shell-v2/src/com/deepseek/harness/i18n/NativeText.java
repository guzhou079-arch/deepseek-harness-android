package com.deepseek.harness.i18n;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.content.res.Configuration;
import android.os.Build;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;

/**
 * 原生壳的显示层本地化。
 *
 * 壳里很多界面文案是直接写在 Java 里的历史遗留。这里不做源码级替换，而是在
 * 显示边界用 locale 词典按最长匹配翻译：
 *   - Activity 的 View 树（全局布局监听，覆盖程序化创建的 TextView）；
 *   - 平台 Dialog 经 LayoutInflater 创建的 TextView/Button；
 *   - 通过 dshshell 桥交给 Web 设置页的 CtlExtras JSON 字符串值。
 * 词典来自 assets/i18n/native-<lang>.json（中文原文 → 译文），中文语言不查词典。
 * 语言优先取 __DSH_LOCALE__ 桥回写的偏好；没有时按系统语言并回退英文。
 */
public final class NativeText {
    private static final String TAG = "NativeText";
    private static final String PREFS = "dsh_native_locale";
    private static final String KEY = "preference";
    private static final String ASSET_PREFIX = "i18n/native-";
    private static final String[] SUPPORTED = {"zh", "en", "ja", "es", "fr", "de", "ru", "pt"};
    private static final Object LOCK = new Object();
    private static final Map<String, Pack> PACKS = new HashMap<String, Pack>();
    private static final Map<String, String> SYSTEM_FALLBACKS = new HashMap<String, String>();

    private static final class Pack {
        final Map<String, String> exact;
        final TrieNode root;

        Pack(Map<String, String> exact, TrieNode root) {
            this.exact = exact;
            this.root = root;
        }
    }

    private static final class TrieNode {
        final Map<Character, TrieNode> children = new HashMap<Character, TrieNode>();
        String value;
        boolean spaceBefore;
        boolean spaceAfter;
    }

    private NativeText() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static String normalize(String tag) {
        if (tag == null) return null;
        String t = tag.trim().toLowerCase(Locale.US).replace('_', '-');
        if (t.isEmpty()) return null;
        int cut = t.indexOf('-');
        if (cut > 0) t = t.substring(0, cut);
        for (String s : SUPPORTED) if (s.equals(t)) return s;
        return null;
    }

    /** 原生界面当前使用的语言；没有持久偏好时取系统首选受支持语言，否则英文。 */
    public static String language(Context ctx) {
        String stored = null;
        try { stored = normalize(prefs(ctx).getString(KEY, null)); } catch (Throwable ignored) {}
        if (stored != null) return stored;
        String sys = systemLanguage(ctx);
        return sys == null ? "en" : sys;
    }

    public static String storedPreference(Context ctx) {
        try {
            String raw = prefs(ctx).getString(KEY, null);
            return normalize(raw);
        } catch (Throwable ignored) {
            return null;
        }
    }

    public static void setPreference(Context ctx, String locale) {
        String n = normalize(locale);
        if (n == null) return;
        try {
            prefs(ctx).edit().putString(KEY, n).apply();
        } catch (Throwable ignored) {}
    }

    private static String systemLanguage(Context ctx) {
        if (ctx == null) return null;
        try {
            Configuration cfg = ctx.getResources().getConfiguration();
            if (Build.VERSION.SDK_INT >= 24) {
                android.os.LocaleList list = cfg.getLocales();
                for (int i = 0; i < list.size(); i++) {
                    String n = normalize(list.get(i).getLanguage());
                    if (n != null) return n;
                }
            }
            Locale l = cfg.locale;
            if (l != null) return normalize(l.getLanguage());
        } catch (Throwable ignored) {}
        return null;
    }

    /** 供 __DSH_LOCALE__.read() 使用的系统语言顺序。 */
    public static JSONArray systemLanguages(Context ctx) {
        JSONArray out = new JSONArray();
        try {
            Configuration cfg = ctx.getResources().getConfiguration();
            if (Build.VERSION.SDK_INT >= 24) {
                android.os.LocaleList list = cfg.getLocales();
                for (int i = 0; i < list.size(); i++) out.put(list.get(i).toLanguageTag());
            } else if (cfg.locale != null) {
                out.put(cfg.locale.toLanguageTag());
            }
        } catch (Throwable ignored) {}
        if (out.length() == 0) {
            try { out.put(Locale.getDefault().toLanguageTag()); } catch (Throwable ignored) {}
        }
        return out;
    }

    private static boolean hasCjk(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if ((c >= '\u3400' && c <= '\u9fff')
                    || (c >= '\u3000' && c <= '\u303f')
                    || (c >= '\uff00' && c <= '\uffef')) return true;
        }
        return false;
    }

    private static String readAsset(Context ctx, String asset) {
        InputStream in = null;
        try {
            AssetManager am = ctx.getApplicationContext().getAssets();
            in = am.open(asset);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) bo.write(buf, 0, n);
            return new String(bo.toByteArray(), "UTF-8");
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable ignored) {}
        }
    }

    private static Map<String, String> loadDictionary(Context ctx, String lang) {
        String raw = readAsset(ctx, ASSET_PREFIX + lang + ".json");
        if (raw == null) return null;
        try {
            JSONObject obj = new JSONObject(raw);
            Map<String, String> map = new HashMap<String, String>();
            Iterator<String> it = obj.keys();
            while (it.hasNext()) {
                String k = it.next();
                if (k == null || k.isEmpty()) continue;
                Object v = obj.opt(k);
                if (v instanceof String) map.put(k, (String) v);
            }
            return map;
        } catch (Throwable t) {
            Log.w(TAG, "native dictionary is not valid JSON: " + lang, t);
            return null;
        }
    }

    private static boolean trieEligible(String key) {
        if (key.length() >= 2) return true;
        char c = key.charAt(0);
        return !(c >= '\u3400' && c <= '\u9fff');
    }

    private static Pack pack(Context ctx, String lang) {
        synchronized (LOCK) {
            Pack cached = PACKS.get(lang);
            if (cached != null) return cached;
            Map<String, String> map = new HashMap<String, String>();
            // 非英文语言缺词时回退英文，而不是退回中文。
            if (!"en".equals(lang) && !"zh".equals(lang)) {
                Map<String, String> en = loadDictionary(ctx, "en");
                if (en != null) map.putAll(en);
            }
            Map<String, String> own = loadDictionary(ctx, lang);
            if (own != null) map.putAll(own);
            Pack p;
            if (map.isEmpty()) {
                p = new Pack(new HashMap<String, String>(), null);
            } else {
                TrieNode root = new TrieNode();
                for (Map.Entry<String, String> e : map.entrySet()) {
                    String key = e.getKey();
                    String value = e.getValue();
                    if (!trieEligible(key)) continue;
                    TrieNode node = root;
                    for (int i = 0; i < key.length(); i++) {
                        char c = key.charAt(i);
                        TrieNode next = node.children.get(c);
                        if (next == null) {
                            next = new TrieNode();
                            node.children.put(c, next);
                        }
                        node = next;
                    }
                    node.value = value;
                    node.spaceBefore = needsSpaceBefore(key, value);
                    node.spaceAfter = needsSpaceAfter(key, value);
                }
                p = new Pack(map, root);
            }
            PACKS.put(lang, p);
            return p;
        }
    }

    public static String translateString(Context ctx, String text) {
        if (text == null || text.isEmpty()) return text;
        String lang;
        try { lang = language(ctx); } catch (Throwable t) { return text; }
        Pack p;
        try { p = pack(ctx, lang); } catch (Throwable t) { return text; }
        if (p == null) return text;
        String direct = p.exact.get(text);
        if (direct != null) return direct;
        if (p.root == null || !hasCjk(text)) return text;
        StringBuilder out = new StringBuilder(text.length() + 16);
        int i = 0;
        int n = text.length();
        while (i < n) {
            TrieNode node = p.root;
            int j = i;
            String best = null;
            boolean bestBefore = false;
            boolean bestAfter = false;
            int bestEnd = -1;
            while (j < n) {
                TrieNode next = node.children.get(text.charAt(j));
                if (next == null) break;
                node = next;
                j++;
                if (node.value != null) {
                    best = node.value;
                    bestBefore = node.spaceBefore;
                    bestAfter = node.spaceAfter;
                    bestEnd = j;
                }
            }
            if (bestEnd > i) {
                if (bestBefore && out.length() > 0) {
                    char prev = out.charAt(out.length() - 1);
                    if (!Character.isWhitespace(prev) && prev != '(' && prev != '[' && prev != '{') out.append(' ');
                }
                out.append(best);
                if (bestAfter && bestEnd < n) {
                    char next = text.charAt(bestEnd);
                    if (!Character.isWhitespace(next) && ")]},.;:!?，。；：、）".indexOf(next) < 0) out.append(' ');
                }
                i = bestEnd;
            } else {
                out.append(text.charAt(i));
                i++;
            }
        }
        return out.toString();
    }

    /** 只按整串查词典，不做子串匹配；给可能混有用户内容的名字/路径类展示字段用。 */
    public static String translateStringExact(Context ctx, String text) {
        if (text == null || text.isEmpty()) return text;
        try {
            Pack p = pack(ctx, language(ctx));
            if (p == null) return text;
            String direct = p.exact.get(text);
            return direct != null ? direct : text;
        } catch (Throwable t) {
            return text;
        }
    }

    private static boolean needsSpaceAfter(String sourceKey, String target) {
        if (target == null || target.isEmpty()) return false;
        if (Character.isWhitespace(target.charAt(target.length() - 1))) return false;
        char last = target.charAt(target.length() - 1);
        if (last != ':' && last != ';' && last != ',') return false;
        char srcLast = sourceKey.charAt(sourceKey.length() - 1);
        return srcLast == '：' || srcLast == '；' || srcLast == '，' || srcLast == '、';
    }

    private static boolean needsSpaceBefore(String sourceKey, String target) {
        if (target == null || target.isEmpty()) return false;
        if (Character.isWhitespace(target.charAt(0))) return false;
        if (target.charAt(0) != '(') return false;
        char srcFirst = sourceKey.charAt(0);
        return srcFirst == '（' || srcFirst == '(';
    }

    public static CharSequence translate(Context ctx, CharSequence source) {
        if (source == null) return null;
        if (source instanceof String) {
            String s = (String) source;
            String t = translateString(ctx, s);
            return t == s ? source : t;
        }
        String s = source.toString();
        String t = translateString(ctx, s);
        return t.equals(s) ? source : t;
    }

    public static void translateViewTree(View root) {
        translateViewTree(root, root == null ? null : root.getContext());
    }

    private static void translateViewTree(View view, Context ctx) {
        if (view == null || ctx == null) return;
        try {
            if (view instanceof TextView) {
                TextView tv = (TextView) view;
                if (!(view instanceof EditText)) {
                    CharSequence text = tv.getText();
                    CharSequence nt = translate(ctx, text);
                    if (nt != text && (text == null || !nt.equals(text))) {
                        // 这会丢 Span；原生页的文案基本都是纯文本。
                        tv.setText(nt);
                    }
                }
                CharSequence hint = tv.getHint();
                CharSequence nh = translate(ctx, hint);
                if (nh != hint && (hint == null || !nh.equals(hint))) tv.setHint(nh);
            }
            CharSequence desc = view.getContentDescription();
            CharSequence nd = translate(ctx, desc);
            if (nd != desc && (desc == null || !nd.equals(desc))) view.setContentDescription(nd);
            if (view instanceof ViewGroup) {
                ViewGroup g = (ViewGroup) view;
                for (int i = 0; i < g.getChildCount(); i++) translateViewTree(g.getChildAt(i), ctx);
            }
        } catch (Throwable ignored) {}
    }

    private static Object translateJsonValue(Context ctx, Object value) {
        if (value instanceof String) return translateString(ctx, (String) value);
        if (value instanceof JSONObject) {
            JSONObject in = (JSONObject) value;
            JSONObject out = new JSONObject();
            Iterator<String> it = in.keys();
            while (it.hasNext()) {
                String k = it.next();
                try { out.put(k, translateJsonValue(ctx, in.opt(k))); } catch (Throwable ignored) {}
            }
            return out;
        }
        if (value instanceof JSONArray) {
            JSONArray in = (JSONArray) value;
            JSONArray out = new JSONArray();
            for (int i = 0; i < in.length(); i++) {
                try { out.put(translateJsonValue(ctx, in.opt(i))); } catch (Throwable ignored) {}
            }
            return out;
        }
        return value;
    }

    /** 翻译 JSON 里的所有字符串值（不翻译键）。解析失败返回原文。 */
    public static String translateJson(Context ctx, String json) {
        if (json == null || json.isEmpty() || !hasCjk(json)) return json;
        try {
            Object value = new JSONTokener(json).nextValue();
            if (!(value instanceof JSONObject) && !(value instanceof JSONArray)) return json;
            Object out = translateJsonValue(ctx, value);
            return out instanceof JSONObject ? ((JSONObject) out).toString() : ((JSONArray) out).toString();
        } catch (Throwable ignored) {
            return json;
        }
    }

    /** Toast 由系统窗口绘制，不走 Activity 的 View 树；在各调用点统一走这里。 */
    public static void toast(Context ctx, CharSequence text, int duration) {
        try {
            Toast.makeText(ctx, translate(ctx, text), duration).show();
        } catch (Throwable ignored) {}
    }
}
