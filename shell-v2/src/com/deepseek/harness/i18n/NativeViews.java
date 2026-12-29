package com.deepseek.harness.i18n;

import android.content.Context;
import android.util.AttributeSet;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

/**
 * 平台 Dialog 等经 LayoutInflater 创建的 TextView / Button 的显示层本地化入口。
 * Activity 里程序化创建的文本由 NativeText.watchActivity() 的 View 树遍历兜底。
 */
public final class NativeViews {
    private NativeViews() {}

    public static final class LocalizedTextView extends TextView {
        public LocalizedTextView(Context context) { super(context); }
        public LocalizedTextView(Context context, AttributeSet attrs) { super(context, attrs); }
        public LocalizedTextView(Context context, AttributeSet attrs, int defStyle) { super(context, attrs, defStyle); }
        public LocalizedTextView(Context context, AttributeSet attrs, int defStyle, int defStyleRes) {
            super(context, attrs, defStyle, defStyleRes);
        }

        @Override
        public void setText(CharSequence text, BufferType type) {
            super.setText(NativeText.translate(getContext(), text), type);
        }
    }

    public static final class LocalizedButton extends Button {
        public LocalizedButton(Context context) { super(context); }
        public LocalizedButton(Context context, AttributeSet attrs) { super(context, attrs); }
        public LocalizedButton(Context context, AttributeSet attrs, int defStyle) { super(context, attrs, defStyle); }
        public LocalizedButton(Context context, AttributeSet attrs, int defStyle, int defStyleRes) {
            super(context, attrs, defStyle, defStyleRes);
        }

        @Override
        public void setText(CharSequence text, BufferType type) {
            super.setText(NativeText.translate(getContext(), text), type);
        }
    }

    public static final class Factory implements LayoutInflater.Factory2 {
        private final LayoutInflater.Factory2 previous;

        public Factory() { this(null); }

        public Factory(LayoutInflater.Factory2 previous) {
            this.previous = previous;
        }

        @Override
        public View onCreateView(View parent, String name, Context context, AttributeSet attrs) {
            if ("TextView".equals(name) || "android.widget.TextView".equals(name)) {
                return new LocalizedTextView(context, attrs);
            }
            if ("Button".equals(name) || "android.widget.Button".equals(name)) {
                return new LocalizedButton(context, attrs);
            }
            if (previous != null) return previous.onCreateView(parent, name, context, attrs);
            return null;
        }

        @Override
        public View onCreateView(String name, Context context, AttributeSet attrs) {
            return onCreateView(null, name, context, attrs);
        }
    }
}
