package com.deepseek.harness.platform;

import android.app.Activity;
import android.content.Context;
import android.nfc.NdefMessage;
import android.nfc.NdefRecord;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.tech.Ndef;
import android.nfc.tech.NdefFormatable;
import android.os.Bundle;

import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * NFC 读卡（t070）：NfcAdapter reader mode 只能由前台 Activity 开，所以由 ShellActivity 在
 * onResume/onPause 时调 syncReaderMode；标签解析在后台线程完成，写入纯类 NfcState。
 * 默认不抢占 NFC：只有显式 arm 且 App 在前台时才开 reader mode，10 分钟 TTL 到点失效。
 */
public final class NfcController implements NfcRoute.Backend {

    private static final int MAX_PAYLOAD_B64 = 4096;
    private static final String[] URI_PREFIXES = {
            "", "http://www.", "https://www.", "http://", "https://", "tel:", "mailto:",
            "ftp://anonymous:anonymous@", "ftp://ftp.", "ftps://", "sftp://", "smb://",
            "nfs://", "ftp://", "dav://", "news:", "telnet://", "imap:", "rtsp://",
            "urn:", "pop:", "sip:", "sips:", "tftp://", "btspp://", "btl2cap://",
            "btgoep://", "tcpobex://", "irdaobex://", "file://", "urn:epc:id:",
            "urn:epc:tag:", "urn:epc:pat:", "urn:epc:raw:", "urn:epc:", "urn:nfc:"
    };

    private final Context app;
    private final NfcState state;
    private volatile Activity activity;
    private volatile boolean readerActive = false;

    public NfcController(Context context, NfcState state) {
        this.app = context.getApplicationContext();
        this.state = state;
    }

    public void attach(Activity a) {
        activity = a;
        syncReaderMode();
    }

    public void detach() {
        activity = null;
        syncReaderMode();
    }

    public void onResume(Activity a) {
        activity = a;
        syncReaderMode();
    }

    public void onPause() {
        syncReaderMode();
    }

    public void syncReaderMode() {
        NfcAdapter adapter = null;
        try {
            adapter = NfcAdapter.getDefaultAdapter(app);
        } catch (Throwable ignored) {
        }
        Activity a = activity;
        if (adapter == null || a == null || a.isFinishing()) {
            readerActive = false;
            return;
        }
        boolean want = state.isArmed(System.currentTimeMillis()) && AppForeground.is();
        try {
            if (want && !readerActive) {
                Bundle options = new Bundle();
                int flags = NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B
                        | NfcAdapter.FLAG_READER_NFC_F | NfcAdapter.FLAG_READER_NFC_V;
                adapter.enableReaderMode(a, new NfcAdapter.ReaderCallback() {
                    public void onTagDiscovered(final Tag tag) {
                        new Thread(new Runnable() {
                            public void run() {
                                recordTag(tag);
                            }
                        }, "nfc-tag").start();
                    }
                }, flags, options);
                readerActive = true;
            } else if (!want && readerActive) {
                adapter.disableReaderMode(a);
                readerActive = false;
            }
        } catch (Throwable ignored) {
            readerActive = false;
        }
    }

    // ---- NfcRoute.Backend ----

    public synchronized boolean setArm(boolean on) {
        if (on) {
            NfcAdapter adapter = null;
            try {
                adapter = NfcAdapter.getDefaultAdapter(app);
            } catch (Throwable ignored) {
            }
            if (adapter == null) return false;
        }
        syncReaderMode();
        return true;
    }

    public Map<String, Object> baseStatus() {
        Map<String, Object> out = new LinkedHashMap<String, Object>();
        boolean hardware = false;
        boolean enabled = false;
        try {
            NfcAdapter adapter = NfcAdapter.getDefaultAdapter(app);
            hardware = adapter != null;
            enabled = adapter != null && adapter.isEnabled();
        } catch (Throwable ignored) {
        }
        out.put("hardware", Boolean.valueOf(hardware));
        out.put("enabled", Boolean.valueOf(enabled));
        out.put("readerActive", Boolean.valueOf(readerActive));
        out.put("appForeground", Boolean.valueOf(AppForeground.is()));
        return out;
    }

    // ---- 标签解析 ----

    private void recordTag(Tag tag) {
        if (tag == null) return;
        try {
            state.record(tagToMap(tag));
        } catch (Throwable t) {
            Map<String, Object> o = new LinkedHashMap<String, Object>();
            o.put("at", Long.valueOf(System.currentTimeMillis()));
            o.put("parseError", String.valueOf(t.getMessage()));
            state.record(o);
        }
    }

    private static Map<String, Object> tagToMap(Tag tag) throws Exception {
        Map<String, Object> o = new LinkedHashMap<String, Object>();
        o.put("at", Long.valueOf(System.currentTimeMillis()));
        byte[] id = tag.getId();
        o.put("idHex", hex(id));
        o.put("idReversedHex", reverseHex(id));
        String[] tech = tag.getTechList();
        List<Object> names = new ArrayList<Object>();
        if (tech != null) {
            for (int i = 0; i < tech.length; i++) {
                String t = tech[i];
                if (t == null) continue;
                int dot = t.lastIndexOf('.');
                names.add(dot >= 0 ? t.substring(dot + 1) : t);
            }
        }
        o.put("tech", names);
        Ndef ndef = null;
        try {
            ndef = Ndef.get(tag);
        } catch (Throwable t) {
            o.put("ndefError", "get(Ndef) failed: " + t.getMessage());
        }
        if (ndef != null) {
            try {
                ndef.connect();
                o.put("ndefWritable", Boolean.valueOf(ndef.isWritable()));
                o.put("ndefMaxSize", Long.valueOf(ndef.getMaxSize()));
                NdefMessage msg = ndef.getNdefMessage();
                if (msg == null) {
                    o.put("ndefError", "标签已格式化但没有 NDEF 消息");
                } else {
                    Map<String, Object> nm = parseNdef(msg);
                    o.put("ndef", nm);
                    String text = firstOf(nm, "text");
                    String uri = firstOf(nm, "uri");
                    if (text != null) o.put("text", text);
                    if (uri != null) o.put("uri", uri);
                }
            } catch (Throwable t) {
                o.put("ndefError", String.valueOf(t.getMessage()));
            } finally {
                try { ndef.close(); } catch (Throwable ignored) {}
            }
        } else {
            try {
                if (NdefFormatable.get(tag) != null) o.put("ndefFormatable", Boolean.TRUE);
            } catch (Throwable ignored) {
            }
            if (!o.containsKey("ndefError")) {
                o.put("ndefError", "标签不是 NDEF 格式（只有 UID/技术列表可用）");
            }
        }
        return o;
    }

    private static Map<String, Object> parseNdef(NdefMessage msg) throws Exception {
        Map<String, Object> o = new LinkedHashMap<String, Object>();
        NdefRecord[] recs = msg.getRecords();
        o.put("recordCount", Long.valueOf(recs == null ? 0 : recs.length));
        byte[] raw = msg.toByteArray();
        o.put("size", Long.valueOf(raw == null ? 0 : raw.length));
        List<Object> arr = new ArrayList<Object>();
        if (recs != null) {
            for (int i = 0; i < recs.length; i++) arr.add(parseRecord(recs[i]));
        }
        o.put("records", arr);
        return o;
    }

    @SuppressWarnings("unchecked")
    private static String firstOf(Map<String, Object> ndef, String key) {
        Object recs = ndef.get("records");
        if (!(recs instanceof List)) return null;
        List<?> list = (List<?>) recs;
        for (int i = 0; i < list.size(); i++) {
            Object r = list.get(i);
            if (!(r instanceof Map)) continue;
            Object v = ((Map<String, Object>) r).get(key);
            if (v instanceof String && ((String) v).length() > 0) return (String) v;
        }
        return null;
    }

    private static Map<String, Object> parseRecord(NdefRecord r) {
        Map<String, Object> o = new LinkedHashMap<String, Object>();
        try {
            short tnf = r.getTnf();
            o.put("tnf", Long.valueOf(tnf));
            byte[] type = r.getType();
            byte[] payload = r.getPayload();
            if (type == null) type = new byte[0];
            if (payload == null) payload = new byte[0];
            String typeStr = new String(type, Charset.forName("US-ASCII"));
            o.put("type", typeStr);
            o.put("typeHex", hex(type));
            byte[] rid = r.getId();
            if (rid != null && rid.length > 0) o.put("idHex", hex(rid));
            String text = null, uri = null, mime = null, lang = null;
            if (tnf == NdefRecord.TNF_WELL_KNOWN && Arrays.equals(type, NdefRecord.RTD_TEXT)) {
                if (payload.length >= 1) {
                    int status = payload[0] & 0xFF;
                    int langLen = status & 0x3F;
                    boolean utf16 = (status & 0x80) != 0;
                    if (langLen + 1 <= payload.length) {
                        lang = new String(payload, 1, langLen, Charset.forName("US-ASCII"));
                        text = new String(payload, 1 + langLen, payload.length - 1 - langLen,
                                Charset.forName(utf16 ? "UTF-16" : "UTF-8"));
                    }
                }
            } else if (tnf == NdefRecord.TNF_WELL_KNOWN && Arrays.equals(type, NdefRecord.RTD_URI)) {
                if (payload.length >= 1) {
                    int p = payload[0] & 0xFF;
                    String prefix = p < URI_PREFIXES.length ? URI_PREFIXES[p] : "";
                    uri = prefix + new String(payload, 1, payload.length - 1, Charset.forName("UTF-8"));
                }
            } else if (tnf == NdefRecord.TNF_ABSOLUTE_URI) {
                uri = new String(type, Charset.forName("UTF-8"));
            } else if (tnf == NdefRecord.TNF_MIME_MEDIA) {
                mime = typeStr;
                if (typeStr.startsWith("text/") || typeStr.indexOf("json") >= 0 || typeStr.indexOf("xml") >= 0) {
                    text = new String(payload, Charset.forName("UTF-8"));
                }
            } else if (tnf == NdefRecord.TNF_EXTERNAL_TYPE) {
                text = new String(payload, Charset.forName("UTF-8"));
            }
            if (lang != null) o.put("lang", lang);
            if (text != null) o.put("text", text);
            if (uri != null) o.put("uri", uri);
            if (mime != null) o.put("mime", mime);
            o.put("payloadBytes", Long.valueOf(payload.length));
            if (payload.length > 0) {
                String b64 = ShareStore.base64(payload);
                if (b64.length() > MAX_PAYLOAD_B64) {
                    b64 = b64.substring(0, MAX_PAYLOAD_B64);
                    o.put("payloadTruncated", Boolean.TRUE);
                }
                o.put("payloadBase64", b64);
            }
        } catch (Throwable t) {
            o.put("recordError", String.valueOf(t.getMessage()));
        }
        return o;
    }

    private static String hex(byte[] b) {
        if (b == null) return "";
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (int i = 0; i < b.length; i++) {
            int v = b[i] & 0xFF;
            if (v < 16) sb.append('0');
            sb.append(Integer.toHexString(v));
        }
        return sb.toString();
    }

    private static String reverseHex(byte[] b) {
        if (b == null || b.length == 0) return "";
        byte[] r = new byte[b.length];
        for (int i = 0; i < b.length; i++) r[i] = b[b.length - 1 - i];
        return hex(r);
    }
}
