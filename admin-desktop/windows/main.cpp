#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <windowsx.h>
#include <bcrypt.h>
#include <dwmapi.h>
#include <objbase.h>
#include <shlobj.h>
#include <shellapi.h>
#include "WebView2.h"
#include "build_secrets.h"

#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <string>
#include <vector>

#ifndef DWMWA_USE_IMMERSIVE_DARK_MODE
#define DWMWA_USE_IMMERSIVE_DARK_MODE 20
#endif

#ifndef DWMWA_WINDOW_CORNER_PREFERENCE
#define DWMWA_WINDOW_CORNER_PREFERENCE 33
#endif

#ifndef DWMWCP_ROUND
#define DWMWCP_ROUND 2
#endif

static const wchar_t* MUTEX_NAME = L"Global\\EpiqueAdminConsole_SingleInstance_Mutex";
static const wchar_t* MAIN_WND_CLASS = L"EpiqueAdminConsoleMainWindow";
static const wchar_t* POPUP_WND_CLASS = L"EpiqueAdminConsolePopupWindow";
static const wchar_t* APP_WINDOW_TITLE = L"Epique Admin Console";

static volatile bool g_running = true;
static SOCKET g_listenV4 = INVALID_SOCKET;
static SOCKET g_listenV6 = INVALID_SOCKET;
static int g_serverPort = 34667;
static std::wstring g_baseDir;
static std::wstring g_appDir;
static std::wstring g_loaderDllPath;

static HWND g_mainHwnd = NULL;
static bool g_isDarkTheme = false;
static HBRUSH g_darkBrush = NULL;
static HBRUSH g_lightBrush = NULL;

static ICoreWebView2Environment* g_webviewEnv = NULL;
static ICoreWebView2Controller* g_mainController = NULL;
static ICoreWebView2* g_mainWebView = NULL;
static HMODULE g_loaderModule = NULL;

static CRITICAL_SECTION g_authLock;
static std::vector<std::string> g_activeTokens;
static int g_failedUnlockAttempts = 0;
static ULONGLONG g_unlockLockoutUntilMs = 0;

typedef HRESULT(STDAPICALLTYPE* PFN_CreateCoreWebView2EnvironmentWithOptions)(
    PCWSTR browserExecutableFolder,
    PCWSTR userDataFolder,
    ICoreWebView2EnvironmentOptions* environmentOptions,
    ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler* environmentCreatedHandler);

// ---------------------------------------------------------------------------
// FIPS 180-4 SHA-256 & Constant-Time Auth Helpers
// ---------------------------------------------------------------------------

static inline uint32_t ShaRotr(uint32_t x, uint32_t n) {
    return (x >> n) | (x << (32 - n));
}

static std::string Sha256Hex(const std::string& input) {
    static const uint32_t K[64] = {
        0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
        0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
        0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
        0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
        0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
        0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
        0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
        0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
    };

    uint32_t H[8] = {
        0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
        0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
    };

    std::vector<uint8_t> msg(input.begin(), input.end());
    uint64_t bitLen = (uint64_t)msg.size() * 8ULL;
    msg.push_back(0x80);
    while ((msg.size() % 64) != 56) {
        msg.push_back(0x00);
    }
    for (int i = 7; i >= 0; --i) {
        msg.push_back((uint8_t)((bitLen >> (i * 8)) & 0xFFu));
    }

    for (size_t offset = 0; offset < msg.size(); offset += 64) {
        uint32_t W[64];
        for (int i = 0; i < 16; ++i) {
            size_t j = offset + (size_t)i * 4;
            W[i] = ((uint32_t)msg[j] << 24) |
                   ((uint32_t)msg[j + 1] << 16) |
                   ((uint32_t)msg[j + 2] << 8) |
                   ((uint32_t)msg[j + 3]);
        }
        for (int i = 16; i < 64; ++i) {
            uint32_t s0 = ShaRotr(W[i - 15], 7) ^ ShaRotr(W[i - 15], 18) ^ (W[i - 15] >> 3);
            uint32_t s1 = ShaRotr(W[i - 2], 17) ^ ShaRotr(W[i - 2], 19) ^ (W[i - 2] >> 10);
            W[i] = W[i - 16] + s0 + W[i - 7] + s1;
        }

        uint32_t a = H[0], b = H[1], c = H[2], d = H[3];
        uint32_t e = H[4], f = H[5], g = H[6], h = H[7];

        for (int i = 0; i < 64; ++i) {
            uint32_t S1 = ShaRotr(e, 6) ^ ShaRotr(e, 11) ^ ShaRotr(e, 25);
            uint32_t ch = (e & f) ^ ((~e) & g);
            uint32_t temp1 = h + S1 + ch + K[i] + W[i];
            uint32_t S0 = ShaRotr(a, 2) ^ ShaRotr(a, 13) ^ ShaRotr(a, 22);
            uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t temp2 = S0 + maj;

            h = g;
            g = f;
            f = e;
            e = d + temp1;
            d = c;
            c = b;
            b = a;
            a = temp1 + temp2;
        }

        H[0] += a; H[1] += b; H[2] += c; H[3] += d;
        H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }

    static const char hex[] = "0123456789abcdef";
    std::string out;
    out.reserve(64);
    for (int i = 0; i < 8; ++i) {
        for (int shift = 28; shift >= 0; shift -= 4) {
            out.push_back(hex[(H[i] >> shift) & 0xFu]);
        }
    }
    return out;
}

static bool ConstantTimeEquals(const std::string& a, const std::string& b) {
    if (a.size() != b.size()) return false;
    volatile unsigned char diff = 0;
    for (size_t i = 0; i < a.size(); ++i) {
        diff |= (unsigned char)a[i] ^ (unsigned char)b[i];
    }
    return diff == 0;
}

static std::string GenerateRandomTokenHex() {
    uint8_t raw[32];
    if (BCryptGenRandom(NULL, raw, sizeof(raw), BCRYPT_USE_SYSTEM_PREFERRED_RNG) != 0) {
        return "";
    }
    static const char hex[] = "0123456789abcdef";
    std::string out;
    out.reserve(64);
    for (size_t i = 0; i < sizeof(raw); ++i) {
        out.push_back(hex[(raw[i] >> 4) & 0xFu]);
        out.push_back(hex[raw[i] & 0xFu]);
    }
    return out;
}

static bool IsValidSessionToken(const std::string& token) {
    if (token.size() != 64) return false;
    bool found = false;
    EnterCriticalSection(&g_authLock);
    for (const auto& t : g_activeTokens) {
        if (ConstantTimeEquals(t, token)) {
            found = true;
            break;
        }
    }
    LeaveCriticalSection(&g_authLock);
    return found;
}

static void RegisterSessionToken(const std::string& token) {
    EnterCriticalSection(&g_authLock);
    if (g_activeTokens.size() >= 16) {
        g_activeTokens.erase(g_activeTokens.begin());
    }
    g_activeTokens.push_back(token);
    LeaveCriticalSection(&g_authLock);
}

static void RevokeSessionToken(const std::string& token) {
    if (token.empty()) return;
    EnterCriticalSection(&g_authLock);
    for (size_t i = 0; i < g_activeTokens.size();) {
        if (ConstantTimeEquals(g_activeTokens[i], token)) {
            g_activeTokens.erase(g_activeTokens.begin() + (ptrdiff_t)i);
        } else {
            ++i;
        }
    }
    LeaveCriticalSection(&g_authLock);
}

// ---------------------------------------------------------------------------
// Theme Persistence & DWM Styling
// ---------------------------------------------------------------------------

static bool DetectSystemDarkTheme() {
    DWORD value = 1;
    DWORD size = sizeof(value);
    HKEY hKey = NULL;
    if (RegOpenKeyExW(HKEY_CURRENT_USER,
            L"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize",
            0, KEY_READ, &hKey) == ERROR_SUCCESS) {
        RegQueryValueExW(hKey, L"AppsUseLightTheme", NULL, NULL, (LPBYTE)&value, &size);
        RegCloseKey(hKey);
    }
    return value == 0;
}

static bool LoadPreferredDarkTheme(const std::wstring& baseDir) {
    std::wstring themeFile = baseDir + L"\\theme.txt";
    FILE* f = _wfopen(themeFile.c_str(), L"r");
    if (f) {
        char buf[32] = {0};
        if (fgets(buf, sizeof(buf) - 1, f)) {
            fclose(f);
            if (strncmp(buf, "dark", 4) == 0) return true;
            if (strncmp(buf, "light", 5) == 0) return false;
        } else {
            fclose(f);
        }
    }
    return DetectSystemDarkTheme();
}

static void SavePreferredTheme(bool dark) {
    if (g_baseDir.empty()) return;
    std::wstring themeFile = g_baseDir + L"\\theme.txt";
    FILE* f = _wfopen(themeFile.c_str(), L"w");
    if (f) {
        fputs(dark ? "dark" : "light", f);
        fclose(f);
    }
}

static void ApplyDwmWindowTheme(HWND hwnd, bool dark) {
    if (!hwnd) return;
    BOOL useDark = dark ? TRUE : FALSE;
    DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, &useDark, sizeof(useDark));
    DWORD cornerPref = DWMWCP_ROUND;
    DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, &cornerPref, sizeof(cornerPref));
    MARGINS shadowMargins = { 1, 1, 1, 1 };
    DwmExtendFrameIntoClientArea(hwnd, &shadowMargins);
    HBRUSH brush = dark ? g_darkBrush : g_lightBrush;
    if (brush) {
        SetClassLongPtrW(hwnd, GCLP_HBRBACKGROUND, (LONG_PTR)brush);
        InvalidateRect(hwnd, NULL, TRUE);
    }
}

static void ApplyWebViewBackgroundColor(ICoreWebView2Controller* controller, bool dark) {
    if (!controller) return;
    ICoreWebView2Controller2* controller2 = NULL;
    if (SUCCEEDED(controller->QueryInterface(IID_ICoreWebView2Controller2, (void**)&controller2)) && controller2) {
        COREWEBVIEW2_COLOR bg;
        bg.A = 255;
        if (dark) {
            bg.R = 11;
            bg.G = 13;
            bg.B = 17;
        } else {
            bg.R = 246;
            bg.G = 247;
            bg.B = 249;
        }
        controller2->put_DefaultBackgroundColor(bg);
        controller2->Release();
    }
}

static void SetAppTheme(bool dark) {
    g_isDarkTheme = dark;
    SavePreferredTheme(dark);
    if (g_mainHwnd) ApplyDwmWindowTheme(g_mainHwnd, dark);
    if (g_mainController) ApplyWebViewBackgroundColor(g_mainController, dark);
}

// ---------------------------------------------------------------------------
// File Extraction & Local Storage Paths
// ---------------------------------------------------------------------------

static std::wstring GetLocalAppDataDir() {
    wchar_t path[MAX_PATH];
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, path))) {
        return std::wstring(path) + L"\\EpiqueAdminConsole";
    }
    const wchar_t* env = _wgetenv(L"LOCALAPPDATA");
    if (env) {
        return std::wstring(env) + L"\\EpiqueAdminConsole";
    }
    return L"C:\\EpiqueAdminConsole";
}

static bool RunCommandHidden(const std::wstring& cmd, const std::wstring& workDir) {
    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    ZeroMemory(&pi, sizeof(pi));

    std::vector<wchar_t> cmdBuf(cmd.begin(), cmd.end());
    cmdBuf.push_back(0);
    const wchar_t* cwd = workDir.empty() ? NULL : workDir.c_str();

    if (CreateProcessW(NULL, cmdBuf.data(), NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, cwd, &si, &pi)) {
        WaitForSingleObject(pi.hProcess, 60000);
        DWORD exitCode = 1;
        GetExitCodeProcess(pi.hProcess, &exitCode);
        CloseHandle(pi.hProcess);
        CloseHandle(pi.hThread);
        return exitCode == 0;
    }
    return false;
}

static bool WriteResourceToFile(int resourceId, const std::wstring& outPath) {
    HRSRC hRes = FindResourceW(NULL, MAKEINTRESOURCEW(resourceId), MAKEINTRESOURCEW(10));
    if (!hRes) return false;
    DWORD resSize = SizeofResource(NULL, hRes);
    HGLOBAL hGlobal = LoadResource(NULL, hRes);
    if (!hGlobal || resSize == 0) return false;
    const void* pData = LockResource(hGlobal);
    if (!pData) return false;

    FILE* f = _wfopen(outPath.c_str(), L"wb");
    if (!f) return false;
    size_t written = fwrite(pData, 1, resSize, f);
    fclose(f);
    return written == resSize;
}

static bool EnsureAssetsExtracted(const std::wstring& baseDir) {
    std::wstring versionFile = baseDir + L"\\version.txt";
    g_appDir = baseDir + L"\\app";
    std::wstring binDir = baseDir + L"\\bin";
    g_loaderDllPath = binDir + L"\\WebView2Loader.dll";
    std::wstring indexFile = g_appDir + L"\\index.html";

    CreateDirectoryW(baseDir.c_str(), NULL);
    CreateDirectoryW(g_appDir.c_str(), NULL);
    CreateDirectoryW(binDir.c_str(), NULL);

    bool needsExtraction = true;
    FILE* vf = _wfopen(versionFile.c_str(), L"r");
    if (vf) {
        wchar_t buf[128] = {0};
        if (fgetws(buf, 127, vf)) {
            wchar_t* nl = wcschr(buf, L'\n');
            if (nl) *nl = 0;
            nl = wcschr(buf, L'\r');
            if (nl) *nl = 0;
            if (wcscmp(buf, EPIQUE_ADMIN_BUILD_STAMP) == 0 &&
                GetFileAttributesW(indexFile.c_str()) != INVALID_FILE_ATTRIBUTES &&
                GetFileAttributesW(g_loaderDllPath.c_str()) != INVALID_FILE_ATTRIBUTES) {
                needsExtraction = false;
            }
        }
        fclose(vf);
    }

    if (!needsExtraction) return true;

    WriteResourceToFile(101, g_loaderDllPath);

    std::wstring zipPath = baseDir + L"\\dist.zip";
    if (!WriteResourceToFile(100, zipPath)) return false;

    std::wstring tarCmd = L"tar.exe -xf \"" + zipPath + L"\" -C \"" + g_appDir + L"\"";
    bool extracted = RunCommandHidden(tarCmd, baseDir);

    if (!extracted || GetFileAttributesW(indexFile.c_str()) == INVALID_FILE_ATTRIBUTES) {
        std::wstring psCmd = L"powershell.exe -NoProfile -NonInteractive -Command \"Expand-Archive -Path '" +
                             zipPath + L"' -DestinationPath '" + g_appDir + L"' -Force\"";
        RunCommandHidden(psCmd, baseDir);
    }

    _wremove(zipPath.c_str());

    if (GetFileAttributesW(indexFile.c_str()) != INVALID_FILE_ATTRIBUTES) {
        FILE* outVf = _wfopen(versionFile.c_str(), L"w");
        if (outVf) {
            fputws(EPIQUE_ADMIN_BUILD_STAMP, outVf);
            fclose(outVf);
        }
        return true;
    }
    return false;
}

// ---------------------------------------------------------------------------
// Minimal JSON String Extractor & HTTP Header Parsers
// ---------------------------------------------------------------------------

static void AppendUtf8Codepoint(std::string& out, uint32_t cp) {
    if (cp <= 0x7F) {
        out.push_back((char)cp);
    } else if (cp <= 0x7FF) {
        out.push_back((char)(0xC0 | ((cp >> 6) & 0x1F)));
        out.push_back((char)(0x80 | (cp & 0x3F)));
    } else if (cp <= 0xFFFF) {
        out.push_back((char)(0xE0 | ((cp >> 12) & 0x0F)));
        out.push_back((char)(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back((char)(0x80 | (cp & 0x3F)));
    } else if (cp <= 0x10FFFF) {
        out.push_back((char)(0xF0 | ((cp >> 18) & 0x07)));
        out.push_back((char)(0x80 | ((cp >> 12) & 0x3F)));
        out.push_back((char)(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back((char)(0x80 | (cp & 0x3F)));
    }
}

static bool ParseHex4(const char* p, uint32_t& val) {
    val = 0;
    for (int i = 0; i < 4; ++i) {
        char c = p[i];
        val <<= 4;
        if (c >= '0' && c <= '9') val |= (uint32_t)(c - '0');
        else if (c >= 'a' && c <= 'f') val |= (uint32_t)(c - 'a' + 10);
        else if (c >= 'A' && c <= 'F') val |= (uint32_t)(c - 'A' + 10);
        else return false;
    }
    return true;
}

static bool ExtractJsonStringField(const std::string& json, const char* key, std::string& out) {
    std::string needle = std::string("\"") + key + "\"";
    size_t pos = 0;
    while (pos < json.size()) {
        size_t found = json.find(needle, pos);
        if (found == std::string::npos) return false;
        size_t i = found + needle.size();
        while (i < json.size() && (json[i] == ' ' || json[i] == '\t' || json[i] == '\r' || json[i] == '\n')) ++i;
        if (i >= json.size() || json[i] != ':') {
            pos = found + needle.size();
            continue;
        }
        ++i;
        while (i < json.size() && (json[i] == ' ' || json[i] == '\t' || json[i] == '\r' || json[i] == '\n')) ++i;
        if (i >= json.size() || json[i] != '"') return false;
        ++i;
        out.clear();
        while (i < json.size()) {
            char c = json[i++];
            if (c == '"') return true;
            if (c == '\\') {
                if (i >= json.size()) return false;
                char esc = json[i++];
                switch (esc) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'b': out.push_back('\b'); break;
                    case 'f': out.push_back('\f'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    case 'u': {
                        if (i + 4 > json.size()) return false;
                        uint32_t cp = 0;
                        if (!ParseHex4(&json[i], cp)) return false;
                        i += 4;
                        if (cp >= 0xD800 && cp <= 0xDBFF && i + 6 <= json.size() && json[i] == '\\' && json[i + 1] == 'u') {
                            uint32_t low = 0;
                            if (ParseHex4(&json[i + 2], low) && low >= 0xDC00 && low <= 0xDFFF) {
                                cp = 0x10000 + (((cp - 0xD800) << 10) | (low - 0xDC00));
                                i += 6;
                            }
                        }
                        AppendUtf8Codepoint(out, cp);
                        break;
                    }
                    default: out.push_back(esc); break;
                }
            } else {
                out.push_back(c);
            }
        }
        return false;
    }
    return false;
}

static std::string ExtractHttpHeaderValue(const std::string& rawHeaders, const char* headerNameLower) {
    std::string needle = std::string("\r\n") + headerNameLower + ":";
    std::string lower = "\r\n" + rawHeaders;
    for (char& c : lower) c = (char)tolower((unsigned char)c);
    size_t pos = lower.find(needle);
    if (pos == std::string::npos) return "";
    size_t start = pos + needle.size();
    while (start < lower.size() && (lower[start] == ' ' || lower[start] == '\t')) ++start;
    size_t end = lower.find("\r\n", start);
    if (end == std::string::npos) end = lower.size();
    // Slice from original rawHeaders (+2 offset for prepended \r\n)
    size_t origStart = start >= 2 ? start - 2 : 0;
    size_t origEnd = end >= 2 ? end - 2 : rawHeaders.size();
    if (origEnd <= origStart || origEnd > rawHeaders.size()) return "";
    std::string val = rawHeaders.substr(origStart, origEnd - origStart);
    while (!val.empty() && (val.back() == ' ' || val.back() == '\t')) val.pop_back();
    return val;
}

static std::string ExtractBearerToken(const std::string& rawHeaders) {
    std::string auth = ExtractHttpHeaderValue(rawHeaders, "authorization");
    if (auth.size() > 7) {
        std::string prefix = auth.substr(0, 7);
        for (char& c : prefix) c = (char)tolower((unsigned char)c);
        if (prefix == "bearer ") {
            return auth.substr(7);
        }
    }
    return "";
}

static bool IsAllowedLoopbackOrigin(const std::string& origin) {
    if (origin.empty()) return false;
    char portBuf[16];
    snprintf(portBuf, sizeof(portBuf), "%d", g_serverPort);
    std::string portStr(portBuf);
    return origin == ("http://localhost:" + portStr) ||
           origin == ("http://127.0.0.1:" + portStr) ||
           origin == ("http://[::1]:" + portStr);
}

// ---------------------------------------------------------------------------
// Local Dual-Stack Loopback HTTP Server (http://localhost:<port>/)
// ---------------------------------------------------------------------------

static const char* GetMimeType(const std::string& path) {
    size_t dot = path.rfind('.');
    if (dot == std::string::npos) return "text/html; charset=utf-8";
    std::string ext = path.substr(dot);
    for (size_t i = 0; i < ext.length(); ++i) ext[i] = (char)tolower((unsigned char)ext[i]);

    if (ext == ".html") return "text/html; charset=utf-8";
    if (ext == ".js" || ext == ".mjs") return "application/javascript; charset=utf-8";
    if (ext == ".css") return "text/css; charset=utf-8";
    if (ext == ".json") return "application/json; charset=utf-8";
    if (ext == ".webmanifest") return "application/manifest+json; charset=utf-8";
    if (ext == ".svg") return "image/svg+xml";
    if (ext == ".png") return "image/png";
    if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
    if (ext == ".gif") return "image/gif";
    if (ext == ".webp") return "image/webp";
    if (ext == ".ico") return "image/x-icon";
    if (ext == ".woff2") return "font/woff2";
    if (ext == ".woff") return "font/woff";
    if (ext == ".ttf") return "font/ttf";
    return "application/octet-stream";
}

static void SendAll(SOCKET sock, const char* data, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        int chunk = send(sock, data + sent, (int)(len - sent), 0);
        if (chunk <= 0) break;
        sent += (size_t)chunk;
    }
}

static void SendHttpResponse(
    SOCKET client,
    int statusCode,
    const char* statusText,
    const std::string& contentType,
    const std::string& body,
    const std::string& allowedOrigin = "",
    const char* extraCacheHeader = "Cache-Control: no-store\r\n") {
    std::string corsHdrs;
    if (!allowedOrigin.empty()) {
        corsHdrs = "Access-Control-Allow-Origin: " + allowedOrigin + "\r\n"
                   "Vary: Origin\r\n"
                   "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
                   "Access-Control-Allow-Headers: Content-Type, Authorization\r\n";
    }

    char header[1024];
    int headerLen = snprintf(header, sizeof(header),
        "HTTP/1.1 %d %s\r\n"
        "Content-Type: %s\r\n"
        "Content-Length: %zu\r\n"
        "%s"
        "%s"
        "X-Content-Type-Options: nosniff\r\n"
        "Connection: close\r\n\r\n",
        statusCode,
        statusText,
        contentType.c_str(),
        body.size(),
        corsHdrs.c_str(),
        extraCacheHeader ? extraCacheHeader : "");
    if (headerLen > 0) SendAll(client, header, (size_t)headerLen);
    if (!body.empty()) SendAll(client, body.data(), body.size());
}

static void HandleClient(SOCKET client) {
    DWORD timeoutMs = 15000;
    setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, (const char*)&timeoutMs, sizeof(timeoutMs));

    std::string rawReq;
    char buf[8192];
    size_t headerEnd = std::string::npos;
    size_t contentLength = 0;

    while (rawReq.size() < 4 * 1024 * 1024) {
        int recvd = recv(client, buf, sizeof(buf), 0);
        if (recvd <= 0) break;
        rawReq.append(buf, (size_t)recvd);

        if (headerEnd == std::string::npos) {
            size_t pos = rawReq.find("\r\n\r\n");
            if (pos != std::string::npos) {
                headerEnd = pos + 4;
                std::string headersLower = rawReq.substr(0, pos);
                for (char& c : headersLower) c = (char)tolower((unsigned char)c);
                size_t clPos = headersLower.find("content-length:");
                if (clPos != std::string::npos) {
                    size_t valStart = clPos + 15;
                    while (valStart < headersLower.size() && (headersLower[valStart] == ' ' || headersLower[valStart] == '\t')) ++valStart;
                    contentLength = (size_t)strtoull(headersLower.c_str() + valStart, NULL, 10);
                    if (contentLength > 1024 * 1024) contentLength = 1024 * 1024;
                }
            }
        }
        if (headerEnd != std::string::npos && rawReq.size() >= headerEnd + contentLength) {
            break;
        }
    }

    if (rawReq.empty()) {
        closesocket(client);
        return;
    }

    size_t lineEnd = rawReq.find("\r\n");
    std::string reqLine = lineEnd == std::string::npos ? rawReq : rawReq.substr(0, lineEnd);
    std::string rawHeaders = (headerEnd != std::string::npos && lineEnd != std::string::npos && headerEnd > lineEnd + 2)
        ? rawReq.substr(lineEnd + 2, headerEnd - lineEnd - 2)
        : "";

    std::string method, rawUrl;
    {
        size_t sp1 = reqLine.find(' ');
        if (sp1 != std::string::npos) {
            method = reqLine.substr(0, sp1);
            size_t sp2 = reqLine.find(' ', sp1 + 1);
            if (sp2 != std::string::npos) rawUrl = reqLine.substr(sp1 + 1, sp2 - sp1 - 1);
            else rawUrl = reqLine.substr(sp1 + 1);
        }
    }

    std::string origin = ExtractHttpHeaderValue(rawHeaders, "origin");
    std::string allowedOrigin = IsAllowedLoopbackOrigin(origin) ? origin : "";

    if (method == "OPTIONS") {
        if (!origin.empty() && allowedOrigin.empty()) {
            SendHttpResponse(client, 403, "Forbidden", "text/plain; charset=utf-8", "Origin denied");
        } else {
            SendHttpResponse(client, 204, "No Content", "text/plain; charset=utf-8", "", allowedOrigin);
        }
        closesocket(client);
        return;
    }

    std::string reqPath = rawUrl;
    size_t qm = rawUrl.find('?');
    if (qm != std::string::npos) {
        reqPath = rawUrl.substr(0, qm);
    }
    if (reqPath.empty() || reqPath == "/") {
        reqPath = "/index.html";
    }

    std::string reqBody;
    if (headerEnd != std::string::npos && rawReq.size() > headerEnd) {
        size_t availBody = rawReq.size() - headerEnd;
        size_t take = contentLength > 0 && contentLength < availBody ? contentLength : availBody;
        reqBody = rawReq.substr(headerEnd, take);
    }

    // Native Admin Security Endpoints
    if (reqPath.rfind("/api/admin/", 0) == 0) {
        if (!origin.empty() && allowedOrigin.empty()) {
            SendHttpResponse(client, 403, "Forbidden", "application/json; charset=utf-8",
                "{\"error\":\"Cross-origin admin request denied.\"}");
            closesocket(client);
            return;
        }

        if (reqPath == "/api/admin/status" && method == "GET") {
            std::string token = ExtractBearerToken(rawHeaders);
            if (IsValidSessionToken(token)) {
                SendHttpResponse(client, 200, "OK", "application/json; charset=utf-8",
                    "{\"unlocked\":true}", allowedOrigin);
            } else {
                SendHttpResponse(client, 401, "Unauthorized", "application/json; charset=utf-8",
                    "{\"unlocked\":false}", allowedOrigin);
            }
            closesocket(client);
            return;
        }

        if (reqPath == "/api/admin/unlock" && method == "POST") {
            ULONGLONG nowMs = GetTickCount64();
            EnterCriticalSection(&g_authLock);
            bool lockedOut = (nowMs < g_unlockLockoutUntilMs);
            LeaveCriticalSection(&g_authLock);
            if (lockedOut) {
                SendHttpResponse(client, 429, "Too Many Requests", "application/json; charset=utf-8",
                    "{\"ok\":false,\"error\":\"Too many incorrect attempts. Wait a few seconds and try again.\"}",
                    allowedOrigin);
                closesocket(client);
                return;
            }

            std::string password;
            if (!ExtractJsonStringField(reqBody, "password", password) || password.empty() || password.size() > 256) {
                SendHttpResponse(client, 400, "Bad Request", "application/json; charset=utf-8",
                    "{\"ok\":false,\"error\":\"Password is required.\"}", allowedOrigin);
                closesocket(client);
                return;
            }

            std::string computedHash = Sha256Hex(std::string("ep1qu3-admin-v1:") + password);
            std::string expectedHash(EPIQUE_ADMIN_PASS_HASH);
            // Scrub plaintext password copy
            for (char& ch : password) ch = 0;

            if (!ConstantTimeEquals(computedHash, expectedHash)) {
                EnterCriticalSection(&g_authLock);
                g_failedUnlockAttempts++;
                if (g_failedUnlockAttempts >= 5) {
                    g_unlockLockoutUntilMs = GetTickCount64() + 3000;
                    g_failedUnlockAttempts = 0;
                }
                LeaveCriticalSection(&g_authLock);
                SendHttpResponse(client, 401, "Unauthorized", "application/json; charset=utf-8",
                    "{\"ok\":false,\"error\":\"Incorrect admin password.\"}", allowedOrigin);
                closesocket(client);
                return;
            }

            std::string token = GenerateRandomTokenHex();
            if (token.empty()) {
                SendHttpResponse(client, 500, "Internal Server Error", "application/json; charset=utf-8",
                    "{\"ok\":false,\"error\":\"Could not initialize session security token.\"}", allowedOrigin);
                closesocket(client);
                return;
            }

            EnterCriticalSection(&g_authLock);
            g_failedUnlockAttempts = 0;
            g_unlockLockoutUntilMs = 0;
            LeaveCriticalSection(&g_authLock);

            RegisterSessionToken(token);
            std::string resp = std::string("{\"ok\":true,\"token\":\"") + token + "\"}";
            SendHttpResponse(client, 200, "OK", "application/json; charset=utf-8", resp, allowedOrigin);
            closesocket(client);
            return;
        }

        if (reqPath == "/api/admin/logout" && method == "POST") {
            std::string token = ExtractBearerToken(rawHeaders);
            RevokeSessionToken(token);
            SendHttpResponse(client, 200, "OK", "application/json; charset=utf-8",
                "{\"ok\":true}", allowedOrigin);
            closesocket(client);
            return;
        }

        SendHttpResponse(client, 404, "Not Found", "application/json; charset=utf-8",
            "{\"error\":\"Unknown admin endpoint.\"}", allowedOrigin);
        closesocket(client);
        return;
    }

    // Security: sanitize static file path against traversal
    if (reqPath.find("..") != std::string::npos) {
        SendHttpResponse(client, 403, "Forbidden", "text/plain; charset=utf-8", "Access denied");
        closesocket(client);
        return;
    }

    std::wstring localSub;
    for (char c : reqPath) {
        localSub += (c == '/') ? L'\\' : (wchar_t)(unsigned char)c;
    }

    std::wstring targetFile = g_appDir + localSub;
    DWORD attrs = GetFileAttributesW(targetFile.c_str());

    if (attrs == INVALID_FILE_ATTRIBUTES || (attrs & FILE_ATTRIBUTE_DIRECTORY)) {
        if (reqPath.find('.') == std::string::npos) {
            targetFile = g_appDir + L"\\index.html";
            reqPath = "/index.html";
            attrs = GetFileAttributesW(targetFile.c_str());
        }
    }

    if (attrs == INVALID_FILE_ATTRIBUTES || (attrs & FILE_ATTRIBUTE_DIRECTORY)) {
        SendHttpResponse(client, 404, "Not Found", "text/plain; charset=utf-8", "File Not Found");
        closesocket(client);
        return;
    }

    FILE* fp = _wfopen(targetFile.c_str(), L"rb");
    if (!fp) {
        SendHttpResponse(client, 500, "Internal Server Error", "text/plain; charset=utf-8", "Cannot open file");
        closesocket(client);
        return;
    }

    fseek(fp, 0, SEEK_END);
    long fsize = ftell(fp);
    fseek(fp, 0, SEEK_SET);

    const char* mime = GetMimeType(reqPath);
    const char* cacheHdr = (reqPath == "/index.html")
        ? "Cache-Control: no-cache, no-store, must-revalidate\r\n"
        : "Cache-Control: public, max-age=86400\r\n";

    char header[512];
    int headerLen = snprintf(header, sizeof(header),
        "HTTP/1.1 200 OK\r\n"
        "Content-Type: %s\r\n"
        "Content-Length: %ld\r\n"
        "%s"
        "X-Content-Type-Options: nosniff\r\n"
        "Connection: close\r\n\r\n",
        mime, fsize, cacheHdr);
    if (headerLen > 0) SendAll(client, header, (size_t)headerLen);

    char chunk[16384];
    size_t nRead;
    while ((nRead = fread(chunk, 1, sizeof(chunk), fp)) > 0) {
        SendAll(client, chunk, nRead);
    }
    fclose(fp);
    closesocket(client);
}

static DWORD WINAPI ClientWorkerThread(LPVOID lpParam) {
    SOCKET client = (SOCKET)(uintptr_t)lpParam;
    HandleClient(client);
    return 0;
}

static DWORD WINAPI HttpServerThread(LPVOID) {
    while (g_running) {
        fd_set readFds;
        FD_ZERO(&readFds);
        if (g_listenV4 != INVALID_SOCKET) FD_SET(g_listenV4, &readFds);
        if (g_listenV6 != INVALID_SOCKET) FD_SET(g_listenV6, &readFds);
        timeval tv;
        tv.tv_sec = 0;
        tv.tv_usec = 200000;

        int ready = select(0, &readFds, NULL, NULL, &tv);
        if (ready <= 0) continue;

        if (g_listenV4 != INVALID_SOCKET && FD_ISSET(g_listenV4, &readFds)) {
            SOCKET client = accept(g_listenV4, NULL, NULL);
            if (client != INVALID_SOCKET) {
                HANDLE hWorker = CreateThread(NULL, 0, ClientWorkerThread, (LPVOID)(uintptr_t)client, 0, NULL);
                if (hWorker) CloseHandle(hWorker);
                else closesocket(client);
            }
        }
        if (g_listenV6 != INVALID_SOCKET && FD_ISSET(g_listenV6, &readFds)) {
            SOCKET client = accept(g_listenV6, NULL, NULL);
            if (client != INVALID_SOCKET) {
                HANDLE hWorker = CreateThread(NULL, 0, ClientWorkerThread, (LPVOID)(uintptr_t)client, 0, NULL);
                if (hWorker) CloseHandle(hWorker);
                else closesocket(client);
            }
        }
    }
    return 0;
}

static bool StartDualStackServer() {
    for (int port = 34667; port <= 34677; ++port) {
        SOCKET s4 = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (s4 == INVALID_SOCKET) continue;

        BOOL reuse = TRUE;
        setsockopt(s4, SOL_SOCKET, SO_REUSEADDR, (const char*)&reuse, sizeof(reuse));

        sockaddr_in addr4;
        ZeroMemory(&addr4, sizeof(addr4));
        addr4.sin_family = AF_INET;
        addr4.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        addr4.sin_port = htons((u_short)port);

        if (bind(s4, (sockaddr*)&addr4, sizeof(addr4)) == SOCKET_ERROR || listen(s4, 32) == SOCKET_ERROR) {
            closesocket(s4);
            continue;
        }

        SOCKET s6 = socket(AF_INET6, SOCK_STREAM, IPPROTO_TCP);
        if (s6 != INVALID_SOCKET) {
            BOOL v6only = TRUE;
            setsockopt(s6, IPPROTO_IPV6, IPV6_V6ONLY, (const char*)&v6only, sizeof(v6only));
            setsockopt(s6, SOL_SOCKET, SO_REUSEADDR, (const char*)&reuse, sizeof(reuse));

            sockaddr_in6 addr6;
            ZeroMemory(&addr6, sizeof(addr6));
            addr6.sin6_family = AF_INET6;
            addr6.sin6_addr = in6addr_loopback;
            addr6.sin6_port = htons((u_short)port);

            if (bind(s6, (sockaddr*)&addr6, sizeof(addr6)) == SOCKET_ERROR || listen(s6, 32) == SOCKET_ERROR) {
                closesocket(s6);
                s6 = INVALID_SOCKET;
            }
        }

        g_listenV4 = s4;
        g_listenV6 = s6;
        g_serverPort = port;
        return true;
    }
    return false;
}

// ---------------------------------------------------------------------------
// Custom Frameless WebView2 Host + Auth Popup Support
// ---------------------------------------------------------------------------

template <typename InterfaceT, typename FnT>
class WebView2Handler : public InterfaceT {
public:
    WebView2Handler(REFIID iid, FnT fn) : m_refCount(1), m_iid(iid), m_fn(fn) {}
    virtual ~WebView2Handler() = default;

    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (IsEqualIID(riid, IID_IUnknown) || IsEqualIID(riid, m_iid)) {
            *ppv = static_cast<InterfaceT*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = NULL;
        return E_NOINTERFACE;
    }

    ULONG STDMETHODCALLTYPE AddRef() override {
        return (ULONG)InterlockedIncrement(&m_refCount);
    }

    ULONG STDMETHODCALLTYPE Release() override {
        ULONG count = (ULONG)InterlockedDecrement(&m_refCount);
        if (count == 0) delete this;
        return count;
    }

protected:
    LONG m_refCount;
    IID m_iid;
    FnT m_fn;
};

template <typename FnT>
class EnvCompletedHandler : public WebView2Handler<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, FnT> {
public:
    explicit EnvCompletedHandler(FnT fn)
        : WebView2Handler<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, FnT>(
              IID_ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, fn) {}
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT errorCode, ICoreWebView2Environment* env) override {
        return this->m_fn(errorCode, env);
    }
};

template <typename FnT>
class ControllerCompletedHandler : public WebView2Handler<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, FnT> {
public:
    explicit ControllerCompletedHandler(FnT fn)
        : WebView2Handler<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, FnT>(
              IID_ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, fn) {}
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT errorCode, ICoreWebView2Controller* controller) override {
        return this->m_fn(errorCode, controller);
    }
};

template <typename FnT>
class WebMessageHandler : public WebView2Handler<ICoreWebView2WebMessageReceivedEventHandler, FnT> {
public:
    explicit WebMessageHandler(FnT fn)
        : WebView2Handler<ICoreWebView2WebMessageReceivedEventHandler, FnT>(
              IID_ICoreWebView2WebMessageReceivedEventHandler, fn) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2* sender, ICoreWebView2WebMessageReceivedEventArgs* args) override {
        return this->m_fn(sender, args);
    }
};

template <typename FnT>
class NewWindowHandler : public WebView2Handler<ICoreWebView2NewWindowRequestedEventHandler, FnT> {
public:
    explicit NewWindowHandler(FnT fn)
        : WebView2Handler<ICoreWebView2NewWindowRequestedEventHandler, FnT>(
              IID_ICoreWebView2NewWindowRequestedEventHandler, fn) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2* sender, ICoreWebView2NewWindowRequestedEventArgs* args) override {
        return this->m_fn(sender, args);
    }
};

template <typename FnT>
class WindowCloseHandler : public WebView2Handler<ICoreWebView2WindowCloseRequestedEventHandler, FnT> {
public:
    explicit WindowCloseHandler(FnT fn)
        : WebView2Handler<ICoreWebView2WindowCloseRequestedEventHandler, FnT>(
              IID_ICoreWebView2WindowCloseRequestedEventHandler, fn) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2* sender, IUnknown* args) override {
        return this->m_fn(sender, args);
    }
};

template <typename FnT>
class AddScriptCompletedHandler : public WebView2Handler<ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler, FnT> {
public:
    explicit AddScriptCompletedHandler(FnT fn)
        : WebView2Handler<ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler, FnT>(
              IID_ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler, fn) {}
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT errorCode, LPCWSTR result) override {
        return this->m_fn(errorCode, result);
    }
};

struct PopupWindowState {
    HWND hwnd;
    ICoreWebView2Controller* controller;
};

static LRESULT CALLBACK PopupWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    PopupWindowState* state = (PopupWindowState*)GetWindowLongPtrW(hwnd, GWLP_USERDATA);
    switch (msg) {
        case WM_SIZE:
            if (state && state->controller) {
                RECT rc;
                GetClientRect(hwnd, &rc);
                state->controller->put_Bounds(rc);
            }
            return 0;
        case WM_ACTIVATE:
            if (state && state->controller) {
                state->controller->NotifyParentWindowPositionChanged();
            }
            return 0;
        case WM_NCDESTROY:
            if (state) {
                if (state->controller) {
                    state->controller->Close();
                    state->controller->Release();
                }
                delete state;
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            return 0;
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

static bool ShouldOpenInPopupWindow(const std::wstring& uri) {
    if (uri.empty() || uri.rfind(L"about:blank", 0) == 0) return true;
    if (uri.rfind(L"http://localhost:", 0) == 0 || uri.rfind(L"https://localhost:", 0) == 0) return true;
    if (uri.find(L"accounts.google.com") != std::wstring::npos ||
        uri.find(L"firebaseapp.com/__/auth") != std::wstring::npos ||
        uri.find(L"google.com/recaptcha") != std::wstring::npos ||
        uri.find(L"gstatic.com") != std::wstring::npos) {
        return true;
    }
    return false;
}

static std::wstring BuildAdminDesktopBridgeInitScript() {
    return L"(function(){"
           L"if(window.EpiqueAdminDesktop) return;"
           L"window.__epiqueAdminMax = false;"
           L"window.EpiqueAdminDesktop = {"
           L"  isNativeAdminDesktop: function(){ return true; },"
           L"  setSystemTheme: function(t){ try{ if(window.chrome && window.chrome.webview) window.chrome.webview.postMessage(t==='dark'?'theme:dark':'theme:light'); }catch(e){} },"
           L"  startDrag: function(){ try{ if(window.chrome && window.chrome.webview) window.chrome.webview.postMessage('drag'); }catch(e){} },"
           L"  startResize: function(dir){ try{ if(window.chrome && window.chrome.webview && dir) window.chrome.webview.postMessage('resize:' + dir); }catch(e){} },"
           L"  minimize: function(){ try{ if(window.chrome && window.chrome.webview) window.chrome.webview.postMessage('minimize'); }catch(e){} },"
           L"  toggleMaximize: function(){ try{ if(window.chrome && window.chrome.webview) window.chrome.webview.postMessage('toggleMaximize'); }catch(e){} },"
           L"  close: function(){ try{ if(window.chrome && window.chrome.webview) window.chrome.webview.postMessage('close'); }catch(e){} },"
           L"  isMaximized: function(){ return Boolean(window.__epiqueAdminMax); }"
           L"};"
           L"})();";
}

static int GetResizeBorderPx(HWND hwnd) {
    if (!hwnd || IsZoomed(hwnd)) return 0;
    return 1;
}

static void ResizeMainWebView() {
    if (!g_mainHwnd || !g_mainController) return;
    RECT rc;
    GetClientRect(g_mainHwnd, &rc);
    int border = GetResizeBorderPx(g_mainHwnd);
    if (border > 0 && (rc.right - rc.left) > border * 2 && (rc.bottom - rc.top) > border * 2) {
        rc.left += border;
        rc.top += border;
        rc.right -= border;
        rc.bottom -= border;
    }
    g_mainController->put_Bounds(rc);
}

static void NotifyMaximizedStateToWebView() {
    if (!g_mainWebView || !g_mainHwnd) return;
    BOOL zoomed = IsZoomed(g_mainHwnd);
    std::wstring script = std::wstring(L"window.__epiqueAdminMax = ") +
        (zoomed ? L"true;" : L"false;") +
        L"window.dispatchEvent(new Event('resize'));";
    g_mainWebView->ExecuteScript(script.c_str(), NULL);
}

static LRESULT CALLBACK MainWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_NCCALCSIZE: {
            if (wParam == TRUE) {
                if (IsZoomed(hwnd)) {
                    NCCALCSIZE_PARAMS* params = (NCCALCSIZE_PARAMS*)lParam;
                    HMONITOR hMon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                    MONITORINFO mi;
                    mi.cbSize = sizeof(mi);
                    if (GetMonitorInfoW(hMon, &mi)) {
                        params->rgrc[0] = mi.rcWork;
                    }
                }
                return 0;
            }
            break;
        }
        case WM_NCHITTEST: {
            if (!IsZoomed(hwnd)) {
                POINT pt = { GET_X_LPARAM(lParam), GET_Y_LPARAM(lParam) };
                RECT rc;
                GetWindowRect(hwnd, &rc);
                int border = GetResizeBorderPx(hwnd) + 4;
                bool left = pt.x >= rc.left && pt.x < rc.left + border;
                bool right = pt.x < rc.right && pt.x >= rc.right - border;
                bool top = pt.y >= rc.top && pt.y < rc.top + border;
                bool bottom = pt.y < rc.bottom && pt.y >= rc.bottom - border;

                if (top && left) return HTTOPLEFT;
                if (top && right) return HTTOPRIGHT;
                if (bottom && left) return HTBOTTOMLEFT;
                if (bottom && right) return HTBOTTOMRIGHT;
                if (left) return HTLEFT;
                if (right) return HTRIGHT;
                if (top) return HTTOP;
                if (bottom) return HTBOTTOM;
            }
            break;
        }
        case WM_GETMINMAXINFO: {
            MINMAXINFO* mmi = (MINMAXINFO*)lParam;
            mmi->ptMinTrackSize.x = 780;
            mmi->ptMinTrackSize.y = 560;
            HMONITOR hMon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            MONITORINFO mi;
            mi.cbSize = sizeof(mi);
            if (GetMonitorInfoW(hMon, &mi)) {
                mmi->ptMaxPosition.x = mi.rcWork.left - mi.rcMonitor.left;
                mmi->ptMaxPosition.y = mi.rcWork.top - mi.rcMonitor.top;
                mmi->ptMaxSize.x = mi.rcWork.right - mi.rcWork.left;
                mmi->ptMaxSize.y = mi.rcWork.bottom - mi.rcWork.top;
            }
            return 0;
        }
        case WM_SIZE:
            ResizeMainWebView();
            NotifyMaximizedStateToWebView();
            InvalidateRect(hwnd, NULL, FALSE);
            return 0;
        case WM_MOVE:
        case WM_ACTIVATE:
            if (g_mainController) g_mainController->NotifyParentWindowPositionChanged();
            return 0;
        case WM_DPICHANGED: {
            RECT* suggested = (RECT*)lParam;
            SetWindowPos(hwnd, NULL,
                suggested->left, suggested->top,
                suggested->right - suggested->left,
                suggested->bottom - suggested->top,
                SWP_NOZORDER | SWP_NOACTIVATE);
            ResizeMainWebView();
            return 0;
        }
        case WM_PAINT: {
            PAINTSTRUCT ps;
            HDC hdc = BeginPaint(hwnd, &ps);
            RECT rc;
            GetClientRect(hwnd, &rc);
            HBRUSH bgBrush = g_isDarkTheme ? g_darkBrush : g_lightBrush;
            if (bgBrush) FillRect(hdc, &rc, bgBrush);
            if (!IsZoomed(hwnd)) {
                HBRUSH edgeBrush = CreateSolidBrush(g_isDarkTheme ? RGB(38, 38, 44) : RGB(222, 222, 228));
                FrameRect(hdc, &rc, edgeBrush);
                DeleteObject(edgeBrush);
            }
            EndPaint(hwnd, &ps);
            return 0;
        }
        case WM_ERASEBKGND: {
            HDC hdc = (HDC)wParam;
            RECT rc;
            GetClientRect(hwnd, &rc);
            HBRUSH br = g_isDarkTheme ? g_darkBrush : g_lightBrush;
            if (br) {
                FillRect(hdc, &rc, br);
                return 1;
            }
            break;
        }
        case WM_DESTROY:
            g_running = false;
            if (g_mainController) {
                g_mainController->Close();
                g_mainController->Release();
                g_mainController = NULL;
            }
            if (g_mainWebView) {
                g_mainWebView->Release();
                g_mainWebView = NULL;
            }
            PostQuitMessage(0);
            return 0;
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

static std::wstring FindFallbackBrowserExecutable() {
    wchar_t buf[MAX_PATH];
    const wchar_t* suffixes[] = {
        L"\\Microsoft\\Edge\\Application\\msedge.exe",
        L"\\Google\\Chrome\\Application\\chrome.exe",
    };
    const wchar_t* envs[] = { L"ProgramFiles(x86)", L"ProgramFiles", L"LOCALAPPDATA" };
    for (const wchar_t* suf : suffixes) {
        for (const wchar_t* env : envs) {
            if (GetEnvironmentVariableW(env, buf, MAX_PATH)) {
                std::wstring p = std::wstring(buf) + suf;
                if (GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) return p;
            }
        }
    }
    return L"";
}

static void LaunchBrowserFallback(const std::wstring& appUrl) {
    std::wstring browserExe = FindFallbackBrowserExecutable();
    std::wstring userDataDir = g_baseDir + L"\\UserData";
    CreateDirectoryW(userDataDir.c_str(), NULL);

    if (!browserExe.empty()) {
        std::wstring cmd = L"\"" + browserExe + L"\" --app=\"" + appUrl +
            L"\" --user-data-dir=\"" + userDataDir + L"\" --window-size=1360,860";
        STARTUPINFOW si;
        PROCESS_INFORMATION pi;
        ZeroMemory(&si, sizeof(si));
        si.cb = sizeof(si);
        ZeroMemory(&pi, sizeof(pi));
        std::vector<wchar_t> cmdBuf(cmd.begin(), cmd.end());
        cmdBuf.push_back(0);
        if (CreateProcessW(NULL, cmdBuf.data(), NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) {
            WaitForSingleObject(pi.hProcess, INFINITE);
            CloseHandle(pi.hProcess);
            CloseHandle(pi.hThread);
            return;
        }
    }
    ShellExecuteW(NULL, L"open", appUrl.c_str(), NULL, NULL, SW_SHOWNORMAL);
    Sleep(1800000);
}

static bool RunCustomWebView2Window(HINSTANCE hInstance, int nCmdShow, const std::wstring& appUrl) {
    if (GetFileAttributesW(g_loaderDllPath.c_str()) == INVALID_FILE_ATTRIBUTES) {
        return false;
    }

    g_loaderModule = LoadLibraryW(g_loaderDllPath.c_str());
    if (!g_loaderModule) return false;

    auto pCreateEnv = (PFN_CreateCoreWebView2EnvironmentWithOptions)GetProcAddress(
        g_loaderModule, "CreateCoreWebView2EnvironmentWithOptions");
    if (!pCreateEnv) {
        FreeLibrary(g_loaderModule);
        g_loaderModule = NULL;
        return false;
    }

    WNDCLASSEXW wcex;
    ZeroMemory(&wcex, sizeof(wcex));
    wcex.cbSize = sizeof(wcex);
    wcex.style = CS_HREDRAW | CS_VREDRAW;
    wcex.lpfnWndProc = MainWndProc;
    wcex.hInstance = hInstance;
    wcex.hIcon = LoadIconW(hInstance, MAKEINTRESOURCEW(1));
    wcex.hIconSm = LoadIconW(hInstance, MAKEINTRESOURCEW(1));
    wcex.hCursor = LoadCursorW(NULL, MAKEINTRESOURCEW(32512));
    wcex.hbrBackground = g_isDarkTheme ? g_darkBrush : g_lightBrush;
    wcex.lpszClassName = MAIN_WND_CLASS;
    RegisterClassExW(&wcex);

    WNDCLASSEXW pwcex;
    ZeroMemory(&pwcex, sizeof(pwcex));
    pwcex.cbSize = sizeof(pwcex);
    pwcex.lpfnWndProc = PopupWndProc;
    pwcex.hInstance = hInstance;
    pwcex.hIcon = LoadIconW(hInstance, MAKEINTRESOURCEW(1));
    pwcex.hIconSm = LoadIconW(hInstance, MAKEINTRESOURCEW(1));
    pwcex.hCursor = LoadCursorW(NULL, MAKEINTRESOURCEW(32512));
    pwcex.hbrBackground = g_isDarkTheme ? g_darkBrush : g_lightBrush;
    pwcex.lpszClassName = POPUP_WND_CLASS;
    RegisterClassExW(&pwcex);

    int screenW = GetSystemMetrics(SM_CXSCREEN);
    int screenH = GetSystemMetrics(SM_CYSCREEN);
    int winW = screenW >= 1480 ? 1360 : (screenW * 88 / 100);
    int winH = screenH >= 960 ? 860 : (screenH * 88 / 100);
    int winX = (screenW - winW) / 2;
    int winY = (screenH - winH) / 2;

    g_mainHwnd = CreateWindowExW(
        WS_EX_APPWINDOW,
        MAIN_WND_CLASS,
        APP_WINDOW_TITLE,
        WS_POPUP | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU | WS_CLIPCHILDREN,
        winX, winY, winW, winH,
        NULL, NULL, hInstance, NULL);

    if (!g_mainHwnd) return false;

    ApplyDwmWindowTheme(g_mainHwnd, g_isDarkTheme);
    ShowWindow(g_mainHwnd, nCmdShow);
    UpdateWindow(g_mainHwnd);

    std::wstring userDataDir = g_baseDir + L"\\WebView2Data";
    CreateDirectoryW(userDataDir.c_str(), NULL);

    bool envFailed = false;

    auto envHandler = new EnvCompletedHandler([&, appUrl, hInstance](HRESULT hr, ICoreWebView2Environment* env) -> HRESULT {
        if (FAILED(hr) || !env) {
            envFailed = true;
            PostQuitMessage(0);
            return S_OK;
        }
        g_webviewEnv = env;
        g_webviewEnv->AddRef();

        auto ctrlHandler = new ControllerCompletedHandler([appUrl, hInstance](HRESULT chr, ICoreWebView2Controller* controller) -> HRESULT {
            if (FAILED(chr) || !controller) {
                PostQuitMessage(0);
                return S_OK;
            }
            g_mainController = controller;
            g_mainController->AddRef();

            ApplyWebViewBackgroundColor(g_mainController, g_isDarkTheme);
            g_mainController->put_IsVisible(TRUE);
            ResizeMainWebView();

            if (SUCCEEDED(g_mainController->get_CoreWebView2(&g_mainWebView)) && g_mainWebView) {
                ICoreWebView2Settings* settings = NULL;
                if (SUCCEEDED(g_mainWebView->get_Settings(&settings)) && settings) {
                    settings->put_IsStatusBarEnabled(FALSE);
                    settings->put_IsZoomControlEnabled(FALSE);
                    settings->put_AreDefaultContextMenusEnabled(TRUE);
                    settings->Release();
                }

                EventRegistrationToken msgToken;
                auto msgHandler = new WebMessageHandler([](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                    LPWSTR raw = NULL;
                    if (SUCCEEDED(args->TryGetWebMessageAsString(&raw)) && raw) {
                        std::wstring msg(raw);
                        CoTaskMemFree(raw);

                        if (msg == L"drag" && g_mainHwnd) {
                            ReleaseCapture();
                            PostMessageW(g_mainHwnd, WM_SYSCOMMAND, SC_MOVE | 0x0002, 0);
                        } else if (msg.rfind(L"resize:", 0) == 0 && g_mainHwnd && !IsZoomed(g_mainHwnd)) {
                            std::wstring dir = msg.substr(7);
                            WPARAM wmsz = 0;
                            if (dir == L"left") wmsz = 1;
                            else if (dir == L"right") wmsz = 2;
                            else if (dir == L"top") wmsz = 3;
                            else if (dir == L"topleft") wmsz = 4;
                            else if (dir == L"topright") wmsz = 5;
                            else if (dir == L"bottom") wmsz = 6;
                            else if (dir == L"bottomleft") wmsz = 7;
                            else if (dir == L"bottomright") wmsz = 8;
                            if (wmsz != 0) {
                                ReleaseCapture();
                                PostMessageW(g_mainHwnd, WM_SYSCOMMAND, SC_SIZE | wmsz, 0);
                            }
                        } else if (msg == L"minimize" && g_mainHwnd) {
                            ShowWindow(g_mainHwnd, SW_MINIMIZE);
                        } else if (msg == L"toggleMaximize" && g_mainHwnd) {
                            ShowWindow(g_mainHwnd, IsZoomed(g_mainHwnd) ? SW_RESTORE : SW_MAXIMIZE);
                            NotifyMaximizedStateToWebView();
                        } else if (msg == L"close" && g_mainHwnd) {
                            PostMessageW(g_mainHwnd, WM_CLOSE, 0, 0);
                        } else if (msg == L"theme:dark") {
                            SetAppTheme(true);
                        } else if (msg == L"theme:light") {
                            SetAppTheme(false);
                        }
                    }
                    return S_OK;
                });
                g_mainWebView->add_WebMessageReceived(msgHandler, &msgToken);
                msgHandler->Release();

                EventRegistrationToken nwToken;
                auto nwHandler = new NewWindowHandler([hInstance](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
                    LPWSTR uriPtr = NULL;
                    std::wstring uri;
                    if (SUCCEEDED(args->get_Uri(&uriPtr)) && uriPtr) {
                        uri = uriPtr;
                        CoTaskMemFree(uriPtr);
                    }

                    if (!ShouldOpenInPopupWindow(uri)) {
                        ShellExecuteW(NULL, L"open", uri.c_str(), NULL, NULL, SW_SHOWNORMAL);
                        args->put_Handled(TRUE);
                        return S_OK;
                    }

                    if (!g_webviewEnv) return S_OK;

                    ICoreWebView2Deferral* deferral = NULL;
                    if (FAILED(args->GetDeferral(&deferral)) || !deferral) return S_OK;

                    args->AddRef();
                    HWND popupHwnd = CreateWindowExW(
                        0,
                        POPUP_WND_CLASS,
                        L"Sign in - Epique Admin Console",
                        WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                        CW_USEDEFAULT, CW_USEDEFAULT, 520, 680,
                        g_mainHwnd, NULL, hInstance, NULL);

                    if (!popupHwnd) {
                        args->Release();
                        deferral->Complete();
                        deferral->Release();
                        return S_OK;
                    }

                    ApplyDwmWindowTheme(popupHwnd, g_isDarkTheme);
                    PopupWindowState* state = new PopupWindowState{ popupHwnd, NULL };
                    SetWindowLongPtrW(popupHwnd, GWLP_USERDATA, (LONG_PTR)state);

                    auto popupCtrlHandler = new ControllerCompletedHandler([popupHwnd, state, args, deferral](HRESULT phr, ICoreWebView2Controller* pCtrl) -> HRESULT {
                        if (SUCCEEDED(phr) && pCtrl && IsWindow(popupHwnd)) {
                            state->controller = pCtrl;
                            pCtrl->AddRef();
                            ApplyWebViewBackgroundColor(pCtrl, g_isDarkTheme);

                            RECT rc;
                            GetClientRect(popupHwnd, &rc);
                            pCtrl->put_Bounds(rc);
                            pCtrl->put_IsVisible(TRUE);

                            ICoreWebView2* pWeb = NULL;
                            if (SUCCEEDED(pCtrl->get_CoreWebView2(&pWeb)) && pWeb) {
                                EventRegistrationToken closeToken;
                                auto closeHandler = new WindowCloseHandler([popupHwnd](ICoreWebView2*, IUnknown*) -> HRESULT {
                                    if (IsWindow(popupHwnd)) DestroyWindow(popupHwnd);
                                    return S_OK;
                                });
                                pWeb->add_WindowCloseRequested(closeHandler, &closeToken);
                                closeHandler->Release();

                                args->put_NewWindow(pWeb);
                                args->put_Handled(TRUE);
                                pWeb->Release();
                            }
                        } else if (IsWindow(popupHwnd)) {
                            DestroyWindow(popupHwnd);
                        }
                        args->Release();
                        deferral->Complete();
                        deferral->Release();
                        return S_OK;
                    });
                    g_webviewEnv->CreateCoreWebView2Controller(popupHwnd, popupCtrlHandler);
                    popupCtrlHandler->Release();
                    return S_OK;
                });
                g_mainWebView->add_NewWindowRequested(nwHandler, &nwToken);
                nwHandler->Release();

                std::wstring initScript = BuildAdminDesktopBridgeInitScript();
                auto scriptDoneHandler = new AddScriptCompletedHandler([appUrl](HRESULT, LPCWSTR) -> HRESULT {
                    if (g_mainWebView) {
                        g_mainWebView->Navigate(appUrl.c_str());
                    }
                    return S_OK;
                });
                HRESULT addScriptHr = g_mainWebView->AddScriptToExecuteOnDocumentCreated(initScript.c_str(), scriptDoneHandler);
                scriptDoneHandler->Release();
                if (FAILED(addScriptHr)) {
                    g_mainWebView->Navigate(appUrl.c_str());
                }
            }
            return S_OK;
        });

        g_webviewEnv->CreateCoreWebView2Controller(g_mainHwnd, ctrlHandler);
        ctrlHandler->Release();
        return S_OK;
    });

    HRESULT initHr = pCreateEnv(NULL, userDataDir.c_str(), NULL, envHandler);
    envHandler->Release();

    if (FAILED(initHr)) {
        DestroyWindow(g_mainHwnd);
        g_mainHwnd = NULL;
        return false;
    }

    MSG msg;
    while (GetMessageW(&msg, NULL, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    if (g_webviewEnv) {
        g_webviewEnv->Release();
        g_webviewEnv = NULL;
    }
    if (g_loaderModule) {
        FreeLibrary(g_loaderModule);
        g_loaderModule = NULL;
    }

    return !envFailed;
}

int WINAPI WinMain(HINSTANCE hInstance, HINSTANCE, LPSTR, int nCmdShow) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    InitializeCriticalSection(&g_authLock);

    HANDLE hMutex = CreateMutexW(NULL, TRUE, MUTEX_NAME);
    if (GetLastError() == ERROR_ALREADY_EXISTS) {
        HWND existingWnd = FindWindowW(MAIN_WND_CLASS, NULL);
        if (!existingWnd) existingWnd = FindWindowW(NULL, APP_WINDOW_TITLE);
        if (existingWnd) {
            ShowWindow(existingWnd, SW_RESTORE);
            SetForegroundWindow(existingWnd);
        }
        if (hMutex) CloseHandle(hMutex);
        DeleteCriticalSection(&g_authLock);
        CoUninitialize();
        return 0;
    }

    g_baseDir = GetLocalAppDataDir();
    if (!EnsureAssetsExtracted(g_baseDir)) {
        MessageBoxW(NULL, L"Could not prepare Epique Admin Console resources.", L"Epique Admin Console", MB_ICONERROR | MB_OK);
        if (hMutex) CloseHandle(hMutex);
        DeleteCriticalSection(&g_authLock);
        CoUninitialize();
        return 1;
    }

    g_darkBrush = CreateSolidBrush(RGB(11, 13, 17));
    g_lightBrush = CreateSolidBrush(RGB(246, 247, 249));
    g_isDarkTheme = LoadPreferredDarkTheme(g_baseDir);

    WSADATA wsaData;
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) {
        MessageBoxW(NULL, L"Network initialization failed.", L"Epique Admin Console", MB_ICONERROR | MB_OK);
        if (hMutex) CloseHandle(hMutex);
        DeleteCriticalSection(&g_authLock);
        CoUninitialize();
        return 1;
    }

    if (!StartDualStackServer()) {
        MessageBoxW(NULL, L"Could not start local Epique Admin security service.", L"Epique Admin Console", MB_ICONERROR | MB_OK);
        WSACleanup();
        if (hMutex) CloseHandle(hMutex);
        DeleteCriticalSection(&g_authLock);
        CoUninitialize();
        return 1;
    }

    HANDLE hServerThread = CreateThread(NULL, 0, HttpServerThread, NULL, 0, NULL);
    std::wstring appUrl = L"http://localhost:" + std::to_wstring(g_serverPort) + L"/";

    if (!RunCustomWebView2Window(hInstance, nCmdShow, appUrl)) {
        LaunchBrowserFallback(appUrl);
    }

    g_running = false;
    if (g_listenV4 != INVALID_SOCKET) {
        closesocket(g_listenV4);
        g_listenV4 = INVALID_SOCKET;
    }
    if (g_listenV6 != INVALID_SOCKET) {
        closesocket(g_listenV6);
        g_listenV6 = INVALID_SOCKET;
    }
    if (hServerThread) {
        WaitForSingleObject(hServerThread, 1200);
        CloseHandle(hServerThread);
    }
    if (g_darkBrush) DeleteObject(g_darkBrush);
    if (g_lightBrush) DeleteObject(g_lightBrush);
    WSACleanup();
    if (hMutex) CloseHandle(hMutex);
    DeleteCriticalSection(&g_authLock);
    CoUninitialize();
    return 0;
}
