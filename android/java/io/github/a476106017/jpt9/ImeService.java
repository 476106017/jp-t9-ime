package io.github.a476106017.jpt9;

import android.content.res.Configuration;
import android.inputmethodservice.InputMethodService;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

/** 输入法外壳：键盘区域是运行网页版的 WebView，文字通过 InputConnection 写入当前应用。 */
public class ImeService extends InputMethodService {
    // 与 index.html 里的尺寸对应：读音行 30 + 候选行 44 + 键盘 4×64+3×6 + 底部 6
    private static final int HEIGHT_DP = 354;
    private static final int LAND_HEIGHT_DP = 252;   // 30 + 44 + 4×40+3×4 + 6

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private boolean ready;

    @Override
    public View onCreateInputView() {
        if (web == null) {
            web = Web.create(this);
            web.addJavascriptInterface(new Bridge(), "AndroidIME");
            web.loadUrl(Web.PAGE);
        } else if (web.getParent() != null) {
            ((ViewGroup) web.getParent()).removeView(web);
        }
        FrameLayout root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height()));
        // 手势导航条会盖住键盘底部，按系统给的边距垫高
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(0, 0, 0, insets.getSystemWindowInsetBottom());
            return insets;
        });
        return root;
    }

    private boolean landscape() {
        return getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
    }

    private int height() {
        float density = getResources().getDisplayMetrics().density;
        return Math.round((landscape() ? LAND_HEIGHT_DP : HEIGHT_DP) * density);
    }

    /** 横屏时不要全屏编辑界面，网页键盘本身已经够矮。 */
    @Override
    public boolean onEvaluateFullscreenMode() {
        return false;
    }

    @Override
    public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info, restarting);
        start();
    }

    private void start() {
        if (web == null || !ready) return;
        web.evaluateJavascript("window.imeStart('" + action() + "'," + landscape() + ")", null);
    }

    private String action() {
        EditorInfo info = getCurrentInputEditorInfo();
        if (info == null || (info.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0) return "";
        switch (info.imeOptions & EditorInfo.IME_MASK_ACTION) {
            case EditorInfo.IME_ACTION_SEND: return "send";
            case EditorInfo.IME_ACTION_SEARCH: return "search";
            case EditorInfo.IME_ACTION_GO: return "go";
            case EditorInfo.IME_ACTION_NEXT: return "next";
            case EditorInfo.IME_ACTION_DONE: return "done";
            default: return "";
        }
    }

    @Override
    public void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /** 网页调用这些方法。它们在 WebView 的后台线程上执行，需要转回主线程。 */
    private class Bridge {
        @JavascriptInterface
        public void ready() {
            main.post(() -> {
                ready = true;
                start();
            });
        }

        @JavascriptInterface
        public void commit(String text) {
            main.post(() -> {
                InputConnection ic = getCurrentInputConnection();
                if (ic != null) ic.commitText(text, 1);
            });
        }

        @JavascriptInterface
        public void backspace() {
            // 发按键事件，让应用自己处理选区和表情等多码点字符
            main.post(() -> sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL));
        }

        @JavascriptInterface
        public void enter() {
            main.post(() -> {
                InputConnection ic = getCurrentInputConnection();
                if (ic == null) return;
                if (action().isEmpty()) sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER);
                else ic.performEditorAction(getCurrentInputEditorInfo().imeOptions & EditorInfo.IME_MASK_ACTION);
            });
        }
    }
}
