package com.deepseek.harness.app;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewTreeObserver;

import com.deepseek.harness.i18n.NativeText;
import com.deepseek.harness.i18n.NativeViews;

import java.util.Collections;
import java.util.Map;
import java.util.WeakHashMap;

/**
 * 壳的 Application 入口：挂显示层本地化。
 * 不改源码里的中文字面量，而是在视图/Dialog/桥 JSON 输出上查词典。
 */
public final class HarnessApp extends Application {
    private final Map<Activity, Boolean> watched =
            Collections.synchronizedMap(new WeakHashMap<Activity, Boolean>());

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            LayoutInflater appInflater = LayoutInflater.from(this);
            if (appInflater.getFactory2() == null && appInflater.getFactory() == null) {
                appInflater.setFactory2(new NativeViews.Factory());
            }
        } catch (Throwable ignored) {}
        registerActivityLifecycleCallbacks(new ActivityLifecycleCallbacks() {
            @Override public void onActivityCreated(Activity activity, Bundle savedInstanceState) {
                try {
                    LayoutInflater inflater = activity.getLayoutInflater();
                    if (inflater.getFactory2() == null && inflater.getFactory() == null) {
                        inflater.setFactory2(new NativeViews.Factory());
                    }
                } catch (Throwable ignored) {}
            }

            @Override public void onActivityStarted(Activity activity) {}
            @Override public void onActivityResumed(Activity activity) {
                watch(activity);
            }
            @Override public void onActivityPaused(Activity activity) {}
            @Override public void onActivityStopped(Activity activity) {}
            @Override public void onActivitySaveInstanceState(Activity activity, Bundle outState) {}
            @Override public void onActivityDestroyed(Activity activity) {
                watched.remove(activity);
            }
        });
    }

    private void watch(final Activity activity) {
        if (activity == null) return;
        final View decor = activity.getWindow() == null ? null : activity.getWindow().getDecorView();
        if (decor == null) return;
        try { NativeText.translateViewTree(decor); } catch (Throwable ignored) {}
        if (watched.put(activity, Boolean.TRUE) != null) return;
        try {
            decor.getViewTreeObserver().addOnGlobalLayoutListener(new ViewTreeObserver.OnGlobalLayoutListener() {
                @Override public void onGlobalLayout() {
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    View root = activity.getWindow() == null ? null : activity.getWindow().getDecorView();
                    if (root != null) {
                        try { NativeText.translateViewTree(root); } catch (Throwable ignored) {}
                    }
                }
            });
        } catch (Throwable ignored) {}
    }
}
