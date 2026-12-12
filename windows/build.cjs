const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const windowsDir = __dirname;
const distDir = path.join(rootDir, 'dist');
const distZip = path.join(windowsDir, 'dist.zip');
const resObj = path.join(windowsDir, 'app.res.o');
const secretsHeader = path.join(windowsDir, 'build_secrets.h');
const rootExe = path.join(rootDir, 'main.exe');

function readEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

function xorEncodeCArray(secret, mask, symbolName) {
  const buf = Buffer.from(secret || '', 'utf8');
  if (buf.length === 0) {
    return `static const unsigned char ${symbolName}[] = { 0 };\nstatic const size_t ${symbolName}_LEN = 0;\n`;
  }
  const bytes = [];
  for (let i = 0; i < buf.length; i++) {
    bytes.push(`0x${(buf[i] ^ ((mask + i * 17) & 0xff)).toString(16).padStart(2, '0')}`);
  }
  return `static const unsigned char ${symbolName}[] = { ${bytes.join(', ')} };\nstatic const size_t ${symbolName}_LEN = ${buf.length};\n`;
}

function cleanupTempArtifacts() {
  for (const p of [distZip, resObj, secretsHeader]) {
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore
    }
  }
}

try {
  if (process.env.SKIP_WEB_BUILD !== '1') {
    console.log('[windows:build] Building fresh web production bundle in dist/...');
    execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
  } else if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
  }

  const fileEnv = readEnvFile(path.join(rootDir, '.env'));
  const primaryKey = (process.env.GEMINI_API_KEY || fileEnv.GEMINI_API_KEY || '').trim();
  const fallbackKey = (process.env.GEMINI_FALLBACK_API_KEY || fileEnv.GEMINI_FALLBACK_API_KEY || '').trim();
  const mask = 0x5d;
  const buildStamp = `1.0.2-${Date.now()}`;

  const headerText = [
    '#pragma once',
    '#include <stddef.h>',
    `static const wchar_t* EPIQUE_BUILD_STAMP = L"${buildStamp}";`,
    `static const unsigned char EPIQUE_SECRET_MASK = 0x${mask.toString(16)};`,
    xorEncodeCArray(primaryKey, mask, 'EPIQUE_PRIMARY_KEY_ENC'),
    xorEncodeCArray(fallbackKey, mask, 'EPIQUE_FALLBACK_KEY_ENC'),
  ]
    .join('\n')
    .replace('EPIQUE_PRIMARY_KEY_ENC_LEN', 'EPIQUE_PRIMARY_KEY_LEN')
    .replace('EPIQUE_FALLBACK_KEY_ENC_LEN', 'EPIQUE_FALLBACK_KEY_LEN');

  fs.writeFileSync(secretsHeader, headerText, 'utf8');

  console.log('[windows:build] Packing dist/ into windows/dist.zip...');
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

  console.log('[windows:build] Compiling Windows resource (app.rc)...');
  execSync(`x86_64-w64-mingw32-windres "${path.join(windowsDir, 'app.rc')}" -O coff -o "${resObj}"`, {
    cwd: rootDir,
    stdio: 'inherit',
  });

  console.log('[windows:build] Compiling native WebView2 Windows x86_64 executable...');
  execSync(
    `x86_64-w64-mingw32-g++ -std=c++17 -O2 -mwindows -static -I"${path.join(windowsDir, 'webview2')}" "${path.join(windowsDir, 'main.cpp')}" "${resObj}" -lwinhttp -ldwmapi -lole32 -loleaut32 -luuid -lws2_32 -lshell32 -lshlwapi -lgdi32 -luser32 -o "${rootExe}"`,
    { cwd: rootDir, stdio: 'inherit' }
  );

  console.log('[windows:build] Stripping binary symbols...');
  execSync(`x86_64-w64-mingw32-strip -s "${rootExe}"`, { cwd: rootDir, stdio: 'inherit' });

  const stat = fs.statSync(rootExe);
  console.log(`[windows:build] SUCCESS! main.exe built: ${(stat.size / (1024 * 1024)).toFixed(2)} MB`);
} finally {
  cleanupTempArtifacts();
}
