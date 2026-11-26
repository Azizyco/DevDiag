// Builds a self-contained, print-friendly HTML document for the PDF report.
import { analyze, memType, internalDisks, batteryHealth, diskHealthPct, PANEL_MAKERS } from './analyze.js';
import { PHYSICAL } from './views/physical.js';

const e = (v) => (v === null || v === undefined || v === '' ? '—' : String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const d = (iso) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const COLORS = { ok: '#0a9f5c', pass: '#0a9f5c', warn: '#c27c00', bad: '#d1213f', fail: '#d1213f', info: '#2563eb', null: '#8a99a8' };
const LBL = { pass: 'LULUS', warn: 'CATATAN', fail: 'GAGAL', ok: 'BAIK', bad: 'MASALAH', na: 'TIDAK ADA' };
const pill = (st, text) => `<span class="pill" style="color:${COLORS[st] || COLORS.null};border-color:${COLORS[st] || COLORS.null}">${e(text ?? LBL[st] ?? 'BELUM DITES')}</span>`;
const rows = (list) => `<table class="kv">${list.filter(Boolean).map(([k, v]) => `<tr><th>${e(k)}</th><td>${v}</td></tr>`).join('')}</table>`;

export function buildReport(state) {
  const a = analyze(state);
  const S = (n) => state.scan[n]?.data || {};
  const sys = S('system'), os = S('os'), cpu = S('cpu'), mem = S('memory'), sto = S('storage'), bat = S('battery'), gpu = S('gpu'), net = S('network'), dev = S('devices');
  const id = a.identity;
  const t = state.tests;
  const o = a.overall;
  const gradeColor = { A: '#0a9f5c', B: '#2f9e44', C: '#c27c00', D: '#d1213f' }[o.grade] || '#8a99a8';
  const b0 = bat.batteries?.[0] || {};
  const bh = batteryHealth(bat);
  const mon = (gpu.monitors || []).find((m) => m.internal) || gpu.monitors?.[0];
  const now = new Date();

  const tests = [
    ['Layar (dead pixel/warna)', t.display], ['Touchscreen', (dev.touchscreen || []).length ? t.touch : { status: 'na' }],
    ['Keyboard', t.keyboard, t.keyboard?.data ? `${t.keyboard.data.hit}/${t.keyboard.data.total} tombol${t.keyboard.data.chatter?.length ? ` · chatter: ${t.keyboard.data.chatter.join(', ')}` : ''}` : ''],
    ['Touchpad', t.pointer, t.pointer?.data?.got ? `${t.pointer.data.got.length} gestur terdeteksi` : ''],
    ['Speaker', t.speaker, t.speaker?.data ? `Kiri ${t.speaker.data.left ? '✓' : '✗'} · Kanan ${t.speaker.data.right ? '✓' : '✗'}` : ''],
    ['Mikrofon', t.mic], ['Webcam', t.camera, t.camera?.data?.width ? `${t.camera.data.width}×${t.camera.data.height}` : ''],
    ['Charger', t.charger], ['Port', t.ports, t.ports?.data?.items ? Object.entries(t.ports.data.items).filter(([, v]) => v).map(([k, v]) => `${t.ports.data.labels?.[k] || k}: ${LBL[v] || v}`).join(' · ') : ''],
    ['Stress test CPU', t.stress, t.stress?.data ? `Drop ${t.stress.data.dropPct}% · ${t.stress.data.duration} dtk${t.stress.data.maxTemp ? ` · maks ${t.stress.data.maxTemp}°C` : ''}` : ''],
    ['GPU', t.gpu, t.gpu?.data?.fps ? `${t.gpu.data.fps} FPS rata-rata` : ''],
    ['Kecepatan disk', t.disk, t.disk?.data ? `Read ${Math.round(t.disk.data.seqRead)} · Write ${Math.round(t.disk.data.seqWrite)} · 4K ${Math.round(t.disk.data.rand4kRead)} MB/s` : ''],
  ];

  const phyRows = PHYSICAL.flatMap(([g, list]) => list.map(([k, n]) => [g, n, state.physical.items[k]])).filter(([, , v]) => v);

  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan CekLaptop</title><style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; color: #12202e; font-size: 10.5px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { padding: 26px 30px; }
  .hdr { display: flex; justify-content: space-between; align-items: center; background: #05080f; color: #e6f8ff; padding: 18px 22px; border-bottom: 3px solid #00c8e0; }
  .logo { font-weight: 900; letter-spacing: .18em; font-size: 16px; } .logo b { color: #00e5ff; }
  .hdr .meta { text-align: right; font-family: Consolas, monospace; font-size: 9.5px; color: #9fc3d6; }
  .hero { display: flex; gap: 22px; align-items: center; margin: 18px 0 14px; }
  .grade { width: 96px; height: 96px; border-radius: 50%; border: 6px solid ${gradeColor}; display: flex; flex-direction: column; align-items: center; justify-content: center; flex: none; }
  .grade .g { font-size: 40px; font-weight: 900; color: ${gradeColor}; line-height: 1; }
  .grade .s { font-size: 9px; color: #5b6b7a; letter-spacing: .1em; }
  .dev .brand { font-family: Consolas, monospace; font-size: 10px; letter-spacing: .2em; color: #0891b2; }
  .dev .model { font-size: 20px; font-weight: 800; margin: 2px 0 4px; }
  .verdict { font-weight: 700; color: ${o.provisional ? '#5b6b7a' : gradeColor}; font-size: 12px; }
  h2 { font-size: 11px; letter-spacing: .16em; text-transform: uppercase; margin: 16px 0 6px; padding-bottom: 4px; border-bottom: 1.5px solid #12202e; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px; }
  table { width: 100%; border-collapse: collapse; }
  .kv th { text-align: left; font-weight: 500; color: #5b6b7a; width: 38%; padding: 3px 6px 3px 0; vertical-align: top; }
  .kv td { padding: 3px 0; font-family: Consolas, monospace; font-size: 10px; border-bottom: 1px solid #eef2f5; }
  .tbl th { text-align: left; font-size: 9px; letter-spacing: .08em; text-transform: uppercase; color: #5b6b7a; border-bottom: 1px solid #12202e; padding: 4px 6px; }
  .tbl td { padding: 5px 6px; border-bottom: 1px solid #eef2f5; vertical-align: top; }
  .pill { display: inline-block; font-size: 8.5px; font-weight: 700; letter-spacing: .06em; border: 1px solid; border-radius: 3px; padding: 0 5px; white-space: nowrap; }
  .bar { height: 6px; background: #eef2f5; border-radius: 3px; overflow: hidden; width: 90px; display: inline-block; vertical-align: middle; margin-right: 6px; }
  .bar i { display: block; height: 100%; }
  .flag { padding: 5px 8px; border-left: 3px solid; margin-bottom: 4px; background: #f7f9fb; }
  .flag b { display: block; } .flag span { color: #5b6b7a; }
  .photos { display: flex; gap: 8px; flex-wrap: wrap; } .photos img { width: 170px; border: 1px solid #ccd6df; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 26px; text-align: center; }
  .sign div { border-top: 1px solid #12202e; padding-top: 4px; color: #5b6b7a; margin-top: 50px; }
  .foot { margin-top: 18px; font-size: 8.5px; color: #8a99a8; text-align: center; font-family: Consolas, monospace; }
  .avoid { break-inside: avoid; }
  </style></head><body>
  <div class="hdr"><div class="logo">CEK<b>//</b>LAPTOP <span style="font-weight:400;letter-spacing:.1em;font-size:10px;color:#9fc3d6">· LAPORAN PEMERIKSAAN</span></div>
  <div class="meta">${e(now.toLocaleString('id-ID'))}<br>ID: ${e((sys.uuid || '').slice(0, 8))}-${now.getTime().toString(36).toUpperCase()}</div></div>
  <div class="page">
    <div class="hero">
      <div class="grade"><div class="g">${e(o.grade)}</div><div class="s">SKOR ${o.score ?? '—'}</div></div>
      <div class="dev">
        <div class="brand">${e(id.brand)} · ${id.isLaptop ? 'LAPTOP' : 'DESKTOP'}</div>
        <div class="model">${e(id.model)}</div>
        <div class="verdict">${e(o.verdict)}</div>
        <div style="color:#5b6b7a;margin-top:2px">S/N ${e(sys.serial)} · Cakupan tes ${o.tested}/${o.total} kategori</div>
      </div>
    </div>

    <table class="tbl avoid"><thead><tr><th>Kategori</th><th>Skor</th><th>Status</th><th>Ringkasan</th></tr></thead><tbody>
    ${a.categories.filter((c) => !c.na).map((c) => `<tr><td><b>${e(c.label)}</b></td><td>${c.score == null ? '—' : `<span class="bar"><i style="width:${c.score}%;background:${COLORS[c.status]}"></i></span>${c.score}`}</td><td>${pill(c.status, c.status ? undefined : 'BELUM DITES')}</td><td>${e(c.summary)}</td></tr>`).join('')}
    </tbody></table>

    <h2>Temuan & red flag</h2>
    ${a.flags.length ? a.flags.map((f) => `<div class="flag avoid" style="border-color:${COLORS[f.level]}"><b>${e(f.title)}</b>${f.detail ? `<span>${e(f.detail)}</span>` : ''}</div>`).join('') : '<div class="flag" style="border-color:#0a9f5c"><b>Tidak ada temuan</b></div>'}

    <h2>Spesifikasi</h2>
    <div class="cols">
      ${rows([
        ['Merek / model', e(`${id.brand} ${id.model}`)], ['Serial number', e(sys.serial)], ['BIOS', e(`${sys.biosVersion || ''} (${d(sys.biosDate)})`)],
        ['Prosesor', e(cpu.name)], ['Core / thread', e(cpu.cores ? `${cpu.cores}C / ${cpu.threads}T` : null)],
        ['RAM', e(mem.installedGB ? `${mem.installedGB} GB ${memType(mem.modules?.[0]) || ''} · ${mem.modules?.length}/${mem.slots} slot` : null)],
        ['Modul RAM', e((mem.modules || []).map((m) => `${m.sizeGB}GB ${m.maker} ${m.part}`).join(' + '))],
        ['GPU', e((gpu.gpus || []).map((g) => g.name).join(' + '))],
      ])}
      ${rows([
        ['Layar', e(mon ? `${mon.diagonalInch ? mon.diagonalInch + '" ' : ''}${PANEL_MAKERS[mon.maker] || mon.maker || ''} ${mon.product || ''}`.trim() : null)],
        ['Resolusi', e(gpu.gpus?.[0]?.resX ? `${gpu.gpus[0].resX}×${gpu.gpus[0].resY} @${gpu.gpus[0].refresh}Hz` : null)],
        ['Windows', e(os.caption ? `${os.caption} ${os.displayVersion} (${os.build})` : null)],
        ['Lisensi', e(os.license ? `${os.license.status === 1 ? 'Aktif' : 'Tidak aktif'} · ${os.license.channel || '-'}` : null)],
        ['Kepemilikan', e(os.enrolment ? (os.enrolment.azureAdJoined || (os.enrolment.mdm || []).length ? 'TERDAFTAR PERUSAHAAN' : os.enrolment.domainJoined ? 'Domain kantor' : 'Pribadi') : null)],
        ['WiFi', e((net.adapters || []).filter((x) => x.wifi).map((x) => x.desc).join(', ') || 'Tidak ada')],
        ['Bluetooth', e((net.bluetooth || []).map((x) => x.name).join(', ') || 'Tidak terdeteksi')],
        ['Kamera', e((dev.cameras || []).map((x) => x.name).join(', ') || 'Tidak terdeteksi')],
      ])}
    </div>

    <div class="cols avoid">
      <div><h2>Baterai</h2>${bat.present ? rows([
        ['Kesehatan', bh != null ? `<b style="color:${COLORS[bh >= 80 ? 'ok' : bh >= 60 ? 'warn' : 'bad']}">${bh}%</b>` : '—'],
        ['Desain / penuh', e(b0.designmWh ? `${(b0.designmWh / 1000).toFixed(1)} Wh / ${(b0.fullmWh / 1000).toFixed(1)} Wh` : null)],
        ['Siklus', e(b0.cycles)], ['Produsen', e(b0.manufacturer)],
      ]) : '<p>Tidak ada baterai terdeteksi.</p>'}</div>
      <div><h2>Penyimpanan</h2><table class="tbl"><thead><tr><th>Disk</th><th>Kesehatan</th><th>Jam</th></tr></thead><tbody>
      ${internalDisks(sto).map((x) => `<tr><td>${e(x.name)}<br><span style="color:#5b6b7a">${e(x.bus)} ${e(x.media)} · ${e(x.sizeGB)} GB</span></td><td>${diskHealthPct(x) != null ? `${diskHealthPct(x)}%` : e(x.health)}</td><td>${e(x.powerOnHours)}</td></tr>`).join('')}
      </tbody></table></div>
    </div>

    <h2>Hasil tes interaktif</h2>
    <table class="tbl"><thead><tr><th>Tes</th><th>Hasil</th><th>Detail / catatan</th></tr></thead><tbody>
    ${tests.map(([n, r, detail]) => `<tr class="avoid"><td><b>${e(n)}</b></td><td>${pill(r?.status || null)}</td><td>${e([detail, r?.note].filter(Boolean).join(' — ') || '')}</td></tr>`).join('')}
    </tbody></table>

    ${phyRows.length || state.physical.stickerSerial || state.physical.notes ? `<h2>Kondisi fisik</h2>
    ${state.physical.stickerSerial ? `<p>S/N stiker: <b>${e(state.physical.stickerSerial)}</b> · S/N BIOS: <b>${e(sys.serial)}</b></p>` : ''}
    <table class="tbl"><tbody>${phyRows.map(([g, n, v]) => `<tr class="avoid"><td style="color:#5b6b7a">${e(g)}</td><td>${e(n)}</td><td>${pill(v, { ok: 'BAIK', warn: 'MINOR', bad: 'MASALAH' }[v])}</td></tr>`).join('')}</tbody></table>
    ${state.physical.notes ? `<p><b>Catatan:</b> ${e(state.physical.notes)}</p>` : ''}` : ''}

    ${state.photos.length ? `<h2>Foto dokumentasi</h2><div class="photos avoid">${state.photos.map((p) => `<img src="${p.src}">`).join('')}</div>` : ''}

    <h2>Informasi pemeriksaan</h2>
    ${rows([
      ['Pemeriksa', e(state.meta.inspector)], ['Pemilik / penjual', e(state.meta.owner)], ['Harga ditawarkan', e(state.meta.price)], ['Catatan', e(state.meta.notes)],
      ['Waktu pemeriksaan', e(`${new Date(state.startedAt).toLocaleString('id-ID')} — ${now.toLocaleTimeString('id-ID')}`)],
    ])}

    <div class="sign avoid"><div>Pemeriksa</div><div>Pemilik / Penjual</div></div>
    <div class="foot">Dibuat dengan CekLaptop v${e(state.info.version)} · Data hardware dibaca dari firmware & Windows pada saat pemeriksaan. Hasil tes interaktif bergantung pada penilaian pemeriksa.</div>
  </div></body></html>`;
}

export function buildJson(state) {
  const a = analyze(state);
  return {
    app: { name: 'CekLaptop', version: state.info.version },
    generatedAt: new Date().toISOString(),
    startedAt: state.startedAt,
    identity: a.identity,
    overall: a.overall,
    categories: a.categories.map(({ id, label, score, status, summary, na }) => ({ id, label, score, status, summary, na })),
    flags: a.flags,
    scan: Object.fromEntries(Object.entries(state.scan).map(([k, v]) => [k, v.data ?? { error: v.error }])),
    tests: state.tests,
    physical: state.physical,
    meta: state.meta,
    photos: state.photos.length,
  };
}
