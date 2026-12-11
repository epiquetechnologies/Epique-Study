#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <winsock2.h>
#include <ws2tcpip.h>
#include <shlobj.h>
#include <shellapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <string>
#include <vector>
#include <sstream>

#pragma comment(lib, "ws2_32.lib")
#pragma comment(lib, "shell32.lib")
#pragma comment(lib, "shlwapi.lib")

static const wchar_t* APP_VERSION = L"1.0.1";
static const wchar_t* MUTEX_NAME = L"Global\\EpiqueStudyStudio_SingleInstance_Mutex";
static const wchar_t* APP_WINDOW_TITLE = L"Epique Study Studio";

static volatile bool g_running = true;
static SOCKET g_listenSocket = INVALID_SOCKET;
static int g_serverPort = 0;
static std::wstring g_appDir;

static std::wstring GetLocalAppDataDir() {
    wchar_t path[MAX_PATH];
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, path))) {
        return std::wstring(path) + L"\\EpiqueStudyStudio";
    }
    const wchar_t* env = _wgetenv(L"LOCALAPPDATA");
    if (env) {
        return std::wstring(env) + L"\\EpiqueStudyStudio";
    }
    return L"C:\\EpiqueStudyStudio";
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
        WaitForSingleObject(pi.hProcess, 60000); // 60s max
        DWORD exitCode = 1;
        GetExitCodeProcess(pi.hProcess, &exitCode);
        CloseHandle(pi.hProcess);
        CloseHandle(pi.hThread);
        return exitCode == 0;
    }
    return false;
}

static bool EnsureAssetsExtracted(const std::wstring& baseDir) {
    std::wstring versionFile = baseDir + L"\\version.txt";
    g_appDir = baseDir + L"\\app";
    std::wstring indexFile = g_appDir + L"\\index.html";

    CreateDirectoryW(baseDir.c_str(), NULL);
    CreateDirectoryW(g_appDir.c_str(), NULL);

    bool needsExtraction = true;
    FILE* vf = _wfopen(versionFile.c_str(), L"r");
    if (vf) {
        wchar_t buf[64] = {0};
        if (fgetws(buf, 63, vf)) {
            // strip newline
            wchar_t* nl = wcschr(buf, L'\n');
            if (nl) *nl = 0;
            nl = wcschr(buf, L'\r');
            if (nl) *nl = 0;
            if (wcscmp(buf, APP_VERSION) == 0 && GetFileAttributesW(indexFile.c_str()) != INVALID_FILE_ATTRIBUTES) {
                needsExtraction = false;
            }
        }
        fclose(vf);
    }

    if (!needsExtraction) {
        return true;
    }

    HRSRC hRes = FindResourceW(NULL, MAKEINTRESOURCEW(100), MAKEINTRESOURCEW(10)); // RCDATA 100
    if (!hRes) {
        return false;
    }
    DWORD resSize = SizeofResource(NULL, hRes);
    HGLOBAL hGlobal = LoadResource(NULL, hRes);
    if (!hGlobal || resSize == 0) {
        return false;
    }
    const void* pData = LockResource(hGlobal);
    if (!pData) {
        return false;
    }

    std::wstring zipPath = baseDir + L"\\dist.zip";
    FILE* zf = _wfopen(zipPath.c_str(), L"wb");
    if (!zf) {
        return false;
    }
    fwrite(pData, 1, resSize, zf);
    fclose(zf);

    // Try Windows built-in tar.exe (available on Windows 10 build 17063+ and Windows 11)
    std::wstring tarCmd = L"tar.exe -xf \"" + zipPath + L"\" -C \"" + g_appDir + L"\"";
    bool extracted = RunCommandHidden(tarCmd, baseDir);

    if (!extracted || GetFileAttributesW(indexFile.c_str()) == INVALID_FILE_ATTRIBUTES) {
        // Fall back to PowerShell Expand-Archive
        std::wstring psCmd = L"powershell.exe -NoProfile -NonInteractive -Command \"Expand-Archive -Path '" +
                             zipPath + L"' -DestinationPath '" + g_appDir + L"' -Force\"";
        extracted = RunCommandHidden(psCmd, baseDir);
    }

    // Clean up temporary zip
    _wremove(zipPath.c_str());

    if (GetFileAttributesW(indexFile.c_str()) != INVALID_FILE_ATTRIBUTES) {
        FILE* outVf = _wfopen(versionFile.c_str(), L"w");
        if (outVf) {
            fputws(APP_VERSION, outVf);
            fclose(outVf);
        }
        return true;
    }

    return false;
}

static const char* GetMimeType(const std::string& path) {
    size_t dot = path.rfind('.');
    if (dot == std::string::npos) return "text/html; charset=utf-8";
    std::string ext = path.substr(dot);
    for (size_t i = 0; i < ext.length(); ++i) ext[i] = (char)tolower(ext[i]);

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
    if (ext == ".mp3") return "audio/mpeg";
    if (ext == ".wav") return "audio/wav";
    if (ext == ".pdf") return "application/pdf";
    return "application/octet-stream";
}

static void HandleClient(SOCKET client) {
    char reqBuf[4096];
    int recvd = recv(client, reqBuf, sizeof(reqBuf) - 1, 0);
    if (recvd <= 0) {
        closesocket(client);
        return;
    }
    reqBuf[recvd] = 0;

    char method[16] = {0};
    char url[1024] = {0};
    sscanf(reqBuf, "%15s %1023s", method, url);

    // Strip query string
    char* qm = strchr(url, '?');
    if (qm) *qm = 0;

    std::string reqPath = url;
    if (reqPath.empty() || reqPath == "/") {
        reqPath = "/index.html";
    }

    // API mocks for offline desktop support
    if (reqPath == "/api/beta/status" || reqPath == "/api/beta/redeem") {
        const char* jsonResp =
            "HTTP/1.1 200 OK\r\n"
            "Content-Type: application/json; charset=utf-8\r\n"
            "Access-Control-Allow-Origin: *\r\n"
            "Connection: close\r\n\r\n"
            "{\"hasBetaAccess\":true,\"betaTier\":\"pro\",\"guestAccessAllowed\":true,\"offlineMode\":true}";
        send(client, jsonResp, (int)strlen(jsonResp), 0);
        closesocket(client);
        return;
    }

    if (reqPath == "/api/ai/status") {
        const char* jsonResp =
            "HTTP/1.1 200 OK\r\n"
            "Content-Type: application/json; charset=utf-8\r\n"
            "Access-Control-Allow-Origin: *\r\n"
            "Connection: close\r\n\r\n"
            "{\"hasPrimaryGeminiKey\":false,\"hasFallbackGeminiKey\":false,\"curatedSyllabusRescueReady\":true,\"models\":[]}";
        send(client, jsonResp, (int)strlen(jsonResp), 0);
        closesocket(client);
        return;
    }

    if (reqPath == "/api/ai/tts/capabilities") {
        const char* jsonResp =
            "HTTP/1.1 200 OK\r\n"
            "Content-Type: application/json; charset=utf-8\r\n"
            "Access-Control-Allow-Origin: *\r\n"
            "Connection: close\r\n\r\n"
            "{\"hasGoogleCloudTts\":false,\"hasGeminiTts\":false,\"hasWebSpeechFallback\":true}";
        send(client, jsonResp, (int)strlen(jsonResp), 0);
        closesocket(client);
        return;
    }

    // Security: sanitize path against traversal
    if (reqPath.find("..") != std::string::npos) {
        const char* notFound = "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\nAccess denied";
        send(client, notFound, (int)strlen(notFound), 0);
        closesocket(client);
        return;
    }

    // Convert to wide path
    std::wstring localSub;
    for (char c : reqPath) {
        localSub += (c == '/') ? L'\\' : (wchar_t)c;
    }

    std::wstring targetFile = g_appDir + localSub;
    DWORD attrs = GetFileAttributesW(targetFile.c_str());

    // SPA fallback: if file does not exist and has no dot extension, serve index.html
    if (attrs == INVALID_FILE_ATTRIBUTES || (attrs & FILE_ATTRIBUTE_DIRECTORY)) {
        if (reqPath.find('.') == std::string::npos) {
            targetFile = g_appDir + L"\\index.html";
            reqPath = "/index.html";
            attrs = GetFileAttributesW(targetFile.c_str());
        }
    }

    if (attrs == INVALID_FILE_ATTRIBUTES || (attrs & FILE_ATTRIBUTE_DIRECTORY)) {
        const char* notFound = "HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\nFile Not Found";
        send(client, notFound, (int)strlen(notFound), 0);
        closesocket(client);
        return;
    }

    FILE* fp = _wfopen(targetFile.c_str(), L"rb");
    if (!fp) {
        const char* notFound = "HTTP/1.1 500 Internal Error\r\nConnection: close\r\n\r\nCannot open file";
        send(client, notFound, (int)strlen(notFound), 0);
        closesocket(client);
        return;
    }

    fseek(fp, 0, SEEK_END);
    long fsize = ftell(fp);
    fseek(fp, 0, SEEK_SET);

    const char* mime = GetMimeType(reqPath);
    char header[512];
    int headerLen = snprintf(header, sizeof(header),
        "HTTP/1.1 200 OK\r\n"
        "Content-Type: %s\r\n"
        "Content-Length: %ld\r\n"
        "Access-Control-Allow-Origin: *\r\n"
        "Cache-Control: public, max-age=86400\r\n"
        "Connection: close\r\n\r\n",
        mime, fsize);

    send(client, header, headerLen, 0);

    char chunk[8192];
    size_t nRead;
    while ((nRead = fread(chunk, 1, sizeof(chunk), fp)) > 0) {
        send(client, chunk, (int)nRead, 0);
    }
    fclose(fp);
    closesocket(client);
}

static DWORD WINAPI HttpServerThread(LPVOID lpParam) {
    while (g_running) {
        SOCKET client = accept(g_listenSocket, NULL, NULL);
        if (client == INVALID_SOCKET) {
            if (!g_running) break;
            Sleep(10);
            continue;
        }
        HandleClient(client);
    }
    return 0;
}

static std::wstring FindBrowserExecutable() {
    wchar_t buf[MAX_PATH];

    // 1. Program Files (x86) Edge
    if (GetEnvironmentVariableW(L"ProgramFiles(x86)", buf, MAX_PATH)) {
        std::wstring p = std::wstring(buf) + L"\\Microsoft\\Edge\\Application\\msedge.exe";
        if (GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) return p;
    }

    // 2. Program Files Edge
    if (GetEnvironmentVariableW(L"ProgramFiles", buf, MAX_PATH)) {
        std::wstring p = std::wstring(buf) + L"\\Microsoft\\Edge\\Application\\msedge.exe";
        if (GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) return p;
    }

    // 3. Local AppData Edge
    if (GetEnvironmentVariableW(L"LOCALAPPDATA", buf, MAX_PATH)) {
        std::wstring p = std::wstring(buf) + L"\\Microsoft\\Edge\\Application\\msedge.exe";
        if (GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) return p;
    }

    // 4. Chrome fallback
    if (GetEnvironmentVariableW(L"ProgramFiles", buf, MAX_PATH)) {
        std::wstring p = std::wstring(buf) + L"\\Google\\Chrome\\Application\\chrome.exe";
        if (GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) return p;
    }
    if (GetEnvironmentVariableW(L"ProgramFiles(x86)", buf, MAX_PATH)) {
        std::wstring p = std::wstring(buf) + L"\\Google\\Chrome\\Application\\chrome.exe";
        if (GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) return p;
    }

    return L"";
}

int WINAPI WinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, LPSTR lpCmdLine, int nCmdShow) {
    // Single instance check
    HANDLE hMutex = CreateMutexW(NULL, TRUE, MUTEX_NAME);
    if (GetLastError() == ERROR_ALREADY_EXISTS) {
        HWND existingWnd = FindWindowW(NULL, APP_WINDOW_TITLE);
        if (existingWnd) {
            ShowWindow(existingWnd, SW_RESTORE);
            SetForegroundWindow(existingWnd);
        }
        if (hMutex) CloseHandle(hMutex);
        return 0;
    }

    // Ensure assets extracted to LocalAppData
    std::wstring baseDir = GetLocalAppDataDir();
    if (!EnsureAssetsExtracted(baseDir)) {
        MessageBoxW(NULL, L"Could not prepare Epique Study Studio resources. Please try again.", L"Epique Study Studio", MB_ICONERROR | MB_OK);
        if (hMutex) CloseHandle(hMutex);
        return 1;
    }

    // Initialize Winsock
    WSADATA wsaData;
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) {
        MessageBoxW(NULL, L"Network initialization failed.", L"Epique Study Studio", MB_ICONERROR | MB_OK);
        if (hMutex) CloseHandle(hMutex);
        return 1;
    }

    g_listenSocket = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (g_listenSocket == INVALID_SOCKET) {
        WSACleanup();
        if (hMutex) CloseHandle(hMutex);
        return 1;
    }

    sockaddr_in saddr;
    ZeroMemory(&saddr, sizeof(saddr));
    saddr.sin_family = AF_INET;
    saddr.sin_addr.s_addr = inet_addr("127.0.0.1");
    saddr.sin_port = htons(0); // auto-assign free loopback port

    if (bind(g_listenSocket, (sockaddr*)&saddr, sizeof(saddr)) == SOCKET_ERROR) {
        closesocket(g_listenSocket);
        WSACleanup();
        if (hMutex) CloseHandle(hMutex);
        return 1;
    }

    sockaddr_in boundAddr;
    int boundLen = sizeof(boundAddr);
    if (getsockname(g_listenSocket, (sockaddr*)&boundAddr, &boundLen) == 0) {
        g_serverPort = ntohs(boundAddr.sin_port);
    } else {
        g_serverPort = 34567;
    }

    if (listen(g_listenSocket, 16) == SOCKET_ERROR) {
        closesocket(g_listenSocket);
        WSACleanup();
        if (hMutex) CloseHandle(hMutex);
        return 1;
    }

    // Start background HTTP daemon thread
    HANDLE hThread = CreateThread(NULL, 0, HttpServerThread, NULL, 0, NULL);

    std::wstring appUrl = L"http://127.0.0.1:" + std::to_wstring(g_serverPort) + L"/";
    std::wstring browserExe = FindBrowserExecutable();
    std::wstring userDataDir = baseDir + L"\\UserData";
    CreateDirectoryW(userDataDir.c_str(), NULL);

    if (!browserExe.empty()) {
        std::wstring cmd = L"\"" + browserExe + L"\" " +
                           L"--app=\"" + appUrl + L"\" " +
                           L"--user-data-dir=\"" + userDataDir + L"\" " +
                           L"--window-size=1360,860 " +
                           L"--app-id=com.epiquetechnologies.epiquestudystudio";

        STARTUPINFOW si;
        PROCESS_INFORMATION pi;
        ZeroMemory(&si, sizeof(si));
        si.cb = sizeof(si);
        ZeroMemory(&pi, sizeof(pi));

        std::vector<wchar_t> cmdBuf(cmd.begin(), cmd.end());
        cmdBuf.push_back(0);

        if (CreateProcessW(NULL, cmdBuf.data(), NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) {
            // Wait for user to close the desktop window
            WaitForSingleObject(pi.hProcess, INFINITE);
            CloseHandle(pi.hProcess);
            CloseHandle(pi.hThread);
        } else {
            ShellExecuteW(NULL, L"open", appUrl.c_str(), NULL, NULL, SW_SHOWNORMAL);
            // Keep server alive for 30 minutes if launched via shell
            Sleep(1800000);
        }
    } else {
        ShellExecuteW(NULL, L"open", appUrl.c_str(), NULL, NULL, SW_SHOWNORMAL);
        // Fallback keep-alive
        Sleep(1800000);
    }

    g_running = false;
    closesocket(g_listenSocket);
    if (hThread) {
        WaitForSingleObject(hThread, 1000);
        CloseHandle(hThread);
    }
    WSACleanup();
    if (hMutex) CloseHandle(hMutex);
    return 0;
}
