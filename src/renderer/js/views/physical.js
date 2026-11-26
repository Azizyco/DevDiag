import { state, update } from '../store.js';
import { esc, panel, viewHeader, notice, tag } from '../ui.js';
import { identity } from '../analyze.js';

export const PHYSICAL = [
  ['Body & casing', [
    ['scratches', 'Lecet / goresan', 'Bagian atas lid, palm rest, bawah'],
    ['dents', 'Penyok / retak', 'Terutama di sudut — tanda pernah jatuh'],
    ['bezel', 'Bezel layar', 'Tidak terangkat / renggang'],
    ['feet', 'Karet kaki', 'Lengkap, laptop tidak goyang di meja'],
  ]],
  ['Engsel & layar fisik', [
    ['hinge', 'Engsel kencang', 'Layar tidak jatuh sendiri, tidak berbunyi'],
    ['hingeCrack', 'Dudukan engsel', 'Tidak retak / longgar di sekitar engsel'],
    ['screenScratch', 'Permukaan layar', 'Tanpa gores, bekas tekanan keyboard, coating mengelupas'],
  ]],
  ['Keyboard & touchpad fisik', [
    ['keycaps', 'Keycap', 'Lengkap, tidak aus/mengkilap berlebihan'],
    ['backlight', 'Backlight keyboard', 'Menyala rata (jika ada)'],
    ['padSurface', 'Permukaan touchpad', 'Rata, klik fisik tidak macet'],
  ]],
  ['Baterai & daya', [
    ['swollen', 'Baterai tidak kembung', 'Touchpad tidak terangkat, casing bawah tidak melengkung'],
    ['charger', 'Charger', 'Original, watt sesuai, kabel tidak terkelupas'],
  ]],
  ['Bekas service & kelengkapan', [
    ['screws', 'Baut casing bawah', 'Lengkap, tidak dol / bekas obeng berlebihan'],
    ['seal', 'Segel / stiker garansi', 'Utuh (jika ada)'],
    ['fan', 'Suara kipas', 'Halus, tidak berisik / bergetar'],
    ['smell', 'Bau / bekas cairan', 'Tidak ada bau gosong atau bekas tumpahan'],
    ['box', 'Kelengkapan', 'Dus, nota, kartu garansi'],
  ]],
];

const OPTS = [['ok', 'Baik'], ['warn', 'Minor'], ['bad', 'Masalah']];

export default function physical(root) {
  const draw = () => {
    const items = state.physical.items;
    const sys = state.scan.system?.data;
    const id = identity(state);
    const sticker = state.physical.stickerSerial;
    const norm = (s) => (s || '').replace(/[\s-]/g, '').toUpperCase();
    const match = sticker && sys?.serial && !id.serialGeneric ? norm(sticker) === norm(sys.serial) : null;
    const count = Object.keys(items).length;
    const total = PHYSICAL.reduce((a, [, list]) => a + list.length, 0);

    root.innerHTML = `
      ${viewHeader(10, 'Finalisasi', 'Kondisi Fisik', 'Periksa fisik laptop secara langsung lalu tandai setiap item. Bagian ini tidak bisa dicek software — mata & tangan Anda yang menentukan.')}
      <div class="grid g2" style="align-items:start">
        <div class="stack">
          ${panel('Verifikasi serial number', `
            <p class="small dim" style="margin-top:0">Balik laptop dan ketik serial number (S/N) dari stiker di casing bawah. Aplikasi akan membandingkannya dengan serial di BIOS.</p>
            <div class="row"><input class="input mono" id="sticker" placeholder="S/N di stiker…" value="${esc(sticker)}" style="flex:1;text-transform:uppercase"></div>
            <div class="mt-s small mono">BIOS: <b>${esc(sys?.serial || '—')}</b> ${match === true ? tag('ok', 'Cocok') : match === false ? tag('bad', 'Tidak cocok') : id.serialGeneric ? tag('warn', 'Serial BIOS generik') : ''}</div>
            ${match === false ? `<div class="mt-s">${notice('<b>Serial berbeda.</b> Motherboard atau casing bawah kemungkinan pernah diganti. Tanyakan riwayat service ke penjual.')}</div>` : ''}
          `)}
          ${PHYSICAL.slice(0, 2).map(([g, list]) => section(g, list, items)).join('')}
        </div>
        <div class="stack">
          ${PHYSICAL.slice(2).map(([g, list]) => section(g, list, items)).join('')}
          ${panel('Catatan fisik', `<textarea class="input" id="pnotes" placeholder="Contoh: lecet halus di lid, engsel kiri sedikit longgar…">${esc(state.physical.notes)}</textarea>`, { sub: `${count}/${total} dicek` })}
        </div>
      </div>`;
  };

  const section = (g, list, items) => panel(g, list.map(([k, n, d]) => `
    <div class="pc-item">
      <div class="pc-t"><div>${esc(n)}</div><small>${esc(d)}</small></div>
      <div class="seg">${OPTS.map(([v, l]) => `<button data-k="${k}" data-v="${v}" class="${v} ${items[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    </div>`).join(''));

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    const { k, v } = b.dataset;
    update((s) => { if (s.physical.items[k] === v) delete s.physical.items[k]; else s.physical.items[k] = v; });
    draw();
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'pnotes') update((s) => { s.physical.notes = e.target.value; }, true);
    if (e.target.id === 'sticker') update((s) => { s.physical.stickerSerial = e.target.value.trim(); }, true);
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 'sticker') { update(() => {}); draw(); }
  });

  draw();
  return {};
}
