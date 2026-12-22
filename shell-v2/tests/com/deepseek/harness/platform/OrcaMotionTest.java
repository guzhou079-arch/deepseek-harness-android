package com.deepseek.harness.platform;

/** 无框架自测：只验证 OrcaMotion 的状态机与姿态，不依赖真实随机时刻。 */
public class OrcaMotionTest {
    private static final double DT = 1.0 / 120;
    private static int checks;

    public static void main(String[] args) {
        initialFrame();
        autoLoop();
        joinFramesAndReverse();
        stillStates();
        greetNod();
        blinkIndependence();
        longRun();
        System.out.println("OrcaMotionTest ok (" + checks + " checks)");
    }

    private static void initialFrame() {
        OrcaMotion m = new OrcaMotion(11);
        check(m.mode() == OrcaMotion.AUTO, "default mode auto");
        check(m.running(), "auto runs");
        check(m.blend() == 0f, "initial blend");
        check(m.tide() == 0f, "initial tide");
        check(m.whales.length == 2, "two whales");
        for (int i = 0; i < 2; i++) {
            OrcaMotion.Pose p = m.whales[i];
            check(finite(p.x) && finite(p.y) && finite(p.rotation) && finite(p.scale)
                    && finite(p.breath) && finite(p.tail) && finite(p.fin), "initial finite " + i);
            check(p.scale > 0f && p.scale < 0.002f, "initial scale " + i);
            near(p.breath, 1, 0.03, "initial breath " + i);
            check(!p.closed, "initial eyes open " + i);
        }
        check(m.whales[0].x < 0 && m.whales[1].x > 0, "initial blue left, black right");
        near(m.ringDegrees(), 1.7 * 180 / Math.PI, 1e-3, "ring angle in split");
        m.step(DT);
        check(m.blend() == 0f && m.tide() == 0f && m.mode() == OrcaMotion.AUTO, "step keeps split look");
    }

    private static void autoLoop() {
        OrcaMotion m = new OrcaMotion(21);
        int joins = 0;
        boolean full = false, zeroAfterJoin = false, tideMid = false;
        for (int n = 0; n < 34 * 120; n++) {
            m.step(DT);
            float b = m.blend();
            float t = m.tide();
            check(m.mode() == OrcaMotion.AUTO, "auto keeps mode");
            check(m.running(), "auto keeps running");
            check(b >= 0f && b <= 1f, "auto blend range");
            check(t >= 0f && t <= 1f, "auto tide range");
            if (b == 1f) {
                if (!full) {
                    full = true;
                    joins++;
                }
                near(m.whales[0].breath, 1, 1e-4, "sealed breath blue");
                near(m.whales[1].breath, 1, 1e-4, "sealed breath black");
                check(!m.whales[0].closed && !m.whales[1].closed, "sealed eyes masked");
            } else {
                full = false;
                if (joins > 0 && b == 0f) zeroAfterJoin = true;
            }
            if (t > 0f && t < 1f) tideMid = true;
        }
        check(joins >= 2, "auto cycles through join twice");
        check(zeroAfterJoin, "auto peels back to split");
        check(tideMid, "ring fades mid transition");
    }

    private static void joinFramesAndReverse() {
        OrcaMotion m = new OrcaMotion(31);
        m.select(OrcaMotion.JOIN);
        check(m.mode() == OrcaMotion.JOIN && m.running(), "manual join starts");
        int guard = 0;
        while (!(m.blend() > 0.6f && m.blend() < 1f) && guard++ < 1000) m.step(DT);
        check(m.blend() > 0.6f && m.blend() < 1f, "join reaches fade window");
        check(m.running(), "join still running during fade");
        for (int i = 0; i < 2; i++) {
            double k = (i == 0 ? 0.57 : 0.53) / 600;
            near(m.whales[i].scale, k, 1e-7, "lock scale " + i);
        }
        checkEye(m, 0, 242, 282, 415, 219, -0.002, -0.164);
        checkEye(m, 1, 218, 278, 397, 282, -0.056, 0.17);

        float beforeBlend = m.blend();
        Snapshot[] before = snapshot(m);
        m.select(OrcaMotion.SPLIT);
        check(m.mode() == OrcaMotion.SPLIT, "reverse to split");
        near(m.blend(), beforeBlend, 1e-6, "reverse blend no jump");
        assertSame(before, m, "reverse pose no jump");

        float last = m.blend();
        int n = 0;
        while (n++ < 600) {
            m.step(DT);
            float b = m.blend();
            check(Math.abs(b - last) < 0.04f, "reverse blend continuous");
            last = b;
            if (b == 0f) break;
        }
        check(last == 0f, "reverse fades back to split");
        stepFor(m, 5.0, DT);
        check(m.blend() == 0f && m.tide() == 0f, "reverse settles separated");
        check(m.mode() == OrcaMotion.SPLIT && m.running(), "reverse split stays free");

        // 手动 JOIN 走到尽头即停帧。
        OrcaMotion j = new OrcaMotion(32);
        j.select(OrcaMotion.JOIN);
        guard = 0;
        while (j.running() && guard++ < 1200) j.step(DT);
        check(guard < 1200 && !j.running(), "manual join freezes");
        check(j.mode() == OrcaMotion.JOIN && j.blend() == 1f && j.tide() == 0f, "frozen merged");
        j.step(1.0);
        check(!j.running() && j.blend() == 1f && j.mode() == OrcaMotion.JOIN, "frozen stays merged");

        j.select(OrcaMotion.SPLIT);
        check(j.mode() == OrcaMotion.SPLIT && j.running(), "split resumes from merged");
        check(j.blend() == 1f, "peel starts from merged alpha");
        near(j.tide(), 1, 1e-6, "peel starts with full ring");
        near(j.ringDegrees(), 0, 1e-3, "peel starts unrotated ring");
        stepFor(j, 0.3, DT);
        check(j.blend() > 0f && j.blend() < 1f, "peel fades out");
        stepFor(j, 5.0, DT);
        check(j.blend() == 0f && j.tide() == 0f && j.running() && j.mode() == OrcaMotion.SPLIT,
                "peel settles separated");

        // 分离途中反向选 JOIN：方向翻转，不重置位置，最后回到合一停帧。
        OrcaMotion r = new OrcaMotion(33);
        r.select(OrcaMotion.JOIN);
        finishJoin(r);
        r.select(OrcaMotion.SPLIT);
        stepFor(r, 0.2, DT);
        check(r.blend() > 0.2f && r.blend() < 1f, "peel mid blend");
        float midBlend = r.blend();
        Snapshot[] mid = snapshot(r);
        r.select(OrcaMotion.JOIN);
        check(r.mode() == OrcaMotion.JOIN && r.running(), "peel reverses to join");
        near(r.blend(), midBlend, 1e-6, "peel reverse blend no jump");
        assertSame(mid, r, "peel reverse pose no jump");
        guard = 0;
        while (r.running() && guard++ < 1200) r.step(DT);
        check(guard < 1200 && !r.running() && r.blend() == 1f && r.mode() == OrcaMotion.JOIN,
                "peel reverse reseals");
    }

    private static void stillStates() {
        OrcaMotion s = new OrcaMotion(41);
        s.select(OrcaMotion.SPLIT);
        stepFor(s, 0.5, DT);
        s.still();
        check(s.mode() == OrcaMotion.SPLIT && s.blend() == 0f && s.tide() == 0f, "still split separated");
        check(s.running(), "still split keeps running flag");
        float x0 = s.whales[0].x;
        stepFor(s, 0.25, DT);
        check(s.whales[0].x != x0, "split resumes after still");
        check(s.blend() == 0f && s.mode() == OrcaMotion.SPLIT, "split still separated after step");

        OrcaMotion a = new OrcaMotion(42);
        stepFor(a, 1.0, DT);
        check(a.blend() == 0f, "auto free before still");
        a.still();
        check(a.mode() == OrcaMotion.AUTO && a.blend() == 1f && a.tide() == 0f, "still auto merged");
        check(a.running(), "still auto keeps running flag");
        check(!a.whales[0].closed && !a.whales[1].closed, "still auto eyes masked");
        near(a.whales[0].breath, 1, 1e-4, "still auto breath");
        stepFor(a, 2.5, DT);
        check(a.blend() == 1f && a.mode() == OrcaMotion.AUTO, "auto holds merged after still");
        stepFor(a, 2.0, DT);
        check(a.blend() < 1f, "auto resumes peeling after still");
        check(a.mode() == OrcaMotion.AUTO && a.running(), "auto resumes after still");

        OrcaMotion j = new OrcaMotion(43);
        j.select(OrcaMotion.JOIN);
        stepFor(j, 1.2, DT);
        j.still();
        check(j.mode() == OrcaMotion.JOIN && j.blend() == 1f, "still join merged");
        check(!j.running(), "still join frozen");
        j.select(OrcaMotion.SPLIT);
        check(j.running() && j.blend() == 1f, "join reverses after still");
        stepFor(j, 0.4, DT);
        check(j.blend() < 1f, "join reverse progresses");

        OrcaMotion t = new OrcaMotion(44);
        int guard = 0;
        while (!(t.blend() > 0.1f && t.blend() < 0.9f) && guard++ < 5000) t.step(DT);
        check(t.blend() > 0.1f && t.blend() < 0.9f && t.mode() == OrcaMotion.AUTO, "auto mid transition");
        t.still();
        check(t.mode() == OrcaMotion.AUTO && t.blend() == 1f && t.tide() == 0f, "still auto mid snaps merged");
        check(t.running(), "auto mid still running flag");

        OrcaMotion u = new OrcaMotion(45);
        u.select(OrcaMotion.JOIN);
        finishJoin(u);
        u.select(OrcaMotion.SPLIT);
        stepFor(u, 0.2, DT);
        check(u.blend() > 0f && u.blend() < 1f, "split mid peel");
        u.still();
        check(u.mode() == OrcaMotion.SPLIT && u.blend() == 0f && u.tide() == 0f, "still split mid snaps separated");
    }

    private static void greetNod() {
        OrcaMotion greeter = new OrcaMotion(51);
        OrcaMotion control = new OrcaMotion(51);
        greeter.greet();
        check(greeter.mode() == OrcaMotion.AUTO && greeter.blend() == 0f, "greet keeps mode and blend");
        check(greeter.whales[0].closed && greeter.whales[1].closed, "greet closes both eyes");
        check(!control.whales[0].closed && !control.whales[1].closed, "control eyes open");
        stepFor(greeter, 0.2, DT);
        stepFor(control, 0.2, DT);
        check(greeter.whales[0].closed && greeter.whales[1].closed, "greet keeps eyes shut briefly");
        double jump = Math.pow(Math.sin(Math.PI * 0.2 / 0.86), 2);
        for (int i = 0; i < 2; i++) {
            near(greeter.whales[i].y - control.whales[i].y, -jump * 0.037, 2e-4, "greet nod y " + i);
            near(greeter.whales[i].x, control.whales[i].x, 1e-6, "greet keeps x " + i);
            near(greeter.whales[i].rotation - control.whales[i].rotation,
                    -jump * 0.16 * 180 / Math.PI, 0.01, "greet nod tilt " + i);
        }
        stepFor(greeter, 1.0, DT);
        stepFor(control, 1.0, DT);
        check(!greeter.whales[0].closed && !greeter.whales[1].closed, "greet eyes reopen");
        for (int i = 0; i < 2; i++) {
            near(greeter.whales[i].y, control.whales[i].y, 1e-5, "nod ends y " + i);
            near(greeter.whales[i].x, control.whales[i].x, 1e-6, "nod ends x " + i);
        }

        OrcaMotion quick = new OrcaMotion(55);
        quick.greet();
        stepFor(quick, 0.25, DT);
        Snapshot[] nod = snapshot(quick);
        quick.select(OrcaMotion.JOIN);
        assertSame(nod, quick, "opening panel then immediately joining preserves nod");
        finishJoin(quick);

        OrcaMotion j = new OrcaMotion(52);
        j.select(OrcaMotion.JOIN);
        stepFor(j, 0.5, DT);
        Snapshot[] a = snapshot(j);
        j.greet();
        assertSame(a, j, "greet ignored while joining");
        check(j.mode() == OrcaMotion.JOIN && j.running(), "greet keeps join transition");

        OrcaMotion o = new OrcaMotion(53);
        o.select(OrcaMotion.JOIN);
        finishJoin(o);
        Snapshot[] b = snapshot(o);
        o.greet();
        assertSame(b, o, "greet ignored while merged");
        check(!o.running(), "greet keeps merged frozen");

        OrcaMotion p = new OrcaMotion(54);
        p.select(OrcaMotion.JOIN);
        finishJoin(p);
        p.select(OrcaMotion.SPLIT);
        stepFor(p, 0.1, DT);
        Snapshot[] c = snapshot(p);
        p.greet();
        assertSame(c, p, "greet ignored while peeling");
    }

    private static void blinkIndependence() {
        OrcaMotion m = new OrcaMotion(61);
        m.select(OrcaMotion.SPLIT);
        boolean[] saw = new boolean[2];
        double[] run = new double[2];
        double[] maxRun = new double[2];
        boolean different = false;
        for (int n = 0; n < 60 * 120; n++) {
            m.step(DT);
            if (m.blend() != 0f || m.mode() != OrcaMotion.SPLIT) throw new AssertionError("split blinking state");
            boolean c0 = m.whales[0].closed, c1 = m.whales[1].closed;
            if (c0) saw[0] = true;
            if (c1) saw[1] = true;
            if (c0 != c1) different = true;
            for (int k = 0; k < 2; k++) {
                if (m.whales[k].closed) {
                    run[k] += DT;
                    if (run[k] > maxRun[k]) maxRun[k] = run[k];
                } else {
                    if (run[k] > 0) check(run[k] >= 0.1 && run[k] <= 0.21, "blink hold length " + k);
                    run[k] = 0;
                }
            }
        }
        check(saw[0] && saw[1], "both whales blink");
        check(different, "blinks are independent");
        check(maxRun[0] > 0 && maxRun[0] <= 0.21, "blue blink bounded");
        check(maxRun[1] > 0 && maxRun[1] <= 0.21, "black blink bounded");
    }

    private static void longRun() {
        OrcaMotion m = new OrcaMotion(71);
        for (int n = 0; n < 600 * 60; n++) {
            m.step(1.0 / 60);
            float b = m.blend();
            float t = m.tide();
            float ring = m.ringDegrees();
            check(b >= 0f && b <= 1f, "long blend range");
            check(t >= 0f && t <= 1f, "long tide range");
            check(ring >= -98f && ring <= 98f, "long ring range");
            check(m.mode() == OrcaMotion.AUTO && m.running(), "long auto state");
            for (int i = 0; i < 2; i++) {
                OrcaMotion.Pose p = m.whales[i];
                check(finite(p.x) && finite(p.y) && finite(p.rotation) && finite(p.scale)
                        && finite(p.breath) && finite(p.tail) && finite(p.fin), "long finite " + i);
                check(Math.abs(p.x) <= 1f && Math.abs(p.y) <= 1f, "long center range " + i);
                check(p.scale >= 0.0005f && p.scale <= 0.0012f, "long scale range " + i);
                check(p.breath >= 0.97f && p.breath <= 1.03f, "long breath range " + i);
                check(p.tail >= -12.01f && p.tail <= 12.01f, "long tail range " + i);
                check(p.fin >= -7.01f && p.fin <= 7.01f, "long fin range " + i);
                check(Math.abs(p.rotation) <= 720f, "long rotation range " + i);
            }
        }
    }

    private static void checkEye(OrcaMotion m, int i, double cx, double cy,
                                 double ex, double ey, double tx, double ty) {
        OrcaMotion.Pose p = m.whales[i];
        double r = p.rotation * Math.PI / 180;
        double dx = ex - cx;
        double dy = ey - cy;
        double foundX = p.x + p.scale * (dx * Math.cos(r) - dy * Math.sin(r));
        double foundY = p.y + p.scale * (dx * Math.sin(r) + dy * Math.cos(r));
        near(foundX, tx, 5e-5, "eye x locked " + i);
        near(foundY, ty, 5e-5, "eye y locked " + i);
    }

    private static final class Snapshot {
        final float x, y, rotation, scale, breath, tail, fin;
        final boolean closed;

        Snapshot(OrcaMotion.Pose p) {
            x = p.x;
            y = p.y;
            rotation = p.rotation;
            scale = p.scale;
            breath = p.breath;
            tail = p.tail;
            fin = p.fin;
            closed = p.closed;
        }
    }

    private static Snapshot[] snapshot(OrcaMotion m) {
        return new Snapshot[] { new Snapshot(m.whales[0]), new Snapshot(m.whales[1]) };
    }

    private static void assertSame(Snapshot[] before, OrcaMotion m, String what) {
        for (int i = 0; i < 2; i++) {
            OrcaMotion.Pose p = m.whales[i];
            near(p.x, before[i].x, 1e-6, what + " x" + i);
            near(p.y, before[i].y, 1e-6, what + " y" + i);
            near(p.rotation, before[i].rotation, 1e-4, what + " rotation" + i);
            near(p.scale, before[i].scale, 1e-9, what + " scale" + i);
            near(p.breath, before[i].breath, 1e-6, what + " breath" + i);
            near(p.tail, before[i].tail, 1e-5, what + " tail" + i);
            near(p.fin, before[i].fin, 1e-5, what + " fin" + i);
            check(p.closed == before[i].closed, what + " closed" + i);
        }
    }

    private static void finishJoin(OrcaMotion m) {
        for (int i = 0; i < 1200 && m.running(); i++) m.step(DT);
        check(!m.running() && m.blend() == 1f, "manual join must settle within ten seconds");
    }

    private static void stepFor(OrcaMotion m, double seconds, double dt) {
        int n = (int) Math.round(seconds / dt);
        for (int i = 0; i < n; i++) m.step(dt);
    }

    private static boolean finite(float v) {
        return !Float.isNaN(v) && !Float.isInfinite(v);
    }

    private static void near(double actual, double expected, double eps, String what) {
        check(Math.abs(actual - expected) <= eps,
                what + ": expected " + expected + " got " + actual);
    }

    private static void check(boolean ok, String what) {
        checks++;
        if (!ok) throw new AssertionError(what);
    }
}
