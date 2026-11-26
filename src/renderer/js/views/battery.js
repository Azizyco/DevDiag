import { state, subscribe, setTest, acquireMonitor } from '../store.js';
import { esc, icon, kv, val, fmt, tag, panel, viewHeader, gauge, meter, mountResult, notice, toast } from '../ui.js';
import { batteryHealth, identity } from '../analyze.js';

const CHEM = { LION: 'Lithium-ion', LiP: 'Lithium-polymer', LIP: 'Lithium-polymer', PbAc: 'Lead acid', NiMH: 'NiMH', NiCd: 'NiCd' };

export default function battery(root) {
  const cleanups = [];
  let live = { level: null, charging: null, ac: null, rate: null };
  let steps = state.tests.charger?.data?.steps || { plugged: false, unplugged: false, replugged: false };

  const advance = (ac) => {
    if (ac == null) return;
    const before = JSON.stringify(steps);
    if (ac && !steps.unplugged) steps.plugged = true;
    if (!ac && steps.plugged) steps.unplugged = true;
    if (ac && steps.unplugged) steps.replugged = true;
    if (JSON.stringify(steps) !== before) {
      const done = steps.plugged && steps.unplugged && steps.replugged;
      setTest('charger', { data: { steps: { ...steps } }, ...(done ? { status: 'pass' } : {}) });
      if (done) toast('Tes charger lulus — daya terdeteksi masuk & keluar', 'ok');
    }
  };

  const draw = () => {
    const sc = state.scan.battery;
    const b = sc?.data;
    const id = identity(state);
    let body;
    if (!sc || sc.status === 'pending') body = '<div class="panel"><div class="empty"><span class="loader"></span> membaca baterai…</div></div>';
    else if (!b?.present) {
      body = `<div class="panel">${id.isLaptop
        ? notice('<b>Baterai tidak terdeteksi.</b> Pada laptop ini berarti baterai mati total, dilepas, atau konektornya bermasalah. Coba cabut charger: jika laptop langsung mati, baterai memang tidak berfungsi.')
        : notice('Perangkat ini tidak memiliki baterai (PC desktop). Modul baterai dilewati.', 'info')}</div>`;
    } else {
      const b0 = b.batteries?.[0] || {};
      const h = batteryHealth(b);
      const wear = h == null ? null : Math.round((100 - h) * 10) / 10;
      const st = h == null ? null : h >= 80 ? 'ok' : h >= 60 ? 'warn' : 'bad';
      const rateW = live.rate != null ? Math.abs(live.rate) / 1000 : null;
      body = `
      <div class="grid" style="grid-template-columns: 300px 1fr; align-items:start">
        <section class="panel glow" style="text-align:center">
          <div class="ph"><h3>Kesehatan</h3></div>
          ${gauge(h, { size: 210, stroke: 14, decor: true, status: st, text: h == null ? '—' : `${Math.round(h)}%`, label: 'kapasitas tersisa', fontSize: 44 })}
          <div class="mt">${h == null ? tag('muted', 'Data kapasitas tidak tersedia') : tag(st, st === 'ok' ? 'Sehat' : st === 'warn' ? 'Aus' : 'Perlu ganti')}</div>
        </section>
        <div class="stack">
          ${panel('Kapasitas', `
            <div class="grid g3">
              <div class="stat"><div class="k">Desain pabrik</div><div class="v">${b0.designmWh ? fmt.num(b0.designmWh / 1000, 1) : '—'}<small>Wh</small></div></div>
              <div class="stat"><div class="k">Kapasitas penuh kini</div><div class="v">${b0.fullmWh ? fmt.num(b0.fullmWh / 1000, 1) : '—'}<small>Wh</small></div></div>
              <div class="stat"><div class="k">Keausan</div><div class="v ${st ? 'c-' + st : ''}">${wear == null ? '—' : wear}<small>%</small></div></div>
            </div>
            <div class="mt-s small muted mono">DESAIN</div>${meter(100, '', true)}
            <div class="mt-s small muted mono">SEKARANG</div>${meter(h, st, true)}
          `)}
          ${panel('Detail', kv([
            ['Produsen', val(b0.manufacturer)],
            ['Kimia', val(CHEM[b0.chemistry] || b0.chemistry)],
            ['Serial baterai', val(b0.serial)],
            ['Jumlah siklus', b0.cycles != null ? `${fmt.num(b0.cycles)} ${b0.cycles > 800 ? tag('warn', 'tinggi') : ''}` : '<span class="muted">Tidak dilaporkan firmware</span>'],
            ['ID', val(b0.id)],
            b.batteries.length > 1 ? ['Jumlah baterai', `${b.batteries.length}`] : null,
          ]))}
        </div>
      </div>

      <div class="grid g2 mt">
        ${panel('Status live', `
          <div class="grid g3">
            <div class="stat"><div class="k">Level</div><div class="v">${live.level != null ? Math.round(live.level * 100) : b.live?.percent ?? '—'}<small>%</small></div></div>
            <div class="stat"><div class="k">Charger</div><div class="v ${live.ac ? 'c-ok' : 'c-warn'}" style="font-size:18px;margin-top:10px">${live.ac == null ? '—' : live.ac ? 'TERCOLOK' : 'DICABUT'}</div></div>
            <div class="stat"><div class="k">${live.ac ? 'Daya masuk' : 'Daya keluar'}</div><div class="v">${rateW != null && rateW > 0 ? fmt.num(rateW, 1) : '—'}<small>W</small></div></div>
          </div>
          <p class="small muted" style="margin:10px 0 0">Daya masuk ≈ 0 W saat tercolok padahal baterai belum penuh → charger lemah / port DC bermasalah.</p>
        `, { sub: '<span class="c-cyan">● LIVE</span>' })}
        ${panel('Tes charger', `
          <div class="chk-grid" style="grid-template-columns:1fr">
            <div class="chk ${steps.plugged ? 'on' : ''}"><i></i>1 · Colokkan charger</div>
            <div class="chk ${steps.unplugged ? 'on' : ''}"><i></i>2 · Cabut charger — laptop harus tetap menyala</div>
            <div class="chk ${steps.replugged ? 'on' : ''}"><i></i>3 · Colokkan lagi — status harus kembali mengisi</div>
          </div>
          <div id="chgResult"></div>
        `)}
      </div>`;
    }
    root.innerHTML = viewHeader(2, 'Data sistem', 'Baterai', 'Kapasitas dibaca dari laporan baterai Windows (powercfg). Kesehatan = kapasitas penuh saat ini ÷ kapasitas desain pabrik.') + body;
    if (resultOff) resultOff();
    resultOff = null;
    const rc = root.querySelector('#chgResult');
    if (rc) resultOff = mountResult(rc, 'charger', 'Hasil tes charger');
  };

  let resultOff = null;
  let alive = true;

  // live sources
  cleanups.push(acquireMonitor((d) => {
    const ac = d.ac;
    const rate = ac ? d.chargeRate : d.dischargeRate;
    if (ac !== live.ac || rate !== live.rate) { live.ac = ac ?? live.ac; live.rate = rate; advance(ac); redraw(); }
  }));
  cleanups.push(window.api.onPowerChanged(({ ac }) => { live.ac = ac; advance(ac); redraw(); }));
  if (navigator.getBattery) {
    navigator.getBattery().then((bm) => {
      const upd = () => { if (!alive) return; live.level = bm.level; live.charging = bm.charging; redraw(); };
      const chg = () => { if (!alive) return; live.ac = bm.charging; advance(bm.charging); redraw(); };
      bm.addEventListener('levelchange', upd);
      bm.addEventListener('chargingchange', chg);
      cleanups.push(() => { bm.removeEventListener('levelchange', upd); bm.removeEventListener('chargingchange', chg); });
      upd();
    });
  }
  window.api.powerState().then(({ onBattery }) => {
    if (alive && state.scan.battery?.data?.present) { live.ac = !onBattery; advance(live.ac); redraw(); }
  });

  let raf = null;
  function redraw() {
    if (raf || !alive) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      // don't wipe the note input while the user is typing
      if (!alive || document.activeElement?.dataset?.note) return;
      draw();
    });
  }

  draw();
  cleanups.push(subscribe(() => redraw()));
  return {
    destroy() {
      alive = false;
      if (resultOff) resultOff();
      cleanups.forEach((fn) => fn && fn());
    },
  };
}
