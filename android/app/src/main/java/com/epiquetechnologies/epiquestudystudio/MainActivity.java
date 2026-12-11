package com.epiquetechnologies.epiquestudystudio;

import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.BridgeActivity;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String PREFS_NAME = "epique_native_prefs";
    private static final String KEY_DARK_THEME = "is_dark_theme";

    private CredentialManager credentialManager;
    private boolean currentDarkTheme = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean osNight =
            (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES;
        currentDarkTheme = prefs.contains(KEY_DARK_THEME) ? prefs.getBoolean(KEY_DARK_THEME, osNight) : osNight;

        credentialManager = CredentialManager.create(this);

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
                Insets sysBars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomPad = Math.max(sysBars.bottom, ime.bottom);
                v.setPadding(sysBars.left, sysBars.top, sysBars.right, bottomPad);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentRoot);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.addJavascriptInterface(new EpiqueAndroidBridge(), "EpiqueAndroid");
        }

        applySystemBarTheme(currentDarkTheme);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    moveTaskToBack(false);
                    return;
                }
                getBridge().getWebView().evaluateJavascript(
                    "(function(){try{return window.__epiqueHandleAndroidBack ? Boolean(window.__epiqueHandleAndroidBack()) : false;}catch(e){return false;}})()",
                    value -> {
                        if (!"true".equals(value)) {
                            moveTaskToBack(false);
                        }
                    }
                );
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemBarTheme(currentDarkTheme);
    }

    @SuppressWarnings("deprecation")
    private void applySystemBarTheme(boolean isDark) {
        currentDarkTheme = isDark;
        int bgColor = Color.parseColor(isDark ? "#0B0B0D" : "#F4F4F6");

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.setStatusBarColor(bgColor);
        window.setNavigationBarColor(bgColor);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }

        View decor = window.getDecorView();
        decor.setBackgroundColor(bgColor);

        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(bgColor);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(bgColor);
        }

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isDark);
            controller.setAppearanceLightNavigationBars(!isDark);
        }
    }

    private void emitGoogleSignInResult(String idToken, String errorMessage) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String tokenArg = idToken != null ? JSONObject.quote(idToken) : "null";
            String errorArg = errorMessage != null ? JSONObject.quote(errorMessage) : "null";
            String script = "window.__epiqueNativeGoogleCallback && window.__epiqueNativeGoogleCallback(" + tokenArg + "," + errorArg + ");";
            getBridge().getWebView().evaluateJavascript(script, null);
        });
    }

    private void launchSignInWithGoogleSheet(String webClientId) {
        try {
            GetSignInWithGoogleOption signInOption = new GetSignInWithGoogleOption.Builder(webClientId).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(signInOption)
                .build();

            credentialManager.getCredentialAsync(
                MainActivity.this,
                request,
                null,
                ContextCompat.getMainExecutor(MainActivity.this),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse result) {
                        handleCredentialResponse(result);
                    }

                    @Override
                    public void onError(GetCredentialException e) {
                        if (e instanceof GetCredentialCancellationException) {
                            emitGoogleSignInResult(null, "Google sign-in was cancelled.");
                            return;
                        }
                        if (e instanceof NoCredentialException) {
                            launchGoogleIdFallback(webClientId);
                            return;
                        }
                        emitGoogleSignInResult(null, formatCredentialError(e));
                    }
                }
            );
        } catch (Exception ex) {
            emitGoogleSignInResult(null, formatCredentialError(ex));
        }
    }

    private void launchGoogleIdFallback(String webClientId) {
        try {
            GetGoogleIdOption googleIdOption = new GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(webClientId)
                .setAutoSelectEnabled(false)
                .build();

            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build();

            credentialManager.getCredentialAsync(
                MainActivity.this,
                request,
                null,
                ContextCompat.getMainExecutor(MainActivity.this),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse result) {
                        handleCredentialResponse(result);
                    }

                    @Override
                    public void onError(GetCredentialException e) {
                        if (e instanceof GetCredentialCancellationException) {
                            emitGoogleSignInResult(null, "Google sign-in was cancelled.");
                        } else {
                            emitGoogleSignInResult(null, formatCredentialError(e));
                        }
                    }
                }
            );
        } catch (Exception ex) {
            emitGoogleSignInResult(null, formatCredentialError(ex));
        }
    }

    private void handleCredentialResponse(GetCredentialResponse result) {
        Credential credential = result.getCredential();
        if (
            credential instanceof CustomCredential &&
            GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())
        ) {
            try {
                GoogleIdTokenCredential tokenCred = GoogleIdTokenCredential.createFrom(credential.getData());
                String idToken = tokenCred.getIdToken();
                if (idToken != null && !idToken.isEmpty()) {
                    emitGoogleSignInResult(idToken, null);
                    return;
                }
            } catch (Exception ex) {
                emitGoogleSignInResult(null, "Invalid Google credential received.");
                return;
            }
        }
        emitGoogleSignInResult(null, "Unsupported credential returned by Android.");
    }

    private String formatCredentialError(Throwable e) {
        String raw = e != null && e.getMessage() != null ? e.getMessage() : "Google Sign-In failed.";
        String lower = raw.toLowerCase();
        if (lower.contains("developer") || lower.contains("10:") || lower.contains("28436") || lower.contains("reauth")) {
            return "Android Google Sign-In requires adding package com.epiquetechnologies.epiquestudystudio and SHA-1 10:8F:45:4F:A4:B0:3C:77:C2:54:61:18:7B:3B:4E:47:C9:3B:12:41 in Firebase Console.";
        }
        if (e instanceof NoCredentialException) {
            return "No Google account found on this device or Android SHA-1 is not yet registered in Firebase Console (10:8F:45:4F:A4:B0:3C:77:C2:54:61:18:7B:3B:4E:47:C9:3B:12:41).";
        }
        return raw;
    }

    private class EpiqueAndroidBridge {
        @JavascriptInterface
        public void setSystemTheme(boolean isDark) {
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_DARK_THEME, isDark)
                .apply();
            runOnUiThread(() -> applySystemBarTheme(isDark));
        }

        @JavascriptInterface
        public void signInWithGoogle(String webClientId) {
            if (webClientId == null || webClientId.trim().isEmpty()) {
                emitGoogleSignInResult(null, "Missing Google OAuth Client ID.");
                return;
            }
            runOnUiThread(() -> launchSignInWithGoogleSheet(webClientId.trim()));
        }

        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }
    }
}
