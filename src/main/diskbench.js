// Disk speed test using Windows' built-in WinSAT (bypasses the OS file cache,
// unlike a naive write/read of a temp file). Requires administrator rights.
const { spawn } = require('child_process');
const path = require('path');

const WINSAT = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'winsat.exe');

function runWinsat(args) {
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(WINSAT, args, { windowsHide: true });
    child.stdout.on('data', (d) => (out += d.toString()));
    child.stderr.on('data', (d) => (out += d.toString()));
    child.on('error', (e) => resolve({ ok: false, error: e.message }));
    child.on('close', (code) => {
      const m = out.match(/([\d.,]+)\s*MB\/s/i);
      if (m) return resolve({ ok: true, mbps: parseFloat(m[1].replace(',', '.')) });
      const needAdmin = /administrator|elevat|0x80070005|access/i.test(out);
      resolve({ ok: false, error: needAdmin ? 'Perlu hak administrator' : `WinSAT gagal (kode ${code})`, raw: out.slice(-400) });
    });
  });
}

async function bench(letter, onProgress) {
  const drive = String(letter || 'C').replace(/[^a-z]/gi, '').slice(0, 1) || 'C';
  const steps = [
    { key: 'seqRead', label: 'Sequential Read', args: ['disk', '-seq', '-read', '-drive', drive] },
    { key: 'seqWrite', label: 'Sequential Write', args: ['disk', '-seq', '-write', '-drive', drive] },
    { key: 'rand4kRead', label: 'Random 4K Read', args: ['disk', '-ran', '-read', '-ransize', '4096', '-drive', drive] },
  ];
  const result = { drive };
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    onProgress && onProgress({ step: i, total: steps.length, label: s.label });
    const r = await runWinsat(s.args);
    if (!r.ok) return { ...result, ok: false, error: r.error, failedAt: s.label };
    result[s.key] = r.mbps;
  }
  return { ...result, ok: true };
}

module.exports = { bench };
