import { state, setTest } from '../store.js';
import { esc, panel, viewHeader, mountResult, icon, toast } from '../ui.js';

const CHECKS = [
  ['move', 'Gerak kursor', 'Geser satu jari di seluruh area touchpad'],
  ['left', 'Klik kiri', 'Klik fisik / tap satu jari'],
  ['right', 'Klik kanan', 'Klik kanan / tap dua jari'],
  ['double', 'Klik ganda', 'Double-click di area tes'],
  ['drag', 'Drag', 'Tahan klik sambil menggeser'],
  ['scrollV', 'Scroll vertikal', 'Dua jari naik / turun'],
  ['scrollH', 'Scroll horizontal', 'Dua jari kiri / kanan'],
  ['pinch', 'Pinch zoom', 'Cubit dua jari (zoom)'],
  ['middle', 'Klik tengah', 'Opsional — tap tiga jari / tombol tengah', true],
];
const REQUIRED = CHECKS.filter((c) => !c[3]).map((c) => c[0]);

export default function pointer(root) {
  const saved = state.tests.pointer?.data || {};
  const got = new Set(saved.got || []);
  let notified = REQUIRED.every((k) => got.has(k));

  root.innerHTML = `
    ${viewHeader(6, 'Tes interaktif', 'Touchpad & Klik', 'Gunakan touchpad laptop (bukan mouse eksternal) di area tes. Setiap gestur yang terdeteksi akan menyala hijau. Gambar garis ke seluruh area untuk mencari titik mati.',
      `<button class="btn" data-act="clear">${icon('refresh')} Bersihkan</button>`)}
    <div class="grid" style="grid-template-columns: 1fr 320px; align-items:start">
      <section class="panel glow">
        <div class="ph"><h3>Area tes</h3><span class="sub mono" id="pos">x — · y —</span></div>
        <div class="pad-area" id="pad"><canvas></canvas><div class="pad-hint" id="padHint">GAMBAR · KLIK · SCROLL · ZOOM DI SINI</div></div>
        <div id="rPtr"></div>
      </section>
      ${panel('Gestur terdeteksi', `<div class="chk-grid" style="grid-template-columns:1fr" id="checks"></div>`, { sub: `<span id="ptrCount"></span>` })}
    </div>`;

  const pad = root.querySelector('#pad');
  const canvas = pad.querySelector('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const checksEl = root.querySelector('#checks');
  const posEl = root.querySelector('#pos');
  const hint = root.querySelector('#padHint');
  const resultOff = mountResult(root.querySelector('#rPtr'), 'pointer', 'Hasil tes touchpad');

  const paintChecks = () => {
    checksEl.innerHTML = CHECKS.map(([k, n, d, opt]) => `<div class="chk ${got.has(k) ? 'on' : ''}"><i></i><div><div>${esc(n)}${opt ? ' <span class="muted small">(opsional)</span>' : ''}</div><div class="small muted">${esc(d)}</div></div></div>`).join('');
    const n = REQUIRED.filter((k) => got.has(k)).length;
    root.querySelector('#ptrCount').textContent = `${n}/${REQUIRED.length}`;
  };
  const mark = (k) => {
    if (got.has(k)) return;
    got.add(k);
    paintChecks();
    setTest('pointer', { data: { got: [...got] } }, true);
    if (!notified && REQUIRED.every((x) => got.has(x))) {
      notified = true;
      if (!state.tests.pointer?.status) setTest('pointer', { status: 'pass' });
      toast('Semua gestur touchpad terdeteksi', 'ok');
    }
  };

  const size = () => {
    const dpr = window.devicePixelRatio || 1;
    const img = canvas.width ? ctx.getImageData(0, 0, canvas.width, canvas.height) : null;
    canvas.width = pad.clientWidth * dpr;
    canvas.height = pad.clientHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (img) ctx.putImageData(img, 0, 0);
  };
  size();

  let last = null;
  let dragging = false;
  let travel = 0;
  const pt = (e) => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  const onMove = (e) => {
    const [x, y] = pt(e);
    posEl.textContent = `x ${Math.round(x)} · y ${Math.round(y)}`;
    if (last) {
      ctx.strokeStyle = e.buttons ? '#ff2bd6' : '#00e5ff';
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 8;
      ctx.lineWidth = e.buttons ? 3 : 2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(x, y); ctx.stroke();
      travel += Math.hypot(x - last[0], y - last[1]);
      if (travel > 600) mark('move');
      if (e.buttons & 1) { dragging = true; if (travel > 50) mark('drag'); }
    }
    last = [x, y];
    hint.style.opacity = '0';
  };
  pad.addEventListener('pointermove', onMove);
  pad.addEventListener('pointerleave', () => (last = null));
  pad.addEventListener('pointerdown', (e) => {
    if (e.button === 0) mark('left');
    if (e.button === 1) { e.preventDefault(); mark('middle'); }
    if (e.button === 2) mark('right');
    const [x, y] = pt(e);
    ctx.fillStyle = e.button === 2 ? '#ffb020' : '#2bff9a';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    travel = 0;
  });
  pad.addEventListener('pointerup', () => { dragging = false; });
  pad.addEventListener('dblclick', () => mark('double'));
  pad.addEventListener('auxclick', (e) => { if (e.button === 1) mark('middle'); });
  pad.addEventListener('contextmenu', (e) => { e.preventDefault(); mark('right'); });
  pad.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey) mark('pinch');
    else {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && Math.abs(e.deltaY) > 0) mark('scrollV');
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 0) mark('scrollH');
    }
  }, { passive: false });

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="clear"]')) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      got.clear(); notified = false; travel = 0;
      setTest('pointer', { status: null, data: null });
      hint.style.opacity = '1';
      paintChecks();
    }
  });
  const ro = new ResizeObserver(size);
  ro.observe(pad);

  paintChecks();
  return { destroy() { ro.disconnect(); resultOff(); } };
}
