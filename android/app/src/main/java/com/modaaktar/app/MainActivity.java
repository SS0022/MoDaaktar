package com.modaaktar.app;

import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Force the mobile viewport: the WebView must honour the page's
        // <meta name="viewport"> (width=device-width) instead of falling
        // back to a wide/desktop layout viewport on some devices.
        WebSettings settings = bridge.getWebView().getSettings();
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setTextZoom(100);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
    }
}
