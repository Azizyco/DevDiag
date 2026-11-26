import { state, update, subscribe } from './store.js';
import { $, $$, esc, icon, tag } from './ui.js';
import { analyze } from './analyze.js';

const SCAN_MODULES = [
  ['system', 'Identitas perangkat & BIOS'],
  ['cpu', 'Prosesor & sensor suhu'],
  ['memory', 'Memori (RAM) & slot'],
  ['storage', 'Penyimpanan & SMART'],
  ['battery', 'Baterai & kapasitas'],
  ['gpu', 'Grafis & panel layar'],
  ['network', 'Jaringan, WiFi & Bluetooth'],
  ['devices', 'Perangkat & driver'],
  ['os', 'Windows, lisensi & kepemilikan'],
];

const VIEWS = [
  { group: 'Ringkasan', id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { group: 'Data Sistem', id: 'specs', label: 'Spesifikasi', icon: 'chip', dot: (a) => cat(a, 'system') },
  { group: 'Data Sistem', id: 'battery', label: 'Baterai', icon: 'battery', dot: (a) => cat(a, 'battery') },
  { group: 'Data Sistem', id: 'storage', label: 'Penyimpanan', icon: 'disk', dot: (a) => cat(a, 'storage') },
  { group: 'Tes Interaktif', id: 'display', label: 'Layar', icon: 'display', dot: () => tst('display') },
  { group: 'Tes Interaktif', id: 'keyboard', label: 'Keyboard', icon: 'keyboard', dot: () => tst('keyboard') },
  { group: 'Tes Interaktif', id: 'pointer', label: 'Touchpad', icon: 'pointer', dot: () => tst('pointer') },
  { group: 'Tes Interaktif', id: 'media', label: 'Audio & Kamera', icon: 'audio', dot: (a) => cat(a, 'media') },
  { group: 'Tes Interaktif', id: 'ports', label: 'Port & Koneksi', icon: 'ports', dot: () => tst('ports') },
  { group: 'Performa', id: 'stress', label: 'Stress Test', icon: 'flame', dot: () => tst('stress') },
  { group: 'Finalisasi', id: 'physical', label: 'Kondisi Fisik', icon: 'hand', dot: (a) => cat(a, 'physical') },
  { group: 'Finalisasi', id: 'report', label: 'Laporan', icon: 'report' },
];
const cat = (a, id) => a.categories.find((c) => c.id === id)?.status;
const tst = (k) => ({ pass: 'ok', warn: 'warn', fail: 'bad' }[state.tests[k]?.status] || null);

let current = null;
let currentId = null;

export async function go(id) {
  const v = VIEWS.find((x) => x.id === id) || VIEWS[0];
  if (current?.destroy) { try { current.destroy(); } catch (e) { console.error(e); } }
  current = null;
  currentId = v.id;
  const root = $('#view');
  root.innerHTML = '';
  root.scrollTop = 0;
  root.classList.remove('view-enter');
  void root.offsetWidth;
  root.classList.add('view-enter');
  $('#crumb').innerHTML = `${esc(v.group)} <span>/</span> ${esc(v.label)}`;
  renderNav();
  try {
    const mod = await import(`./views/${v.id}.js`);
    if (currentId !== v.id) return;
    current = (await mod.default(root, { go, rescan })) || {};
  } catch (e) {
    console.error(e);
    root.innerHTML = `<div class="panel">${icon('alert')} Gagal memuat modul: ${esc(e.message)}</div>`;
  }
}
window.__go = go;

function renderNav() {
  const a = analyze(state);
  let html = '';
  let lastGroup = null;
  for (const v of VIEWS) {
    if (v.group !== lastGroup) {
      if (lastGroup) html += '</div>';
      html += `<div class="nav-group"><div class="nav-label">${esc(v.group)}</div>`;
      lastGroup = v.group;
    }
    const d = v.dot ? v.dot(a) : undefined;
    html += `<button class="nav-item ${v.id === currentId ? 'active' : ''}" data-view="${v.id}">${icon(v.icon)}<span>${esc(v.label)}</span>${v.dot ? `<i class="dot ${d || ''}"></i>` : ''}</button>`;
  }
  html += '</div>';
  const sys = state.scan.system?.data;
  html += `<div class="sidebar-foot">
    <div>HOST <b>${esc(sys?.computerName || '—')}</b></div>
    <div>SESI <b>${esc(new Date(state.startedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }))}</b> · TES <b>${a.overall.tested}/${a.overall.total}</b></div>
  </div>`;
  $('#nav').innerHTML = html;
}

// ---------------------------------------------------------------------------
// Scanning
// ---------------------------------------------------------------------------
async function runScan(onEach) {
  const queue = [...SCAN_MODULES];
  update((s) => SCAN_MODULES.forEach(([n]) => (s.scan[n] = { status: 'pending' })));
  const worker = async () => {
    while (queue.length) {
      const [name] = queue.shift();
      const r = await window.api.scan(name);
      update((s) => { s.scan[name] = r.ok ? { status: 'ok', data: r.data, ms: r.ms } : { status: 'error', error: r.error, ms: r.ms }; });
      onEach && onEach(name, r);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

export async function rescan() {
  await runScan();
  updateAdminChip();
}

function updateAdminChip() {
  const sys = state.scan.system?.data;
  $('#adminChip').innerHTML = !sys ? '' : sys.isAdmin ? tag('ok', 'Admin') : tag('warn', 'Non-admin');
}

async function boot() {
  const el = $('#boot');
  el.innerHTML = `<div class="boot-inner">
    <div class="boot-logo">
      <svg viewBox="0 0 32 32" fill="none"><path d="M16 2 28 9v14l-12 7-12-7V9z" stroke="#00e5ff" stroke-width="1.6"/><path d="M16 8.5 22.5 12v8L16 23.5 9.5 20v-8z" fill="#00e5ff" fill-opacity=".18" stroke="#00e5ff" stroke-width="1"/><circle cx="16" cy="16" r="2.4" fill="#ff2bd6"/></svg>
      <div class="boot-title glitch">CEK<b>//</b>LAPTOP</div>
    </div>
    <div class="boot-sub">DIAGNOSTIC CORE · INITIALIZING<span class="blink">_</span></div>
    <div class="boot-lines" id="bootLines"></div>
    <div class="boot-bar"><div class="meter seg-ticks" style="height:10px"><i id="bootBar" style="width:0%"></i></div></div>
    <div class="boot-foot"><span id="bootStatus">MEMINDAI PERANGKAT…</span><span id="bootPct">0%</span></div>
  </div>`;
  const lines = $('#bootLines');
  const started = Date.now();
  let done = 0;
  const lineFor = {};
  SCAN_MODULES.forEach(([n, label]) => {
    const d = document.createElement('div');
    d.className = 'boot-line';
    d.innerHTML = `<span class="lead">&gt; ${esc(label.toUpperCase())}</span><span class="st c-cyan"><span class="loader"></span></span><span class="ms"></span>`;
    d.style.animationDelay = `${Object.keys(lineFor).length * 60}ms`;
    lines.appendChild(d);
    lineFor[n] = d;
  });

  state.info = await window.api.info();
  $('#ver').textContent = `v${state.info.version}`;

  await runScan((name, r) => {
    done++;
    const d = lineFor[name];
    d.querySelector('.st').innerHTML = r.ok ? '<span class="c-ok">[ OK ]</span>' : '<span class="c-bad">[ERR]</span>';
    d.querySelector('.ms').textContent = `${(r.ms / 1000).toFixed(1)}s`;
    const pct = Math.round((done / SCAN_MODULES.length) * 100);
    $('#bootBar').style.width = `${pct}%`;
    $('#bootPct').textContent = `${pct}%`;
  });
  updateAdminChip();
  $('#bootStatus').innerHTML = '<span class="c-ok">PEMINDAIAN SELESAI</span>';
  await new Promise((r) => setTimeout(r, Math.max(400, 1800 - (Date.now() - started))));
  el.classList.add('hide');
  setTimeout(() => (el.innerHTML = ''), 700);
}

// ---------------------------------------------------------------------------
function initChrome() {
  $$('.win-btns button').forEach((b) => b.addEventListener('click', () => window.api.win(b.dataset.win)));
  $('#nav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (b) go(b.dataset.view);
  });
  const tick = () => ($('#clock').textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  tick();
  setInterval(tick, 1000);
  subscribe(renderNav);
  // Prevent accidental file drops navigating the window.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());
}

initChrome();
go('dashboard');
boot();
