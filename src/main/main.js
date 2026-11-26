const { app, BrowserWindow, ipcMain, session, shell, screen, powerMonitor, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { runModule, runLoop } = require('./ps');
const stress = require('./stress');
const diskbench = require('./diskbench');

// ---------------------------------------------------------------------------
// Portable mode: keep Chromium's profile in a throwaway temp folder (removed on
// exit) so the app leaves no trace in %APPDATA% of the laptop being inspected.
// ---------------------------------------------------------------------------
const SESSION_DIR = path.join(os.tmpdir(), `CekLaptop-${process.pid}`);
app.setPath('userData', SESSION_DIR);
app.setPath('sessionData', SESSION_DIR);

// Folder next to the .exe (i.e. on the flashdisk) where reports are saved.
function portableDir() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR;
  if (app.isPackaged) return path.dirname(process.execPath);
  return path.resolve(__dirname, '..', '..');
}

function reportsDir() {
  const preferred = path.join(portableDir(), 'Laporan-CekLaptop');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch (_) {
    const fallback = path.join(app.getPath('documents'), 'Laporan-CekLaptop');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

const MODULES = new Set(['system', 'os', 'cpu', 'memory', 'storage', 'battery', 'gpu', 'network', 'devices']);

let win = null;
let stopMonitor = null;
let stopDevwatch = null;

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1100,
    minHeight: 700,
    frame: false,
    show: false,
    backgroundColor: '#04060c',
    title: 'CekLaptop',
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('maximize', () => send('win:state', { maximized: true }));
  win.on('unmaximize', () => send('win:state', { maximized: false }));
  win.on('enter-full-screen', () => send('win:state', { fullscreen: true }));
  win.on('leave-full-screen', () => send('win:state', { fullscreen: false }));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (process.env.CEKLAPTOP_SHOT) devScreenshots(process.env.CEKLAPTOP_SHOT);
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// Development aid: CEKLAPTOP_SHOT=<dir> visits every view, saves a PNG of each
// and logs renderer console errors, then quits. Not used in normal runs.
function devScreenshots(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const log = [];
  win.webContents.on('console-message', (_e, level, message, line, source) => {
    if (level >= 2) log.push(`[${level}] ${message} (${path.basename(source || '')}:${line})`);
  });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  win.webContents.once('did-finish-load', async () => {
    await wait(16000);
    const views = ['dashboard', 'specs', 'battery', 'storage', 'display', 'keyboard', 'pointer', 'media', 'ports', 'stress', 'physical', 'report'];
    for (const v of views) {
      await win.webContents.executeJavaScript(`window.__go(${JSON.stringify(v)})`);
      await wait(v === 'ports' ? 3500 : 1500);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(dir, `${v}.png`), img.toPNG());
    }
    // functional self-test: CPU stress ticks + PDF report generation
    const ticks = [];
    stress.start({ seconds: 6 }, (t) => ticks.push(t.score), () => {});
    await wait(7500);
    log.push(`[selftest] stress ticks: ${JSON.stringify(ticks)}`);
    const rep = await win.webContents.executeJavaScript(`(async () => {
      const m = await import('./js/report-html.js');
      const s = await import('./js/store.js');
      return window.api.saveReport({ html: m.buildReport(s.state), json: m.buildJson(s.state), baseName: 'SELFTEST' });
    })()`).catch((e) => ({ error: e.message }));
    log.push(`[selftest] report: ${JSON.stringify(rep)}`);
    fs.writeFileSync(path.join(dir, 'console.log'), log.join('\n') || '(no errors)');
    app.quit();
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);

  // Camera / microphone are only granted to our own local page.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
    const local = (details.requestingUrl || '').startsWith('file://');
    cb(local && ['media', 'fullscreen', 'pointerLock'].includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => {
    return (origin || '').startsWith('file://') && ['media', 'fullscreen'].includes(permission);
  });

  createWindow();

  screen.on('display-added', (_e, d) => send('screen:changed', { type: 'added', display: d }));
  screen.on('display-removed', (_e, d) => send('screen:changed', { type: 'removed', display: d }));
  powerMonitor.on('on-ac', () => send('power:changed', { ac: true }));
  powerMonitor.on('on-battery', () => send('power:changed', { ac: false }));
});

app.on('window-all-closed', () => app.quit());

app.on('will-quit', () => {
  stress.stop();
  if (stopMonitor) stopMonitor();
  if (stopDevwatch) stopDevwatch();
  // Remove the temp profile after we've exited (files are locked while running).
  try {
    const cmd = `ping -n 3 127.0.0.1 >nul & rmdir /s /q "${SESSION_DIR}"`;
    spawn('cmd.exe', ['/d', '/c', cmd], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch (_) {}
});

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  portableDir: portableDir(),
  reportsDir: reportsDir(),
  packaged: app.isPackaged,
  cpus: os.cpus().length,
  platform: `${os.type()} ${os.release()}`,
}));

ipcMain.handle('scan:module', (_e, name) => {
  if (!MODULES.has(name)) return { ok: false, error: 'Modul tidak dikenal' };
  return runModule(name, name === 'os' ? 120000 : 90000);
});

ipcMain.handle('monitor:start', () => {
  if (stopMonitor) return true;
  stopMonitor = runLoop('monitor', (d) => send('monitor:data', d), () => { stopMonitor = null; });
  return true;
});
ipcMain.handle('monitor:stop', () => {
  if (stopMonitor) stopMonitor();
  stopMonitor = null;
  return true;
});

ipcMain.handle('devwatch:start', () => {
  if (stopDevwatch) return true;
  stopDevwatch = runLoop('devwatch', (d) => send('devwatch:data', d), () => { stopDevwatch = null; });
  return true;
});
ipcMain.handle('devwatch:stop', () => {
  if (stopDevwatch) stopDevwatch();
  stopDevwatch = null;
  return true;
});

ipcMain.handle('stress:start', (_e, opts) =>
  stress.start(
    { seconds: Math.min(Math.max(Number(opts?.seconds) || 60, 10), 900), threads: opts?.threads },
    (t) => send('stress:tick', t),
    (d) => send('stress:done', d),
  ),
);
ipcMain.handle('stress:stop', (_e, reason) => { stress.stop(reason); return true; });

ipcMain.handle('disk:bench', (_e, letter) => diskbench.bench(letter, (p) => send('disk:progress', p)));

ipcMain.handle('screen:displays', () =>
  screen.getAllDisplays().map((d) => ({
    id: d.id, label: d.label, internal: d.internal, size: d.size, bounds: d.bounds,
    scaleFactor: d.scaleFactor, hz: d.displayFrequency, colorDepth: d.colorDepth,
  })),
);

ipcMain.handle('power:state', () => ({ onBattery: powerMonitor.isOnBatteryPower() }));

ipcMain.handle('win:action', (_e, action, arg) => {
  if (!win) return null;
  switch (action) {
    case 'minimize': win.minimize(); break;
    case 'maximize': win.isMaximized() ? win.unmaximize() : win.maximize(); break;
    case 'close': win.close(); break;
    case 'fullscreen': win.setFullScreen(Boolean(arg)); break;
  }
  return { maximized: win.isMaximized(), fullscreen: win.isFullScreen() };
});

ipcMain.handle('report:save', async (_e, { html, json, baseName }) => {
  const dir = reportsDir();
  const safe = String(baseName || 'Laporan').replace(/[^\w.-]+/g, '_').slice(0, 120);
  const jsonPath = path.join(dir, `${safe}.json`);
  const pdfPath = path.join(dir, `${safe}.pdf`);
  fs.writeFileSync(jsonPath, JSON.stringify(json, null, 2), 'utf8');

  const htmlTmp = path.join(SESSION_DIR, `report-${Date.now()}.html`);
  fs.writeFileSync(htmlTmp, html, 'utf8');
  const pdfWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await pdfWin.loadFile(htmlTmp);
    const pdf = await pdfWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    });
    fs.writeFileSync(pdfPath, pdf);
  } finally {
    pdfWin.destroy();
    fs.rmSync(htmlTmp, { force: true });
  }
  return { pdfPath, jsonPath, dir };
});

ipcMain.handle('shell:open', (_e, p) => shell.openPath(p));
ipcMain.handle('shell:show', (_e, p) => { shell.showItemInFolder(p); return true; });
