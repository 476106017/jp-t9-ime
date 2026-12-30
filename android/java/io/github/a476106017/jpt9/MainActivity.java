package io.github.a476106017.jpt9;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Settings;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

/** 启动页：启用和切换输入法、试打；下面是完整网页版，里面的设置对输入法同样生效。 */
public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setFitsSystemWindows(true);

        Button enable = new Button(this);
        enable.setText(R.string.enable);
        enable.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)));
        root.addView(enable);

        Button choose = new Button(this);
        choose.setText(R.string.choose);
        choose.setOnClickListener(v -> getSystemService(InputMethodManager.class).showInputMethodPicker());
        root.addView(choose);

        EditText test = new EditText(this);
        test.setHint(R.string.test_hint);
        root.addView(test);

        android.webkit.WebView web = Web.create(this);
        web.loadUrl(Web.PAGE);
        root.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
    }
}
