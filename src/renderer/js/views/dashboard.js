import { state, subscribe } from '../store.js';
import { esc, icon, gauge, flagList, fmt, tag } from '../ui.js';
import { analyze, memType, internalDisks, batteryHealth } from '../analyze.js';

const NEXT = [
  ['display', 'display', 'Tes layar (dead pixel)'],
  ['keyboard', 'keyboard', 'Tes semua tombol keyboard'],
  ['pointer', 'pointer', 'Tes touchpad & klik'],
  ['speaker', 'media', 'Tes speaker kiri/kanan'],
  ['mic', 'media', 'Tes mikrofon'],
  ['camera', 'media', 'Tes webcam'],
  ['ports', 'ports', 'Tes port USB/HDMI/jack'],
  ['charger', 'battery', 'Tes charger (cabut–colok)'],
  ['stress', 'stress', 'Stress test CPU (throttling)'],
];

export default function dashboard(root, { go }) {
  const draw = () => {
    const a = analyze(state);
    const id = a.identity;
    const sys = state.scan.system?.data;
    const cpu = state.scan.cpu?.data;
    const mem = state.scan.memory?.data;
    const sto = state.scan.storage?.data;
    const gpu = state.scan.gpu?.data;
    const os = state.scan.os?.data;
    const bat = state.scan.battery?.data;
    const disk = internalDisks(sto)[0];
    const panelMon = (gpu?.monitors || []).find((m) => m.internal) || gpu?.monitors?.[0];
    const g0 = (gpu?.gpus || []).map((g) => g.name).join(' + ');
    const mt = memType(mem?.modules?.[0]);
    const bh = batteryHealth(bat);
    const o = a.overall;

    const specs = [
      ['Prosesor', cpu?.name],
      ['Memori', mem ? `${mem.installedGB} GB ${mt || ''} · ${mem.modules.length}/${mem.slots || '?'} slot` : null],
      ['Penyimpanan', disk ? `${disk.name} · ${fmt.gb(disk.sizeGB)}` : null],
      ['Grafis', g0],
      ['Layar', panelMon ? `${panelMon.diagonalInch ? panelMon.diagonalInch + '" · ' : ''}${gpu.gpus?.[0]?.resX || ''}×${gpu.gpus?.[0]?.resY || ''} @${gpu.gpus?.[0]?.refresh || '?'}Hz` : null],
      ['Sistem', os ? `${os.caption.replace('Microsoft ', '')} ${os.displayVersion}` : null],
      ['Serial', sys?.serial],
      ['Baterai', bat ? (bat.present ? (bh != null ? `Kesehatan ${bh}%` : 'Terdeteksi') : 'Tidak ada') : null],
      ['BIOS', sys ? `${sys.biosVersion} · ${fmt.date(sys.biosDate)}` : null],
    ];

    const pendingTests = NEXT.filter(([k]) => !state.tests[k]?.status);

    root.innerHTML = `
      <div class="vh"><div><div class="eyebrow">MODUL 00 // RINGKASAN PEMERIKSAAN</div><h1>Dashboard</h1>
      <p>Skor dihitung dari data hardware + hasil tes interaktif. Lengkapi semua tes agar penilaian akurat.</p></div>
      <div class="vh-actions"><button class="btn primary" data-go="report">${icon('report')} Buat laporan</button></div></div>

      <section class="panel glow hero">
        <div>
          <div class="dev-brand">${esc(id.brand)} ${id.isLaptop ? '· LAPTOP' : '· DESKTOP'}</div>
          <div class="dev-model">${state.scan.system?.status === 'pending' ? '<span class="loader"></span>' : esc(id.model)}</div>
          <div class="hero-specs">${specs.map(([k, v]) => `<div><div class="k">${k}</div><div class="v" title="${esc(v || '')}">${v ? esc(v) : '<span class="muted">—</span>'}</div></div>`).join('')}</div>
        </div>
        <div style="text-align:center">
          ${gauge(o.score, { size: 200, stroke: 12, decor: true, text: o.grade, label: o.score == null ? 'menunggu' : `skor ${o.score}`, fontSize: 64 })}
          <div class="verdict" style="color:${o.provisional ? 'var(--text-2)' : o.grade === 'A' || o.grade === 'B' ? 'var(--ok)' : o.grade === 'C' ? 'var(--warn)' : o.grade === 'D' ? 'var(--bad)' : 'var(--muted)'}">${esc(o.verdict)}</div>
          <div class="small muted mono" style="margin-top:6px">CAKUPAN TES ${o.tested}/${o.total} · ${Math.round(o.coverage * 100)}%</div>
        </div>
      </section>

      <div class="grid g3 mt">
        ${a.categories.filter((c) => !c.na).map((c) => `
          <section class="panel flat cat-tile" data-go="${c.view}">
            ${gauge(c.score, { size: 64, stroke: 6, status: c.status, fontSize: 18 })}
            <div style="min-width:0">
              <div class="ct-name">${esc(c.label)}</div>
              <div class="ct-sub">${c.pending ? '<span class="loader"></span> memindai…' : esc(c.summary)}</div>
            </div>
          </section>`).join('')}
      </div>

      <div class="grid g2 mt" style="grid-template-columns: 1.4fr 1fr">
        <section class="panel">
          <div class="ph"><h3>Temuan & Red Flag</h3><span class="sub">${a.flags.filter((f) => f.level === 'bad').length} kritis · ${a.flags.filter((f) => f.level === 'warn').length} peringatan</span></div>
          ${flagList(a.flags)}
        </section>
        <section class="panel">
          <div class="ph"><h3>Tes yang belum dilakukan</h3><span class="sub">${pendingTests.length} tersisa</span></div>
          ${pendingTests.length ? `<div class="stack" style="gap:6px">${pendingTests.map(([, v, l]) => `
            <button class="btn ghost" style="justify-content:flex-start;text-transform:none;letter-spacing:0;font-weight:500" data-go="${v}">
              ${icon('play')} ${esc(l)}</button>`).join('')}</div>` : `<div class="flag ok">${icon('check')}<div><div class="t">Semua tes interaktif selesai</div><div class="d">Lanjutkan ke Kondisi Fisik lalu buat laporan.</div></div></div>`}
          <hr class="hr">
          <div class="row"><span class="small muted">Status data:</span>${Object.entries(state.scan).map(([n, s]) => s.status === 'error' ? tag('bad', n) : '').join('') || tag('ok', 'Semua modul terbaca')}</div>
        </section>
      </div>`;
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go);
  });
  draw();
  const off = subscribe(draw);
  return { destroy: off };
}
