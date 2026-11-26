import { state, subscribe, setTest } from '../store.js';
import { esc, icon, kv, val, tag, panel, viewHeader, mountResult, notice, toast } from '../ui.js';
import { PANEL_MAKERS } from '../analyze.js';

// ---------------------------------------------------------------------------
// Fullscreen overlay engine
// ---------------------------------------------------------------------------
function solid(color) {
  const f = (ctx, w, h) => { ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); };
  f.color = color;
  return f;
}

const SLIDES = [
  { name: 'Hitam', tip: 'Cari titik terang (stuck pixel) & cahaya bocor di tepi layar', paint: solid('#000') },
  { name: 'Putih', tip: 'Cari titik hitam (dead pixel), noda, atau bayangan', paint: solid('#fff') },
  { name: 'Merah', tip: 'Cari titik yang tidak merah', paint: solid('#f00') },
  { name: 'Hijau', tip: 'Cari titik yang tidak hijau', paint: solid('#0f0') },
  { name: 'Biru', tip: 'Cari titik yang tidak biru', paint: solid('#00f') },
  { name: 'Abu-abu 50%', tip: 'Cek keseragaman warna (tidak ada area lebih gelap/terang)', paint: solid('#808080') },
  { name: 'Abu-abu gelap', tip: 'Redupkan ruangan — cek backlight bleed & clouding', paint: solid('#0d0d0d') },
  {
    name: 'Gradien', tip: 'Gradasi harus halus tanpa pita/garis (banding)',
    paint: (ctx, w, h) => {
      const rows = [['#000', '#fff'], ['#000', '#f00'], ['#000', '#0f0'], ['#000', '#00f']];
      rows.forEach(([a, b], i) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, a); g.addColorStop(1, b);
        ctx.fillStyle = g; ctx.fillRect(0, (h / 4) * i, w, h / 4 + 1);
      });
    },
  },
  {
    name: 'Kotak catur 1px', tip: 'Harus terlihat abu rata tanpa kedip/moire',
    paint: (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const d = img.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = (x + y) & 1 ? 255 : 0;
        const i = (y * w + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    },
  },
  {
    name: 'Gerak (ghosting)', tip: 'Kotak harus bergerak mulus tanpa jejak/bayangan panjang', animated: true,
    paint: (ctx, w, h, t) => {
      ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
      const speed = w / 2.2;
      const x = ((t / 1000) * speed) % (w + 200) - 200;
      ctx.fillStyle = '#fff'; ctx.fillRect(x, h * 0.3, 160, h * 0.15);
      ctx.fillStyle = '#00e5ff'; ctx.fillRect(w - x - 160, h * 0.55, 160, h * 0.15);
    },
  },
];

function openOverlay(build) {
  const ov = document.getElementById('overlay');
  ov.innerHTML = '';
  ov.classList.add('show');
  window.api.win('fullscreen', true);
  let closed = false;
  const handlers = [];
  const on = (el, ev, fn, opts) => { el.addEventListener(ev, fn, opts); handlers.push(() => el.removeEventListener(ev, fn, opts)); };
  const close = () => {
    if (closed) return;
    closed = true;
    handlers.forEach((f) => f());
    api.onClose && api.onClose();
    ov.classList.remove('show');
    ov.innerHTML = '';
    window.api.win('fullscreen', false);
  };
  const api = { ov, on, close, onClose: null };
  on(window, 'keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }, true);
  const offState = window.api.onWinState((s) => { if (s.fullscreen === false) close(); });
  handlers.push(offState);
  build(api);
  return api;
}

function runPixelTest() {
  openOverlay((api) => {
    const { ov, on, close } = api;
    const canvas = document.createElement('canvas');
    const hint = document.createElement('div');
    hint.className = 'ov-hint';
    ov.append(canvas, hint);
    const ctx = canvas.getContext('2d');
    let i = 0;
    let raf = null;
    let hideTimer = null;
    const size = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
    };
    const render = (t = performance.now()) => {
      const s = SLIDES[i];
      s.paint(ctx, canvas.width, canvas.height, t);
      if (s.animated) raf = requestAnimationFrame(render);
    };
    const show = () => {
      cancelAnimationFrame(raf);
      size();
      render();
      const s = SLIDES[i];
      hint.textContent = `${i + 1}/${SLIDES.length} · ${s.name.toUpperCase()} — ${s.tip} · klik/→ lanjut · ← kembali · Esc keluar`;
      hint.classList.remove('fade');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => hint.classList.add('fade'), 2600);
    };
    const next = (d) => {
      i += d;
      if (i >= SLIDES.length) { close(); toast('Tes layar selesai — tandai hasilnya di bawah', 'ok'); return; }
      if (i < 0) i = 0;
      show();
    };
    on(ov, 'click', () => next(1));
    on(ov, 'contextmenu', (e) => { e.preventDefault(); next(-1); });
    on(window, 'keydown', (e) => {
      if (['ArrowRight', ' ', 'Enter', 'PageDown'].includes(e.key)) { e.preventDefault(); next(1); }
      if (['ArrowLeft', 'Backspace', 'PageUp'].includes(e.key)) { e.preventDefault(); next(-1); }
    });
    on(window, 'resize', show);
    api.onClose = () => { cancelAnimationFrame(raf); clearTimeout(hideTimer); };
    setTimeout(show, 120);
  });
}

function runTouchTest() {
  openOverlay((api) => {
    const { ov, on, close } = api;
    const COLS = 16, ROWS = 9;
    ov.style.cursor = 'crosshair';
    ov.style.background = '#04060c';
    const grid = document.createElement('div');
    grid.style.cssText = `position:absolute;inset:0;display:grid;grid-template-columns:repeat(${COLS},1fr);grid-template-rows:repeat(${ROWS},1fr)`;
    const cells = [];
    for (let k = 0; k < COLS * ROWS; k++) {
      const c = document.createElement('div');
      c.style.cssText = 'border:1px solid rgba(0,229,255,.18);transition:background .15s';
      grid.appendChild(c);
      cells.push(c);
    }
    const hint = document.createElement('div');
    hint.className = 'ov-hint';
    hint.textContent = 'Sentuh / geser jari ke SEMUA kotak · Esc untuk keluar';
    ov.append(grid, hint);
    const hit = new Set();
    let touches = 0;
    const mark = (x, y) => {
      const col = Math.floor((x / window.innerWidth) * COLS);
      const row = Math.floor((y / window.innerHeight) * ROWS);
      const k = row * COLS + col;
      if (k < 0 || k >= cells.length || hit.has(k)) return;
      hit.add(k);
      cells[k].style.background = 'rgba(43,255,154,.35)';
      hint.textContent = `${hit.size}/${cells.length} kotak tersentuh · Esc untuk keluar`;
      if (hit.size === cells.length) {
        setTest('touch', { status: 'pass', data: { cells: hit.size, total: cells.length } });
        toast('Semua area touchscreen merespons', 'ok');
        setTimeout(close, 500);
      }
    };
    on(ov, 'pointerdown', (e) => { if (e.pointerType === 'touch') touches++; mark(e.clientX, e.clientY); });
    on(ov, 'pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') mark(e.clientX, e.clientY); });
    api.onClose = () => {
      if (hit.size && hit.size < cells.length) setTest('touch', { data: { cells: hit.size, total: cells.length, touches } });
    };
  });
}

// ---------------------------------------------------------------------------
export default function display(root) {
  let displays = [];
  let offs = [];
  window.api.displays().then((d) => { displays = d; draw(); });

  const draw = () => {
    offs.forEach((f) => f());
    offs = [];
    const gpu = state.scan.gpu?.data;
    const dev = state.scan.devices?.data;
    const mon = (gpu?.monitors || []).find((m) => m.internal) || gpu?.monitors?.[0];
    const ed = displays.find((d) => d.internal) || displays[0];
    const hasTouch = (dev?.touchscreen || []).length > 0;
    const td = state.tests.touch?.data;

    root.innerHTML = `
      ${viewHeader(4, 'Tes interaktif', 'Layar', 'Tes dijalankan fullscreen. Lakukan di ruangan agak gelap dengan kecerahan maksimal untuk melihat dead pixel dan backlight bleed.')}
      <div class="grid g2">
        ${panel('Panel terpasang', mon || ed ? kv([
          ['Panel', val(mon ? mon.name || mon.product : ed?.label)],
          ['Produsen', mon ? `${esc(PANEL_MAKERS[mon.maker] || mon.maker)} <span class="muted">(${esc(mon.maker + mon.product)})</span>` : '—'],
          ['Ukuran', mon?.diagonalInch ? `${mon.diagonalInch}"` : '—'],
          ['Resolusi native', ed ? `${Math.round(ed.size.width * ed.scaleFactor)}×${Math.round(ed.size.height * ed.scaleFactor)}` : '—'],
          ['Refresh rate', ed ? `${Math.round(ed.hz)} Hz ${ed.hz >= 100 ? tag('cyan', 'high refresh') : ''}` : '—'],
          ['Kedalaman warna', ed ? `${ed.colorDepth}-bit` : '—'],
          ['Produksi panel', mon?.year ? `${mon.year}${mon.week ? ' · minggu ' + mon.week : ''}` : '—'],
          ['Touchscreen', hasTouch ? tag('cyan', 'Ada') : tag('muted', 'Tidak ada')],
        ]) : '<div class="empty">Data panel tidak tersedia</div>', { sub: 'EDID' })}
        ${panel('Tips pemeriksaan', `<div class="stack small dim" style="gap:8px">
          <div>${icon('check', 'c-cyan')} <b>Dead pixel</b> — titik hitam permanen, terlihat jelas di layar putih.</div>
          <div>${icon('check', 'c-cyan')} <b>Stuck pixel</b> — titik berwarna tetap menyala, terlihat di layar hitam.</div>
          <div>${icon('check', 'c-cyan')} <b>Backlight bleed</b> — cahaya bocor di tepi saat layar hitam.</div>
          <div>${icon('check', 'c-cyan')} <b>Garis vertikal/horizontal</b> — tanda kabel fleksibel atau panel rusak.</div>
          <div>${icon('check', 'c-cyan')} <b>Bekas tekanan / mura</b> — area belang di layar abu-abu.</div>
          <div>${icon('check', 'c-cyan')} Tekuk engsel pelan saat layar menyala — layar tidak boleh berkedip/mati.</div>
        </div>`)}
      </div>
      <div class="grid g2 mt">
        <section class="panel glow">
          <div class="ph"><h3>Dead pixel & warna</h3><span class="sub">${SLIDES.length} pola</span></div>
          <div class="row" style="gap:6px;margin-bottom:14px">${SLIDES.slice(0, 7).map((s) => `<span style="width:28px;height:18px;border:1px solid var(--line-2);background:${s.paint.color || '#444'}"></span>`).join('')}<span class="small muted mono">+ gradien, catur, gerak</span></div>
          <button class="btn primary lg" data-act="pixel">${icon('play')} Mulai tes fullscreen</button>
          <div id="rDisplay"></div>
        </section>
        <section class="panel">
          <div class="ph"><h3>Touchscreen</h3><span class="sub">${td ? `${td.cells}/${td.total} kotak` : ''}</span></div>
          ${hasTouch ? '<p class="small dim" style="margin-top:0">Sentuh semua kotak di layar. Kotak yang tidak bisa menyala menandakan area sentuh mati.</p>' : notice('Touchscreen tidak terdeteksi pada perangkat ini. Lewati tes ini jika memang tidak ada.', 'info')}
          <div class="mt-s"><button class="btn" data-act="touch">${icon('hand')} Mulai tes sentuh</button></div>
          ${hasTouch ? '<div id="rTouch"></div>' : ''}
        </section>
      </div>`;
    offs.push(mountResult(root.querySelector('#rDisplay'), 'display', 'Hasil tes layar'));
    const rt = root.querySelector('#rTouch');
    if (rt) offs.push(mountResult(rt, 'touch', 'Hasil touchscreen'));
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'pixel') runPixelTest();
    if (b.dataset.act === 'touch') runTouchTest();
  });

  draw();
  let lastTouch = JSON.stringify(state.tests.touch?.data);
  const off = subscribe(() => {
    const now = JSON.stringify(state.tests.touch?.data);
    if (now !== lastTouch) { lastTouch = now; draw(); }
  });
  return { destroy() { off(); offs.forEach((f) => f()); document.getElementById('overlay').classList.remove('show'); } };
}
