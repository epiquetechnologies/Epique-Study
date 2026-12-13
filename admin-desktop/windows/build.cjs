const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const adminWinDir = __dirname;
const adminDesktopDir = path.resolve(adminWinDir, '..');
const rootDir = path.resolve(adminDesktopDir, '..');
const distDir = path.join(adminDesktopDir, 'dist');
const distZip = path.join(adminWinDir, 'dist.zip');
const resObj = path.join(adminWinDir, 'app.res.o');
const secretsHeader = path.join(adminWinDir, 'build_secrets.h');
const rootExe = path.join(rootDir, 'admin.exe');
const sharedWebView2Dir = path.join(rootDir, 'windows', 'webview2');

// Precomputed SHA-256 digest of 'ep1qu3-admin-v1:' + admin password (never storing plaintext in repo)
const DEFAULT_ADMIN_PASS_HASH = '26fa53b0f0d04f7e0572e2e14589490268dfa263852e69f40e6e9440c3a79f8f';

function cleanupTempArtifacts() {
  for (const p of [distZip, resObj, secretsHeader]) {
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore cleanup error
    }
  }
}

try {
  if (process.env.SKIP_WEB_BUILD !== '1' || !fs.existsSync(path.join(distDir, 'index.html'))) {
    console.log('[admin:build] Building standalone admin web bundle in admin-desktop/dist/...');
    execSync('npx vite build --config admin-desktop/vite.config.ts', { cwd: rootDir, stdio: 'inherit' });
  }

  const overridePass = process.env.EPIQUE_ADMIN_PASSWORD || '';
  const passHash = overridePass
    ? crypto.createHash('sha256').update(`ep1qu3-admin-v1:${overridePass}`, 'utf8').digest('hex')
    : DEFAULT_ADMIN_PASS_HASH;

  const buildStamp = `1.0.0-${Date.now()}`;
  const headerText = [
    '#pragma once',
    `static const wchar_t* EPIQUE_ADMIN_BUILD_STAMP = L"${buildStamp}";`,
    `static const char* EPIQUE_ADMIN_PASS_HASH = "${passHash}";`,
    '',
  ].join('\n');

  fs.writeFileSync(secretsHeader, headerText, 'utf8');

  console.log('[admin:build] Packing admin-desktop/dist/ into admin-desktop/windows/dist.zip...');
  execSync(
    `python3 -c '
import zipfile, os
with zipfile.ZipFile("${distZip}", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for root, dirs, files in os.walk("${distDir}"):
        for f in files:
            p = os.path.join(root, f)
            rel = os.path.relpath(p, "${distDir}")
            z.write(p, rel)
'`,
    { cwd: rootDir, stdio: 'inherit' }
  );

  console.log('[admin:build] Compiling Windows resource (admin-desktop/windows/app.rc)...');
  execSync(`x86_64-w64-mingw32-windres "${path.join(adminWinDir, 'app.rc')}" -O coff -o "${resObj}"`, {
    cwd: rootDir,
    stdio: 'inherit',
  });

  console.log('[admin:build] Compiling standalone admin.exe...');
  execSync(
    `x86_64-w64-mingw32-g++ -std=c++17 -O2 -mwindows -static -I"${sharedWebView2Dir}" -I"${adminWinDir}" "${path.join(adminWinDir, 'main.cpp')}" "${resObj}" -lbcrypt -ldwmapi -lole32 -loleaut32 -luuid -lws2_32 -lshell32 -lshlwapi -lgdi32 -luser32 -o "${rootExe}"`,
    { cwd: rootDir, stdio: 'inherit' }
  );

  console.log('[admin:build] Stripping binary symbols...');
  execSync(`x86_64-w64-mingw32-strip -s "${rootExe}"`, { cwd: rootDir, stdio: 'inherit' });

  const stat = fs.statSync(rootExe);
  console.log(`[admin:build] SUCCESS! admin.exe built: ${(stat.size / (1024 * 1024)).toFixed(2)} MB`);
} finally {
  cleanupTempArtifacts();
}
