package app.babelcall.mobile;

import android.Manifest;
import android.app.Dialog;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Message;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.Plugin;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

/**
 * Configures Android WebView for two-way WebRTC video, live microphone capture,
 * automatic translated voice playback, and clean runtime permission handling.
 */
public class MainActivity extends BridgeActivity {
    private static final int MEDIA_PERMISSION_REQUEST_CODE = 4201;
    private static final String PRIVACY_PREFS_NAME = "hummi_privacy_prefs";
    private static final String KEY_BLOCK_SCREENSHOTS = "block_screenshots";
    private PermissionRequest pendingWebPermissionRequest = null;
    private boolean webViewConfigured = false;
    private String firebaseAuthDiag = "not-checked";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        StringBuilder diag = new StringBuilder();
        try {
            Class<?> fbAppClass = Class.forName("com.google.firebase.FirebaseApp");
            Method initMethod = fbAppClass.getMethod("initializeApp", android.content.Context.class);
            Object app = initMethod.invoke(null, this);
            diag.append("fbInit=").append(app != null ? "ok" : "null").append("; ");
        } catch (Throwable t) {
            Throwable cause = t.getCause() != null ? t.getCause() : t;
            diag.append("fbInitErr=").append(cause.getClass().getSimpleName()).append(":").append(cause.getMessage()).append("; ");
        }

        try {
            int resId = getResources().getIdentifier("default_web_client_id", "string", getPackageName());
            diag.append("webClientId=").append(resId != 0 ? "present" : "MISSING").append("; ");
        } catch (Throwable t) {
            diag.append("webClientIdErr=").append(t.getMessage()).append("; ");
        }

        try {
            StringBuilder pj = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(getAssets().open("capacitor.plugins.json")))) {
                String line;
                while ((line = br.readLine()) != null) pj.append(line);
            }
            boolean hasPlugin = pj.toString().contains("FirebaseAuthenticationPlugin");
            diag.append("inPluginsJson=").append(hasPlugin).append("; ");
            if (!hasPlugin) {
                @SuppressWarnings("unchecked")
                Class<? extends Plugin> cls = (Class<? extends Plugin>) Class.forName(
                    "io.capawesome.capacitorjs.plugins.firebase.authentication.FirebaseAuthenticationPlugin"
                );
                registerPlugin(cls);
                diag.append("manualRegister=done; ");
            }
        } catch (Throwable t) {
            Throwable cause = t.getCause() != null ? t.getCause() : t;
            diag.append("regErr=").append(cause.getClass().getSimpleName()).append(":").append(cause.getMessage()).append("; ");
        }

        super.onCreate(savedInstanceState);

        try {
            boolean loaded = this.bridge != null && this.bridge.getPlugin("FirebaseAuthentication") != null;
            diag.append("bridgeLoaded=").append(loaded).append("; ");
        } catch (Throwable t) {
            diag.append("bridgeCheckErr=").append(t.getMessage()).append("; ");
        }
        firebaseAuthDiag = diag.toString();

        applyScreenshotProtectionFlag(isScreenshotBlockedPref());
        ensureAndroidMediaPermissions(null);
        configureWebViewForWebRtc();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyScreenshotProtectionFlag(isScreenshotBlockedPref());
        if (!webViewConfigured) {
            configureWebViewForWebRtc();
        }
    }

    private boolean isScreenshotBlockedPref() {
        SharedPreferences prefs = getSharedPreferences(PRIVACY_PREFS_NAME, MODE_PRIVATE);
        return prefs.getBoolean(KEY_BLOCK_SCREENSHOTS, true);
    }

    private void applyScreenshotProtectionFlag(boolean blocked) {
        runOnUiThread(() -> {
            if (blocked) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        });
    }

    private class HummiPrivacyBridge {
        @JavascriptInterface
        public void setScreenshotBlocked(boolean blocked) {
            SharedPreferences prefs = getSharedPreferences(PRIVACY_PREFS_NAME, MODE_PRIVATE);
            prefs.edit().putBoolean(KEY_BLOCK_SCREENSHOTS, blocked).apply();
            applyScreenshotProtectionFlag(blocked);
        }

        @JavascriptInterface
        public boolean isScreenshotBlocked() {
            return isScreenshotBlockedPref();
        }

        @JavascriptInterface
        public String getFirebaseAuthDiag() {
            return firebaseAuthDiag;
        }
    }

    private void configureWebViewForWebRtc() {
        if (webViewConfigured || this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        webViewConfigured = true;
        WebView webView = this.bridge.getWebView();
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(true);
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);
        webView.addJavascriptInterface(new HummiPrivacyBridge(), "HummiPrivacyBridge");

        webView.setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
            @Override
            public boolean onCreateWindow(
                WebView view,
                boolean isDialog,
                boolean isUserGesture,
                Message resultMsg
            ) {
                WebView popupView = new WebView(MainActivity.this);
                WebSettings popupSettings = popupView.getSettings();
                popupSettings.setJavaScriptEnabled(true);
                popupSettings.setDomStorageEnabled(true);
                popupSettings.setJavaScriptCanOpenWindowsAutomatically(true);
                popupSettings.setSupportMultipleWindows(true);
                CookieManager.getInstance().setAcceptThirdPartyCookies(popupView, true);

                Dialog dialog = new Dialog(MainActivity.this, android.R.style.Theme_DeviceDefault_NoActionBar);
                if (isScreenshotBlockedPref() && dialog.getWindow() != null) {
                    dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
                dialog.setContentView(
                    popupView,
                    new ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                );

                popupView.setWebViewClient(new WebViewClient());
                popupView.setWebChromeClient(new android.webkit.WebChromeClient() {
                    @Override
                    public void onCloseWindow(WebView window) {
                        if (dialog.isShowing()) {
                            dialog.dismiss();
                        }
                        window.destroy();
                    }
                });

                dialog.setOnDismissListener(d -> popupView.destroy());
                dialog.show();

                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popupView);
                resultMsg.sendToTarget();
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    List<String> grantable = new ArrayList<>();
                    boolean needsCamera = false;
                    boolean needsMic = false;

                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            needsCamera = true;
                            grantable.add(res);
                        } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                            needsMic = true;
                            grantable.add(res);
                        }
                    }

                    if (grantable.isEmpty()) {
                        request.deny();
                        return;
                    }

                    boolean hasCamera = !needsCamera ||
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            == PackageManager.PERMISSION_GRANTED;
                    boolean hasMic = !needsMic ||
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                            == PackageManager.PERMISSION_GRANTED;

                    if (hasCamera && hasMic) {
                        request.grant(grantable.toArray(new String[0]));
                    } else {
                        pendingWebPermissionRequest = request;
                        ensureAndroidMediaPermissions(grantable.toArray(new String[0]));
                    }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingWebPermissionRequest == request) {
                    pendingWebPermissionRequest = null;
                }
                super.onPermissionRequestCanceled(request);
            }
        });
    }

    private void ensureAndroidMediaPermissions(String[] requestedResources) {
        List<String> missing = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.CAMERA);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.RECORD_AUDIO);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.MODIFY_AUDIO_SETTINGS)
                != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.MODIFY_AUDIO_SETTINGS);
        }

        if (!missing.isEmpty()) {
            ActivityCompat.requestPermissions(
                this,
                missing.toArray(new String[0]),
                MEDIA_PERMISSION_REQUEST_CODE
            );
        } else if (pendingWebPermissionRequest != null && requestedResources != null) {
            pendingWebPermissionRequest.grant(requestedResources);
            pendingWebPermissionRequest = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == MEDIA_PERMISSION_REQUEST_CODE && pendingWebPermissionRequest != null) {
            List<String> allowed = new ArrayList<>();
            boolean camGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED;
            boolean micGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;

            for (String res : pendingWebPermissionRequest.getResources()) {
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) && camGranted) {
                    allowed.add(res);
                } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) && micGranted) {
                    allowed.add(res);
                }
            }

            if (!allowed.isEmpty()) {
                pendingWebPermissionRequest.grant(allowed.toArray(new String[0]));
            } else {
                pendingWebPermissionRequest.deny();
            }
            pendingWebPermissionRequest = null;
        }
    }
}
