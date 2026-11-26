import { state, setTest } from '../store.js';
import { esc, tag, panel, viewHeader, mountResult, notice, icon, toast } from '../ui.js';

// [code, label, width, optional]
const F = (n) => [`F${n}`, `F${n}`, 1];
const L = (c) => [`Key${c}`, c, 1];
const LAYOUT = [
  [['Escape', 'Esc', 1], ...Array.from({ length: 12 }, (_, i) => F(i + 1)), ['Delete', 'Del', 1]],
  [['Backquote', '`', 1], ...'1234567890'.split('').map((d) => [`Digit${d}`, d, 1]), ['Minus', '-', 1], ['Equal', '=', 1], ['Backspace', 'Backspace', 2]],
  [['Tab', 'Tab', 1.5], ...'QWERTYUIOP'.split('').map(L), ['BracketLeft', '[', 1], ['BracketRight', ']', 1], ['Backslash', '\\', 1.5]],
  [['CapsLock', 'Caps', 1.8], ...'ASDFGHJKL'.split('').map(L), ['Semicolon', ';', 1], ['Quote', "'", 1], ['Enter', 'Enter', 2.2]],
  [['ShiftLeft', 'Shift', 2.3], ...'ZXCVBNM'.split('').map(L), ['Comma', ',', 1], ['Period', '.', 1], ['Slash', '/', 1], ['ShiftRight', 'Shift', 2.7]],
  [['ControlLeft', 'Ctrl', 1.3], ['MetaLeft', 'Win', 1.1], ['AltLeft', 'Alt', 1.1], ['Space', 'Space', 5.4], ['AltRight', 'Alt', 1.1], ['ContextMenu', 'Menu', 1, true], ['ControlRight', 'Ctrl', 1.2], 'ARROWS'],
];
const REQUIRED = LAYOUT.flat().filter((k) => Array.isArray(k) && !k[3]).map((k) => k[0]);
const LABEL = Object.fromEntries(LAYOUT.flat().filter(Array.isArray).map((k) => [k[0], k[1]]));
Object.assign(LABEL, { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' });
REQUIRED.push('ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight');
const SMALL_ROW = 0;

export default function keyboard(root) {
  const saved = state.tests.keyboard?.data || {};
  const hits = new Set(saved.hits || []);
  const extras = new Set(saved.extras || []);
  const chatter = new Set(saved.chatter || []);
  const down = new Set();
  const lastUp = {};
  const log = [];
  let completedNotified = REQUIRED.every((c) => hits.has(c));

  const keyHtml = ([code, label, w, opt], small) =>
    `<div class="key ${small ? 'small' : ''} ${opt ? 'opt' : ''} ${hits.has(code) ? 'hit' : ''}" data-code="${code}" style="--w:${w}">${esc(label)}</div>`;

  const arrows = () => `
    <div class="key ${hits.has('ArrowLeft') ? 'hit' : ''}" data-code="ArrowLeft" style="--w:1">←</div>
    <div style="flex:1 1 0;display:flex;flex-direction:column;gap:4px;min-width:0">
      <div class="key ${hits.has('ArrowUp') ? 'hit' : ''}" data-code="ArrowUp" style="height:21px;align-items:center;padding:0 7px">↑</div>
      <div class="key ${hits.has('ArrowDown') ? 'hit' : ''}" data-code="ArrowDown" style="height:21px;align-items:center;padding:0 7px">↓</div>
    </div>
    <div class="key ${hits.has('ArrowRight') ? 'hit' : ''}" data-code="ArrowRight" style="--w:1">→</div>`;

  root.innerHTML = `
    ${viewHeader(5, 'Tes interaktif', 'Keyboard', 'Tekan setiap tombol satu per satu. Tombol yang berfungsi akan menyala. Garis putus-putus = tombol opsional (tidak semua laptop punya).',
      `<button class="btn" data-act="reset">${icon('refresh')} Reset</button>`)}
    <section class="panel glow">
      <div class="ph"><h3>Layout</h3><span class="sub" id="kbCount"></span></div>
      <div class="kb" id="kb">
        ${LAYOUT.map((row, r) => `<div class="kb-row">${row.map((k) => (k === 'ARROWS' ? arrows() : keyHtml(k, r === SMALL_ROW))).join('')}</div>`).join('')}
      </div>
      <div class="grid g2 mt">
        <div><div class="small muted mono" style="margin-bottom:6px">INPUT TERAKHIR</div><div class="keylog" id="keylog"><span class="muted" style="border:0">Tekan tombol apa saja…</span></div></div>
        <div><div class="small muted mono" style="margin-bottom:6px">TOMBOL TAMBAHAN TERDETEKSI</div><div class="keylog" id="extras"></div></div>
      </div>
      <div id="chatterBox"></div>
      <div id="rKb"></div>
    </section>
    <div class="grid g2 mt">
      ${panel('Catatan', `<div class="stack small dim" style="gap:8px">
        <div>• Tombol <span class="kbd">Fn</span> tidak bisa dideteksi software — tes dengan kombinasi Fn+F-key (volume, kecerahan) dan lihat efeknya.</div>
        <div>• Tombol <span class="kbd">Win</span> akan membuka Start menu — itu normal, tutup lalu kembali ke sini.</div>
        <div>• <span class="kbd">PrtSc</span> hanya terdeteksi saat dilepas.</div>
        <div>• Cek juga lampu backlight keyboard (jika ada) dan lampu Caps Lock.</div>
      </div>`)}
      ${panel('Chatter / double-input', `<p class="small dim" style="margin:0">Aplikasi mendeteksi otomatis tombol yang mengirim input ganda dalam &lt;40 ms setelah dilepas — gejala switch/membran mulai rusak.</p>`)}
    </div>`;

  const kbCount = root.querySelector('#kbCount');
  const keylog = root.querySelector('#keylog');
  const extrasEl = root.querySelector('#extras');
  const chatterBox = root.querySelector('#chatterBox');
  const resultOff = mountResult(root.querySelector('#rKb'), 'keyboard', 'Hasil tes keyboard');

  const persist = () => {
    const missing = REQUIRED.filter((c) => !hits.has(c)).map((c) => LABEL[c] || c);
    setTest('keyboard', {
      data: { hits: [...hits], extras: [...extras], chatter: [...chatter], hit: REQUIRED.filter((c) => hits.has(c)).length, total: REQUIRED.length, missing },
    }, true);
  };

  const paintCounts = () => {
    const n = REQUIRED.filter((c) => hits.has(c)).length;
    kbCount.innerHTML = `${n}/${REQUIRED.length} tombol · <span class="${n === REQUIRED.length ? 'c-ok' : 'c-cyan'}">${Math.round((n / REQUIRED.length) * 100)}%</span>`;
    extrasEl.innerHTML = extras.size ? [...extras].map((c) => `<span>${esc(c)}</span>`).join('') : '<span class="muted" style="border:0">—</span>';
    chatterBox.innerHTML = chatter.size ? `<div class="mt">${notice(`<b>Chatter terdeteksi:</b> ${[...chatter].map((c) => esc(LABEL[c] || c)).join(', ')} — tombol mengirim input ganda.`)}</div>` : '';
  };

  const keyEl = (code) => root.querySelector(`.key[data-code="${code}"]`);

  const press = (code, isRepeat) => {
    const now = performance.now();
    if (!isRepeat && lastUp[code] && now - lastUp[code] < 40) chatter.add(code);
    const el = keyEl(code);
    if (el) { el.classList.add('hit', 'down'); } else if (code && !extras.has(code)) extras.add(code);
    hits.add(code);
    down.add(code);
    log.unshift(LABEL[code] || code);
    log.length = Math.min(log.length, 14);
    keylog.innerHTML = log.map((k) => `<span>${esc(k)}</span>`).join('');
    paintCounts();
    persist();
    if (!completedNotified && REQUIRED.every((c) => hits.has(c))) {
      completedNotified = true;
      if (!chatter.size && !state.tests.keyboard?.status) setTest('keyboard', { status: 'pass' });
      toast('Semua tombol utama merespons', 'ok');
    }
  };
  const release = (code) => {
    lastUp[code] = performance.now();
    down.delete(code);
    keyEl(code)?.classList.remove('down');
  };

  const onDown = (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    e.preventDefault();
    press(e.code || e.key, e.repeat);
  };
  const onUp = (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    e.preventDefault();
    const code = e.code || e.key;
    if (!down.has(code)) press(code, false); // keys like PrintScreen only fire keyup
    release(code);
  };
  const onBlur = () => { [...down].forEach(release); };
  window.addEventListener('keydown', onDown, true);
  window.addEventListener('keyup', onUp, true);
  window.addEventListener('blur', onBlur);

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="reset"]')) {
      hits.clear(); extras.clear(); chatter.clear(); log.length = 0; completedNotified = false;
      root.querySelectorAll('.key').forEach((k) => k.classList.remove('hit', 'down'));
      keylog.innerHTML = '';
      setTest('keyboard', { status: null, data: null });
      paintCounts();
    }
  });

  paintCounts();
  return {
    destroy() {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', onBlur);
      resultOff();
    },
  };
}
