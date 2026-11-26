// PowerShell bridge: runs bundled .ps1 modules via -EncodedCommand so nothing
// is written to the host laptop's disk and no ExecutionPolicy change is needed.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SCRIPT_DIR = path.join(__dirname, 'scripts');

const HEADER = `
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
function Fmt-Date($d) { if ($d) { try { return ([datetime]$d).ToString('o') } catch { return $null } } return $null }
function Emit-Json($o) { [Console]::Out.Write((ConvertTo-Json -InputObject $o -Depth 7 -Compress)) }
function Emit-Line($o) { [Console]::Out.WriteLine((ConvertTo-Json -InputObject $o -Depth 5 -Compress)); [Console]::Out.Flush() }
`;

const scriptCache = new Map();
function loadScript(name) {
  if (!scriptCache.has(name)) {
    const body = fs.readFileSync(path.join(SCRIPT_DIR, `${name}.ps1`), 'utf8');
    scriptCache.set(name, HEADER + '\n' + body);
  }
  return scriptCache.get(name);
}

function psArgs(name) {
  const encoded = Buffer.from(loadScript(name), 'utf16le').toString('base64');
  return ['-NoProfile', '-NoLogo', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded];
}

const PS_EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

/** Run a one-shot module, resolve with parsed JSON. */
function runModule(name, timeoutMs = 90000) {
  return new Promise((resolve) => {
    const started = Date.now();
    let out = '';
    let err = '';
    let done = false;
    const child = spawn(PS_EXE, psArgs(name), { windowsHide: true });
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ ...result, ms: Date.now() - started });
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch (_) {}
      finish({ ok: false, error: `Timeout setelah ${Math.round(timeoutMs / 1000)} detik` });
    }, timeoutMs);
    child.stdout.on('data', (d) => (out += d.toString('utf8')));
    child.stderr.on('data', (d) => (err += d.toString('utf8')));
    child.on('error', (e) => finish({ ok: false, error: e.message }));
    child.on('close', () => {
      const text = out.trim().replace(/^\uFEFF/, '');
      if (!text) return finish({ ok: false, error: err.trim() || 'Tidak ada output' });
      try {
        finish({ ok: true, data: JSON.parse(text) });
      } catch (e) {
        finish({ ok: false, error: 'JSON tidak valid: ' + e.message, raw: text.slice(0, 500) });
      }
    });
  });
}

/** Run a looping module that emits one JSON object per line. Returns stop(). */
function runLoop(name, onData, onExit) {
  const child = spawn(PS_EXE, psArgs(name), { windowsHide: true });
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim().replace(/^\uFEFF/, '');
      buf = buf.slice(idx + 1);
      if (!line) continue;
      try { onData(JSON.parse(line)); } catch (_) { /* ignore partial lines */ }
    }
  });
  child.on('close', () => onExit && onExit());
  child.on('error', () => onExit && onExit());
  return () => { try { child.kill(); } catch (_) {} };
}

module.exports = { runModule, runLoop };
