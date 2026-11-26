import { state, subscribe, setTest } from '../store.js';
import { esc, icon, kv, val, fmt, tag, panel, viewHeader, gauge, meter, notice, toast } from '../ui.js';
import { internalDisks, diskHealthPct } from '../analyze.js';

// Rough reference speeds (MB/s, sequential read) for context in the UI.
const REF = [['HDD', 120], ['SSD SATA', 550], ['NVMe Gen3', 3000], ['NVMe Gen4', 6500]];

export default function storage(root) {
  let running = false;
  let progress = null;
  let offProg = window.api.onDiskProgress((p) => { progress = p; draw(); });

  const draw = () => {
    const sc = state.scan.storage;
    const st = sc?.data;
    const isAdmin = state.scan.system?.data?.isAdmin;
    const bench = state.tests.disk?.data;
    let body = '';
    if (!sc || sc.status === 'pending') body = '<div class="panel"><div class="empty"><span class="loader"></span> membaca disk…</div></div>';
    else if (sc.status === 'error') body = `<div class="panel">${notice('Gagal membaca disk: ' + esc(sc.error))}</div>`;
    else {
      const internal = internalDisks(st);
      const external = (st.disks || []).filter((d) => !internal.includes(d));
      const anyRel = internal.some((d) => d.reliability);
      body = `
      ${!anyRel ? notice(`<b>Data SMART tidak tersedia.</b> ${isAdmin ? 'Disk/driver ini tidak melaporkan reliability counter ke Windows.' : 'Jalankan aplikasi sebagai Administrator untuk membaca jam pakai, keausan SSD, dan error disk.'}`) + '<div class="mt"></div>' : ''}
      <div class="stack">
        ${internal.map((d) => {
          const hp = diskHealthPct(d);
          const hs = /unhealthy/i.test(d.health) ? 'bad' : /warning/i.test(d.health) ? 'warn' : 'ok';
          const gst = hp == null ? hs : hp >= 80 ? 'ok' : hp >= 50 ? 'warn' : 'bad';
          const pred = (st.predict || []).find((p) => p.predictFailure);
          return `<section class="panel glow">
            <div class="grid" style="grid-template-columns: 180px 1fr; gap: 24px; align-items:center">
              <div style="text-align:center">
                ${gauge(hp ?? (hs === 'ok' ? 100 : hs === 'warn' ? 55 : 15), { size: 160, stroke: 11, status: gst, text: hp != null ? `${hp}%` : d.health.toUpperCase(), label: hp != null ? 'sisa umur' : 'status windows', fontSize: hp != null ? 34 : 16 })}
              </div>
              <div>
                <div class="row" style="margin-bottom:10px">
                  <div style="font-family:var(--font-display);font-size:18px;font-weight:700;letter-spacing:.04em">${esc(d.name)}</div>
                  ${tag('cyan', d.bus)} ${d.media !== 'Unspecified' ? tag('cyan', d.media) : ''} ${tag(hs, d.health)} ${pred ? tag('bad', 'SMART: prediksi gagal') : ''}
                </div>
                <div class="grid g4">
                  <div class="stat"><div class="k">Kapasitas</div><div class="v">${fmt.gb(d.sizeGB)}</div></div>
                  <div class="stat"><div class="k">Jam menyala</div><div class="v">${d.powerOnHours != null ? fmt.num(d.powerOnHours) : '—'}<small>jam</small></div><div class="s">${d.powerOnHours != null ? fmt.hours(d.powerOnHours).replace(/^.*\(/, '(') : ''}</div></div>
                  <div class="stat"><div class="k">Suhu</div><div class="v ${d.tempC > 65 ? 'c-warn' : ''}">${d.tempC ?? '—'}<small>°C</small></div><div class="s">${d.tempMaxC ? `maks ${d.tempMaxC}°C` : ''}</div></div>
                  <div class="stat"><div class="k">Error</div><div class="v ${(d.readErrors || 0) + (d.writeErrors || 0) > 0 ? 'c-bad' : ''}">${d.readErrors == null ? '—' : (d.readErrors || 0) + (d.writeErrors || 0)}</div><div class="s">baca + tulis</div></div>
                </div>
                <div class="mt-s">${kv([
                  ['Serial', val(d.serial)],
                  ['Firmware', val(d.firmware)],
                  ['Keausan (wear)', d.wear != null ? `${d.wear}%` : '<span class="muted">Tidak dilaporkan</span>'],
                  /hdd/i.test(d.media) ? ['Start/stop · load cycle', `${d.startStop ?? '—'} · ${d.loadUnload ?? '—'}`] : null,
                ])}</div>
              </div>
            </div>
          </section>`;
        }).join('')}
        ${external.length ? panel('Disk eksternal (tidak dinilai)', external.map((d) => `<div class="row">${icon('external')} ${esc(d.name)} ${tag('muted', d.bus)} <span class="mono small">${fmt.gb(d.sizeGB)}</span></div>`).join(''), { sub: 'kemungkinan flashdisk aplikasi ini' }) : ''}
      </div>

      <div class="grid g2 mt">
        ${panel('Partisi', `<div class="stack" style="gap:12px">${(st.volumes || []).filter((v) => v.type !== 'Removable' && v.sizeGB > 1).map((v) => {
          const used = v.sizeGB - v.freeGB;
          const pct = (used / v.sizeGB) * 100;
          return `<div><div class="row small"><b class="mono">${esc(v.letter)}:</b><span class="dim">${esc(v.label || 'Local Disk')}</span><span class="muted mono">${esc(v.fs)}</span><span class="spacer"></span><span class="mono">${fmt.num(v.freeGB, 1)} GB kosong / ${fmt.num(v.sizeGB, 1)} GB</span></div>${meter(pct, pct > 90 ? 'bad' : pct > 75 ? 'warn' : '')}</div>`;
        }).join('')}</div>`)}
        ${panel('Tes kecepatan', `
          <div class="row">
            <select class="input" id="drv">${(st.volumes || []).filter((v) => v.type === 'Fixed').map((v) => `<option value="${esc(v.letter)}" ${v.letter === 'C' ? 'selected' : ''}>${esc(v.letter)}: ${esc(v.label || '')}</option>`).join('')}</select>
            <button class="btn primary" data-act="bench" ${running || !isAdmin ? 'disabled' : ''}>${running ? '<span class="loader"></span> Menguji…' : `${icon('play')} Mulai tes`}</button>
            ${running && progress ? `<span class="small dim mono">${progress.step + 1}/${progress.total} · ${esc(progress.label)}</span>` : ''}
          </div>
          ${!isAdmin ? `<div class="mt-s">${notice('Tes kecepatan memakai WinSAT dan butuh hak Administrator.')}</div>` : ''}
          ${bench ? `<div class="grid g3 mt">
            <div class="stat"><div class="k">Seq. read</div><div class="v c-cyan">${fmt.num(bench.seqRead)}<small>MB/s</small></div></div>
            <div class="stat"><div class="k">Seq. write</div><div class="v c-cyan">${fmt.num(bench.seqWrite)}<small>MB/s</small></div></div>
            <div class="stat"><div class="k">Random 4K</div><div class="v c-cyan">${fmt.num(bench.rand4kRead)}<small>MB/s</small></div></div>
          </div>
          <div class="mt-s stack" style="gap:6px">${REF.map(([n, v]) => `<div class="row small"><span class="mono muted" style="width:90px">${n}</span><div style="flex:1">${meter((v / 7000) * 100)}</div><span class="mono muted" style="width:70px;text-align:right">~${v}</span></div>`).join('')}
            <div class="row small"><span class="mono c-cyan" style="width:90px">DISK INI</span><div style="flex:1">${meter((bench.seqRead / 7000) * 100, 'ok')}</div><span class="mono c-cyan" style="width:70px;text-align:right">${Math.round(bench.seqRead)}</span></div>
          </div>` : '<p class="small muted">Mengukur kecepatan baca/tulis tanpa cache Windows (~30–60 detik). Kecepatan jauh di bawah referensi bisa menandakan SSD palsu, kabel/port lemah, atau disk hampir rusak.</p>'}
        `)}
      </div>`;
    }
    root.innerHTML = viewHeader(3, 'Data sistem', 'Penyimpanan', 'Kesehatan disk dari SMART / reliability counter Windows. Disk USB (termasuk flashdisk aplikasi ini) tidak ikut dinilai.') + body;
  };

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act="bench"]');
    if (!b || running) return;
    running = true;
    progress = null;
    draw();
    const letter = root.querySelector('#drv')?.value || 'C';
    const r = await window.api.diskBench(letter);
    running = false;
    if (r.ok) {
      setTest('disk', { status: 'pass', data: r });
      toast(`Tes disk ${letter}: selesai`, 'ok');
    } else {
      toast(`Tes disk gagal: ${r.error}`, 'bad');
      draw();
    }
  });

  draw();
  const off = subscribe(draw);
  return { destroy() { off(); offProg(); } };
}
