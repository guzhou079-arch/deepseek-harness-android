package com.deepseek.harness.web;

/** FileChooserAcceptPolicy 纯逻辑单测。 */
public final class FileChooserAcceptPolicyTest {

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
        check("empty array means image", FileChooserAcceptPolicy.wantsImage(new String[0]));
        check("null array means image", FileChooserAcceptPolicy.wantsImage(null));
        check("empty item means image", FileChooserAcceptPolicy.wantsImage(new String[]{""}));
        check("wildcard means image", FileChooserAcceptPolicy.wantsImage(new String[]{"*/*"}));
        check("image mime", FileChooserAcceptPolicy.wantsImage(new String[]{"image/*"}));
        check("image mime uppercase", FileChooserAcceptPolicy.wantsImage(new String[]{"IMAGE/PNG"}));
        check("image mime padded", FileChooserAcceptPolicy.wantsImage(new String[]{" image/jpeg "}));
        check("image extensions", FileChooserAcceptPolicy.wantsImage(new String[]{".jpg,.jpeg,.png"}));
        check("heic extension", FileChooserAcceptPolicy.wantsImage(new String[]{".heic"}));
        check("zip mime rejected", !FileChooserAcceptPolicy.wantsImage(new String[]{"application/zip"}));
        check("zip extension rejected", !FileChooserAcceptPolicy.wantsImage(new String[]{".zip"}));
        check("any binary rejected", !FileChooserAcceptPolicy.wantsImage(new String[]{"application/octet-stream"}));
        check("text rejected", !FileChooserAcceptPolicy.wantsImage(new String[]{"text/plain"}));
        check("mixed image wins", FileChooserAcceptPolicy.wantsImage(
                new String[]{"application/zip", "image/png"}));
        check("null item mixed accepted", FileChooserAcceptPolicy.wantsImage(
                new String[]{"application/zip", null}));

        System.out.println(failures == 0 ? "FileChooserAcceptPolicyTest ALL PASS (" + checks + " checks)"
                : "FileChooserAcceptPolicyTest FAILURES " + failures + "/" + checks);
        if (failures != 0) System.exit(1);
    }
}
