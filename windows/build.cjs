const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const windowsDir = __dirname;
const distDir = path.join(rootDir, 'dist');
const distZip = path.join(windowsDir, 'dist.zip');
const resObj = path.join(windowsDir, 'app.res.o');
const exeOut = path.join(windowsDir, 'Epique-Study-Studio.exe');
const rootExe = path.join(rootDir, 'main.exe');

console.log('[windows:build] Verifying web production build in dist/...');
if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
}

console.log('[windows:build] Packing dist/ into windows/dist.zip...');
execSync(`python3 -c '
import zipfile, os
with zipfile.ZipFile("${distZip}", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for root, dirs, files in os.walk("${distDir}"):
        for f in files:
            p = os.path.join(root, f)
            rel = os.path.relpath(p, "${distDir}")
            z.write(p, rel)
'`, { cwd: rootDir, stdio: 'inherit' });

console.log('[windows:build] Compiling Windows resource (app.rc)...');
execSync(`x86_64-w64-mingw32-windres "${path.join(windowsDir, 'app.rc')}" -O coff -o "${resObj}"`, {
  cwd: rootDir,
  stdio: 'inherit',
});

console.log('[windows:build] Compiling native Windows x86_64 executable...');
execSync(
  `x86_64-w64-mingw32-g++ -O2 -mwindows -static "${path.join(windowsDir, 'main.cpp')}" "${resObj}" -lws2_32 -lshell32 -lshlwapi -o "${exeOut}"`,
  { cwd: rootDir, stdio: 'inherit' }
);

console.log('[windows:build] Stripping binary symbols...');
execSync(`x86_64-w64-mingw32-strip -s "${exeOut}"`, { cwd: rootDir, stdio: 'inherit' });

console.log('[windows:build] Copying to root main.exe...');
fs.copyFileSync(exeOut, rootExe);

const stat = fs.statSync(rootExe);
console.log(`[windows:build] SUCCESS! main.exe built: ${(stat.size / (1024 * 1024)).toFixed(2)} MB`);
