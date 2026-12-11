package com.epiquetechnologies.epiquestudystudio;

import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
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
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String PREFS_NAME = "epique_native_prefs";
    private static final String KEY_DARK_THEME = "is_dark_theme";

    private static final Set<String> ALLOWED_GEMINI_MODELS = new HashSet<>(
        Arrays.asList(
            "gemini-3.5-flash-lite",
            "gemini-4-hydrogen",
            "gemini-3.8-flash-lite-tts",
            "gemini-3.5-transcribe"
        )
    );

    private static final Set<String> ALLOWED_EXTERNAL_HOSTS = new HashSet<>(
        Arrays.asList(
            "en.wikipedia.org",
            "commons.wikimedia.org",
            "openlibrary.org",
            "api.openalex.org",
            "pubchem.ncbi.nlm.nih.gov"
        )
    );

    private CredentialManager credentialManager;
    private ExecutorService networkExecutor;
    private TextToSpeech nativeTts;
    private volatile boolean nativeTtsReady = false;
    private boolean currentDarkTheme = false;
    private int lastBottomInset = -1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean osNight =
            (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES;
        currentDarkTheme = prefs.contains(KEY_DARK_THEME) ? prefs.getBoolean(KEY_DARK_THEME, osNight) : osNight;

        credentialManager = CredentialManager.create(this);
        networkExecutor = Executors.newCachedThreadPool();

        nativeTts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int langRes = nativeTts.setLanguage(Locale.US);
                nativeTtsReady = (langRes != TextToSpeech.LANG_MISSING_DATA && langRes != TextToSpeech.LANG_NOT_SUPPORTED);
            }
        });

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
                if (bottomPad != lastBottomInset) {
                    lastBottomInset = bottomPad;
                    v.post(() -> {
                        if (getBridge() != null && getBridge().getWebView() != null) {
                            getBridge().getWebView().evaluateJavascript(
                                "window.dispatchEvent(new Event('resize'));",
                                null
                            );
                        }
                    });
                }
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentRoot);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
            WebSettings ws = webView.getSettings();
            if (ws != null) {
                ws.setDomStorageEnabled(true);
                ws.setDatabaseEnabled(true);
                ws.setMediaPlaybackRequiresUserGesture(false);
                ws.setSupportZoom(false);
                ws.setBuiltInZoomControls(false);
                ws.setDisplayZoomControls(false);
            }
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

    @Override
    public void onDestroy() {
        if (nativeTts != null) {
            nativeTts.stop();
            nativeTts.shutdown();
            nativeTts = null;
        }
        if (networkExecutor != null) {
            networkExecutor.shutdownNow();
            networkExecutor = null;
        }
        super.onDestroy();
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

    private void resolveNativeRequest(String reqId, String payload) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String script =
                "window.__epiqueNativeResolve && window.__epiqueNativeResolve(" +
                JSONObject.quote(reqId) +
                "," +
                JSONObject.quote(payload) +
                ");";
            getBridge().getWebView().evaluateJavascript(script, null);
        });
    }

    private void rejectNativeRequest(String reqId, String errorMsg) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String script =
                "window.__epiqueNativeReject && window.__epiqueNativeReject(" +
                JSONObject.quote(reqId) +
                "," +
                JSONObject.quote(errorMsg != null ? errorMsg : "Native request failed") +
                ");";
            getBridge().getWebView().evaluateJavascript(script, null);
        });
    }

    private String readStreamFully(InputStream stream) throws Exception {
        if (stream == null) return "";
        StringBuilder sb = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            char[] buf = new char[4096];
            int len;
            while ((len = reader.read(buf)) != -1) {
                sb.append(buf, 0, len);
            }
        }
        return sb.toString();
    }

    private HttpResult executeGeminiPost(String model, String apiKey, String bodyJson) throws Exception {
        String endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent";
        HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(20000);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        conn.setRequestProperty("x-goog-api-key", apiKey);

        byte[] payloadBytes = bodyJson.getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = conn.getOutputStream()) {
            os.write(payloadBytes);
            os.flush();
        }

        int code = conn.getResponseCode();
        String respBody = readStreamFully(code >= 200 && code < 400 ? conn.getInputStream() : conn.getErrorStream());
        conn.disconnect();
        return new HttpResult(code, respBody);
    }

    private static class HttpResult {
        final int code;
        final String body;

        HttpResult(int code, String body) {
            this.code = code;
            this.body = body;
        }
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
                        launchGoogleIdFallback(webClientId, e);
                    }
                }
            );
        } catch (Exception ex) {
            launchGoogleIdFallback(webClientId, ex);
        }
    }

    private void launchGoogleIdFallback(String webClientId, Throwable priorError) {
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
                            emitGoogleSignInResult(null, formatCredentialError(e != null ? e : priorError));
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
            return "No Google account available or Android SHA-1 10:8F:45:4F:A4:B0:3C:77:C2:54:61:18:7B:3B:4E:47:C9:3B:12:41 is not yet added in Firebase Console.";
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

        @JavascriptInterface
        public String getNativeCapabilitiesJson() {
            try {
                boolean hasPrimary = BuildConfig.GEMINI_PRIMARY_KEY != null && !BuildConfig.GEMINI_PRIMARY_KEY.isEmpty();
                boolean hasSecondary =
                    BuildConfig.GEMINI_SECONDARY_KEY != null &&
                    !BuildConfig.GEMINI_SECONDARY_KEY.isEmpty() &&
                    !BuildConfig.GEMINI_SECONDARY_KEY.equals(BuildConfig.GEMINI_PRIMARY_KEY);
                JSONObject obj = new JSONObject();
                obj.put("isNative", true);
                obj.put("hasGemini", hasPrimary || hasSecondary);
                obj.put("hasSecondaryGemini", hasSecondary);
                obj.put("hasAndroidTts", nativeTtsReady);
                return obj.toString();
            } catch (Exception e) {
                return "{\"isNative\":true,\"hasGemini\":false}";
            }
        }

        @JavascriptInterface
        public void callGemini(String reqId, String model, String bodyJson) {
            if (reqId == null || model == null || bodyJson == null) return;
            String safeModel = model.trim();
            if (!ALLOWED_GEMINI_MODELS.contains(safeModel)) {
                rejectNativeRequest(reqId, "Unsupported Gemini model requested: " + safeModel);
                return;
            }
            String key1 = BuildConfig.GEMINI_PRIMARY_KEY != null ? BuildConfig.GEMINI_PRIMARY_KEY.trim() : "";
            String key2 = BuildConfig.GEMINI_SECONDARY_KEY != null ? BuildConfig.GEMINI_SECONDARY_KEY.trim() : "";
            if (key1.isEmpty() && key2.isEmpty()) {
                rejectNativeRequest(reqId, "No native Gemini API key configured in APK build.");
                return;
            }
            if (networkExecutor == null) {
                rejectNativeRequest(reqId, "Network service unavailable.");
                return;
            }
            networkExecutor.submit(() -> {
                try {
                    String activeKey = !key1.isEmpty() ? key1 : key2;
                    HttpResult res = executeGeminiPost(safeModel, activeKey, bodyJson);
                    if ((res.code == 403 || res.code == 429 || res.code >= 500) && !key2.isEmpty() && !key2.equals(activeKey)) {
                        HttpResult fallbackRes = executeGeminiPost(safeModel, key2, bodyJson);
                        if (fallbackRes.code >= 200 && fallbackRes.code < 300) {
                            res = fallbackRes;
                        }
                    }
                    if (res.code >= 200 && res.code < 300) {
                        resolveNativeRequest(reqId, res.body);
                    } else {
                        rejectNativeRequest(reqId, "HTTP " + res.code + ": " + res.body);
                    }
                } catch (Exception ex) {
                    rejectNativeRequest(reqId, ex.getMessage() != null ? ex.getMessage() : "Gemini request failed.");
                }
            });
        }

        @JavascriptInterface
        public void fetchExternalJson(String reqId, String urlStr) {
            if (reqId == null || urlStr == null) return;
            if (networkExecutor == null) {
                rejectNativeRequest(reqId, "Network service unavailable.");
                return;
            }
            networkExecutor.submit(() -> {
                try {
                    URL url = new URL(urlStr);
                    if (!"https".equalsIgnoreCase(url.getProtocol()) || !ALLOWED_EXTERNAL_HOSTS.contains(url.getHost())) {
                        rejectNativeRequest(reqId, "Disallowed host: " + url.getHost());
                        return;
                    }
                    HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(6000);
                    conn.setReadTimeout(8000);
                    conn.setRequestProperty("User-Agent", "EpiqueStudy/1.0 (Educational Study App)");
                    conn.setRequestProperty("Accept", "application/json");
                    int code = conn.getResponseCode();
                    String body = readStreamFully(code >= 200 && code < 400 ? conn.getInputStream() : conn.getErrorStream());
                    conn.disconnect();
                    if (code >= 200 && code < 300) {
                        resolveNativeRequest(reqId, body);
                    } else {
                        rejectNativeRequest(reqId, "HTTP " + code);
                    }
                } catch (Exception ex) {
                    rejectNativeRequest(reqId, ex.getMessage() != null ? ex.getMessage() : "External lookup failed.");
                }
            });
        }

        @JavascriptInterface
        public boolean speakNativeText(String text, float rate) {
            if (text == null || text.trim().isEmpty() || nativeTts == null || !nativeTtsReady) {
                return false;
            }
            runOnUiThread(() -> {
                try {
                    float safeRate = Math.max(0.75f, Math.min(1.6f, rate));
                    nativeTts.setSpeechRate(safeRate);
                    nativeTts.speak(text.trim(), TextToSpeech.QUEUE_FLUSH, null, "epique_tts_" + System.currentTimeMillis());
                } catch (Exception ignored) {
                }
            });
            return true;
        }

        @JavascriptInterface
        public void stopNativeSpeech() {
            runOnUiThread(() -> {
                try {
                    if (nativeTts != null) {
                        nativeTts.stop();
                    }
                } catch (Exception ignored) {
                }
            });
        }
    }
}
