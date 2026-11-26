import { state, update } from '../store.js';
import { esc, icon, panel, viewHeader, gauge, flagList, toast, notice } from '../ui.js';
import { analyze } from '../analyze.js';
import { buildReport, buildJson } from '../report-html.js';

export default function report(root) {
  let saved = null;
  let saving = false;

  const draw = () => {
    const a = analyze(state);
    const o = a.overall;
    const id = a.identity;
    const untested = a.categories.filter((c) => !c.na && c.score == null);
    root.innerHTML = `
      ${viewHeader(11, 'Finalisasi', 'Laporan', `Laporan PDF + data JSON disimpan ke folder <span class="mono c-cyan">Laporan-CekLaptop</span> di samping aplikasi (di flashdisk).`)}
      <div class="grid" style="grid-template-columns: 340px 1fr; align-items:start">
        <section class="panel glow" style="text-align:center">
          ${gauge(o.score, { size: 220, stroke: 13, decor: true, text: o.grade, label: o.score == null ? 'menunggu' : `skor ${o.score}`, fontSize: 70 })}
          <div class="verdict" style="color:${o.provisional ? 'var(--text-2)' : { A: 'var(--ok)', B: 'var(--ok)', C: 'var(--warn)', D: 'var(--bad)' }[o.grade] || 'var(--muted)'}">${esc(o.verdict)}</div>
          <div class="mt small dim">${esc(id.brand)} · ${esc(id.model)}</div>
          <div class="small mono muted">S/N ${esc(state.scan.system?.data?.serial || '—')}</div>
        </section>
        <div class="stack">
          ${untested.length ? notice(`<b>${untested.length} kategori belum dinilai:</b> ${untested.map((c) => `<span class="link" data-go="${c.view}">${esc(c.label)}</span>`).join(', ')}. Laporan tetap bisa dibuat, tapi skor hanya dari kategori yang sudah dites.`) : ''}
          ${panel('Informasi pemeriksaan', `
            <div class="grid g2">
              <label class="field">Nama pemeriksa<input class="input" data-meta="inspector" value="${esc(state.meta.inspector)}" placeholder="Nama Anda / toko"></label>
              <label class="field">Pemilik / penjual<input class="input" data-meta="owner" value="${esc(state.meta.owner)}" placeholder="Nama penjual"></label>
              <label class="field">Harga ditawarkan<input class="input" data-meta="price" value="${esc(state.meta.price)}" placeholder="Rp …"></label>
              <label class="field">Foto terlampir<div class="input" style="opacity:.8">${state.photos.length} foto (ambil di menu Audio & Kamera)</div></label>
              <label class="field span-all">Catatan akhir<textarea class="input" data-meta="notes" placeholder="Kesimpulan, saran nego, dll.">${esc(state.meta.notes)}</textarea></label>
            </div>
            <div class="row mt">
              <button class="btn primary lg" data-act="save" ${saving ? 'disabled' : ''}>${saving ? '<span class="loader"></span> Menyimpan…' : `${icon('save')} Simpan PDF & JSON`}</button>
              ${saved ? `<button class="btn" data-act="open">${icon('report')} Buka PDF</button><button class="btn" data-act="folder">${icon('folder')} Buka folder</button>` : ''}
            </div>
            ${saved ? `<div class="mt small mono dim">✓ ${esc(saved.pdfPath)}</div>` : `<div class="mt-s small mono muted">Folder: ${esc(state.info.reportsDir || '')}</div>`}
          `)}
          ${panel('Ringkasan temuan', flagList(a.flags))}
        </div>
      </div>`;
  };

  root.addEventListener('input', (e) => {
    const k = e.target.dataset.meta;
    if (k) update((s) => { s.meta[k] = e.target.value; }, true);
  });
  root.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-go]');
    if (g) return window.__go(g.dataset.go);
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'save') {
      saving = true;
      draw();
      try {
        const a = analyze(state);
        const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})/, '$1-');
        const base = `CekLaptop_${a.identity.brand}_${a.identity.model}_${state.scan.system?.data?.serial || 'NOSERIAL'}_${stamp}`;
        saved = await window.api.saveReport({ html: buildReport(state), json: buildJson(state), baseName: base });
        toast('Laporan tersimpan', 'ok');
      } catch (err) {
        toast('Gagal menyimpan: ' + err.message, 'bad');
      }
      saving = false;
      draw();
    }
    if (act === 'open' && saved) window.api.openPath(saved.pdfPath);
    if (act === 'folder' && saved) window.api.showItem(saved.pdfPath);
  });

  draw();
  return {};
}
