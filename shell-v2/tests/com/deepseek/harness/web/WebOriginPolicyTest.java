package com.deepseek.harness.web;

/** WebOriginPolicy 纯逻辑单测。 */
public final class WebOriginPolicyTest {

    private static int checks = 0;
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        checks++;
        if (ok) {
            System.out.println("ok   " + name);
        } else {
            failures++;
            System.out.println("FAIL " + name);
        }
    }

    public static void main(String[] args) {
        int port = 3080;

        check("engine 127.0.0.1", WebOriginPolicy.isEngineOrigin("http://127.0.0.1:3080/", port));
        check("engine localhost", WebOriginPolicy.isEngineOrigin("http://localhost:3080/a/b?x=1", port));
        check("engine ipv6", WebOriginPolicy.isEngineOrigin("http://[::1]:3080/", port));
        check("https rejected", !WebOriginPolicy.isEngineOrigin("https://127.0.0.1:3080/", port));
        check("wrong port rejected", !WebOriginPolicy.isEngineOrigin("http://127.0.0.1:3082/", port));
        check("userinfo rejected", !WebOriginPolicy.isEngineOrigin("http://u:p@127.0.0.1:3080/", port));
        check("external host rejected", !WebOriginPolicy.isEngineOrigin("https://example.com/", port));
        check("suffix host rejected", !WebOriginPolicy.isEngineOrigin("http://127.0.0.1.evil.example:3080/", port));
        check("subpath allowed", WebOriginPolicy.isEngineOrigin("http://127.0.0.1:3080/api/x", port));

        check("asset fallback allowed", WebOriginPolicy.isAllowedMainFrame("file:///android_asset/fallback.html", port));
        check("file outside asset rejected", !WebOriginPolicy.isAllowedMainFrame("file:///sdcard/x.html", port));
        check("engine not trusted for fallback", !WebOriginPolicy.isFallbackAsset("http://127.0.0.1:3080/"));
        check("trusted engine", WebOriginPolicy.isTrustedDocument("http://127.0.0.1:3080/", port));
        check("fallback not trusted bridge doc", !WebOriginPolicy.isTrustedDocument("file:///android_asset/fallback.html", port));

        check("classify internal engine", WebOriginPolicy.classify("http://127.0.0.1:3080/", port)
                == WebOriginPolicy.Navigation.INTERNAL);
        check("classify external", WebOriginPolicy.classify("https://example.com/", port)
                == WebOriginPolicy.Navigation.EXTERNAL);
        check("classify internal fallback", WebOriginPolicy.classify("file:///android_asset/fallback.html", port)
                == WebOriginPolicy.Navigation.INTERNAL);

        check("subframe blob document", WebOriginPolicy.isSubframeInternalDocument("blob:http://127.0.0.1:3080/x"));
        check("subframe about document", WebOriginPolicy.isSubframeInternalDocument("about:srcdoc"));
        check("subframe data document", WebOriginPolicy.isSubframeInternalDocument("data:text/html,x"));
        check("subframe http not internal document",
                !WebOriginPolicy.isSubframeInternalDocument("https://example.com/"));

        System.out.println(failures == 0 ? "WebOriginPolicyTest ALL PASS (" + checks + " checks)"
                : "WebOriginPolicyTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }
}
