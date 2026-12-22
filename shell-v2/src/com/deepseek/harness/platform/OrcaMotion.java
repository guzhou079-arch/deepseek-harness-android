package com.deepseek.harness.platform;

import java.util.Random;

/**
 * 96 px 小尺寸阴阳鱼动效（scene.html.in 中 wide=tall=0 分支）的状态机。
 * 只计算姿态与透明度，绘制由 View 负责；每帧不分配对象。
 */
final class OrcaMotion {
    static final int SPLIT = 0, JOIN = 1, AUTO = 2;

    private static final double PI = Math.PI;
    private static final double TAU = 2 * PI;
    private static final double TO_DEG = 180 / PI;

    // 与 scene.html.in 及 animationHints 一致：join/peel 的结束点把 450ms 淡化算在内。
    private static final double FADE = 0.45;
    private static final double JOIN_END = 3.35 + FADE;
    private static final double PEEL_END = 2.42 + FADE;
    private static final double REST = 4.8;
    private static final double HOLD = 2.6;
    private static final double BLINK_MIN = 2.3;
    private static final double BLINK_SPAN = 2.3;
    private static final double BLINK_HOLD = 0.13;
    private static final double POKE_CLOSE = 0.32;
    private static final double NOD = 0.86;
    private static final double BREATH_AMP = 0.025;
    private static final double TAIL_AMP = 12;
    private static final double FIN_AMP = 7;

    private static final int FREE = 0, SEAL = 1, IN = 2, OUT = 3;

    // 素材可见质量中心与 eye-open 锚点：完全合一时眼睛要对到成图的位置。
    private static final double[] CENTER_X = { 242, 218 };
    private static final double[] CENTER_Y = { 282, 278 };
    private static final double[] EYE_X = { 415, 397 };
    private static final double[] EYE_Y = { 219, 282 };
    private static final double[] LOCK_SIZE = { 0.57, 0.53 };

    final Pose[] whales = { new Pose(), new Pose() };

    private final Random random;
    private int mode = AUTO;
    private int phase = FREE;
    private int direction = 1;
    private double clock;
    private double position;
    private double wait;
    private double speed = 1;

    OrcaMotion() {
        this(new Random());
    }

    OrcaMotion(long seed) {
        this(new Random(seed));
    }

    private OrcaMotion(Random random) {
        this.random = random;
        rest(false);
        update();
    }

    int mode() {
        return mode;
    }

    void select(int next) {
        if (next < SPLIT || next > AUTO) return;
        mode = next;
        if (next == AUTO) {
            wait = 0;
        } else {
            boolean join = next == JOIN;
            if (phase == IN || phase == OUT) {
                // 过渡中改选只翻方向；继续走原位置，避免姿态跳变。
                direction = ((phase == IN) == join) ? 1 : -1;
            } else if ((phase == SEAL) != join) {
                start(join ? IN : OUT);
            }
        }
        update();
    }

    void step(double seconds) {
        if (seconds > 0) advance(seconds);
        update();
    }

    void still() {
        rest(mode != SPLIT);
        update();
    }

    boolean running() {
        return !(mode == JOIN && phase == SEAL);
    }

    void greet() {
        if (phase != FREE) return;
        for (Pose p : whales) {
            p.poke = clock;
            p.blinking = true;
            p.blink = nextBlink();
        }
        wait = Math.min(wait, REST - 1.38);
        update();
    }

    float blend() {
        return (float) blendValue();
    }

    float tide() {
        return (float) tideValue();
    }

    float ringDegrees() {
        double turn = (1 - tideValue()) * 1.7;
        return (float) ((phase == IN ? -turn : turn) * TO_DEG);
    }

    static final class Pose {
        float x, y, rotation, scale, breath, tail, fin;
        boolean closed;

        private double poke = -10;
        private double blink;
        private boolean blinking;
    }

    private void start(int path) {
        phase = path;
        position = 0;
        speed = 1;
        direction = 1;
        wait = 0;
    }

    private void rest(boolean joined) {
        phase = joined ? SEAL : FREE;
        position = 0;
        wait = 0;
        speed = 1;
        direction = 1;
        for (Pose p : whales) {
            p.poke = -10;
            p.blinking = false;
            p.blink = nextBlink();
        }
    }

    private void advance(double dt) {
        clock += dt;
        if (phase == FREE || phase == SEAL) {
            wait += dt;
            if (mode == AUTO && wait >= (phase == FREE ? REST : HOLD)) {
                start(phase == FREE ? IN : OUT);
            }
        } else {
            double slew = dt * 12;
            speed += Math.max(-slew, Math.min(slew, direction - speed));
            double end = phase == IN ? JOIN_END : PEEL_END;
            position = Math.max(0, Math.min(end, position + speed * dt));
            if ((position == 0 && direction < 0) || (position == end && direction > 0)) {
                rest((phase == IN) == (direction > 0));
            }
        }
        for (Pose p : whales) {
            if (clock >= p.blink + BLINK_HOLD) p.blink = nextBlink();
            p.blinking = clock >= p.blink || clock - p.poke < POKE_CLOSE;
        }
    }

    private void update() {
        double a = blendValue();
        double lock = phase == IN ? ease(2.76, JOIN_END - FADE, position)
                : phase == OUT ? 1 - ease(FADE, 1.02, position) : a;
        for (int i = 0; i < 2; i++) swimPose(i, lock);
    }

    // wide=tall=0 时 home 系列项化简后的固定值；角度沿用素材坐标，向右为 0°。
    private void swimPose(int i, double lock) {
        Pose p = whales[i];
        int sign = i == 0 ? -1 : 1;
        double t = clock * (i == 0 ? 1.03 : 0.87) + i * 2.45;
        double elapsed = clock - p.poke;
        double jump = 0;
        if (elapsed < NOD) {
            double s = Math.sin(PI * elapsed / NOD);
            jump = s * s;
        }
        double homeX = sign * 0.116 + 0.045 * Math.sin(t);
        double lift = 0.044;
        double homeY = -sign * 0.19 - lift + 0.028 * Math.sin(t * 1.48 + 0.25) - jump * 0.037;
        double homeYaw = (i == 0 ? 0.065 : -0.01) + 0.097 * Math.sin(t * 1.37 - 0.75) - jump * 0.16;
        double homeSize = 0.54;
        double x = homeX, y = homeY, yaw = homeYaw, size = homeSize, bank = 0;
        if (phase == IN || phase == OUT) {
            boolean incoming = phase == IN;
            double s = position;
            double joinOrbit = incoming ? ease(0, 0.88, s) : 1 - ease(1.81, PEEL_END, s);
            double spin = incoming ? ease(0.27, 3.34, s) : ease(FADE, 2.52, s);
            double angle = (incoming ? mix(-PI / 2, TAU - 0.55, spin) : mix(-0.55, PI + 0.94, spin))
                    + i * PI;
            double radius = 0.263 + 0.012 * Math.sin(2 * angle + 0.4 * i);
            double loosen = 1 - lock;
            x = mix(homeX, Math.sin(angle) * radius, joinOrbit);
            y = mix(homeY, -Math.cos(angle) * radius, joinOrbit);
            yaw = mix(homeYaw + (incoming ? 0 : TAU), angle + (i == 0 ? 0.56 : 0.15), joinOrbit);
            size = mix(homeSize, 0.492 + 0.045 * Math.sin(angle + 0.2) * loosen, joinOrbit);
            bank = joinOrbit;
            // 在淡化前把眼睛锚点锁到成图眼睛位置，收尾时两只鲸的朝向不再游移。
            double aim = (i == 0 ? -0.10 : PI - 0.14) + (incoming ? TAU : 0);
            double k = LOCK_SIZE[i] / 600;
            double dx = EYE_X[i] - CENTER_X[i];
            double dy = EYE_Y[i] - CENTER_Y[i];
            double cosA = Math.cos(aim), sinA = Math.sin(aim);
            x = mix(x, (i == 0 ? -0.002 : -0.056) - k * (dx * cosA - dy * sinA), lock);
            y = mix(y, (i == 0 ? -0.164 : 0.17) - k * (dx * sinA + dy * cosA), lock);
            yaw = mix(yaw, aim, lock);
            size = mix(size, k * 600, lock);
        }
        double cycle = clock * (i == 0 ? 3.9 : 3.46) + 2 * i;
        double drive = cycle + bank * 2.2 + jump * 0.85;
        p.x = (float) x;
        p.y = (float) y;
        p.rotation = (float) (yaw * TO_DEG);
        p.scale = (float) (size / 600);
        p.breath = (float) (1 + BREATH_AMP * Math.sin(t * 1.95) * (1 - lock));
        p.tail = (float) (TAIL_AMP * Math.sin(drive) * (1 - 0.65 * lock));
        p.fin = (float) (FIN_AMP * Math.sin(drive - 0.92) * (1 - 0.68 * lock));
        // 与成图衔接后眼睛不再单独开合。
        p.closed = p.blinking && lock < 0.5;
    }

    private double blendValue() {
        if (phase == SEAL) return 1;
        if (phase == FREE) return 0;
        return phase == IN ? ease(JOIN_END - FADE, JOIN_END, position) : 1 - ease(0, FADE, position);
    }

    private double tideValue() {
        if (phase == IN) return ease(1.16, 3.28, position);
        if (phase == OUT) return 1 - ease(0.53, 1.92, position);
        return 0;
    }

    private double nextBlink() {
        return clock + BLINK_MIN + BLINK_SPAN * random.nextDouble();
    }

    private static double ease(double a, double b, double x) {
        double t = (x - a) / (b - a);
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        return t * t * (3 - 2 * t);
    }

    private static double mix(double a, double b, double t) {
        return a + (b - a) * t;
    }
}
