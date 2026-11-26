// Renders the app icon (SVG) to build/icon.png (512px) using Electron itself.
// Usage: npm run icon
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 32 32">
  <defs><radialGradient id="g" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#0b2233"/><stop offset="1" stop-color="#04060c"/></radialGradient></defs>
  <rect width="32" height="32" rx="6" fill="url(#g)"/>
  <path d="M16 3.2 27 9.6v12.8L16 28.8 5 22.4V9.6z" fill="none" stroke="#00e5ff" stroke-width="1.6"/>
  <path d="M16 9 21.6 12.2v7.6L16 23 10.4 19.8v-7.6z" fill="#00e5ff" fill-opacity=".22" stroke="#00e5ff" stroke-width="1"/>
  <circle cx="16" cy="16" r="2.6" fill="#ff2bd6"/>
</svg>`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 512, height: 512, show: false, transparent: true, frame: false, useContentSize: true });
  await win.loadURL('data:text/html,' + encodeURIComponent(`<body style="margin:0;background:transparent">${SVG}</body>`));
  await new Promise((r) => setTimeout(r, 300));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  const out = path.join(__dirname, '..', 'build', 'icon.png');
  fs.writeFileSync(out, img.resize({ width: 512, height: 512 }).toPNG());
  console.log('wrote', out);
  app.quit();
});
