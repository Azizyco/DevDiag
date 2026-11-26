import { state, setTest, update } from '../store.js';
import { esc, icon, panel, viewHeader, tag, kv, toast } from '../ui.js';

const DEFAULT_PORTS = [
  ['usbA1', 'USB-A #1'], ['usbA2', 'USB-A #2'], ['usbC1', 'USB-C #1'], ['usbC2', 'USB-C #2'],
  ['hdmi', 'HDMI / DisplayPort'], ['jack', 'Audio jack 3.5 mm'], ['sd', 'SD card reader'],
  ['lan', 'LAN / Ethernet'], ['dc', 'Port charger'],
];
const OPTS = [['ok', 'OK'], ['warn', 'Longgar'], ['bad', 'Rusak'], ['na', 'Tidak ada']];
const CLS = { USB: 'USB', DiskDrive: 'Penyimpanan', WPD: 'Perangkat portabel', HIDClass: 'HID', Mouse: 'Mouse', Keyboard: 'Keyboard', Image: 'Kamera', Camera: 'Kamera', MEDIA: 'Audio', AudioEndpoint: 'Audio', Monitor: 'Monitor', Net: 'Jaringan', Bluetooth: 'Bluetooth', Ports: 'Serial/COM' };
const NOISY = /root hub|host controller|composite device|generic usb hub|usb hub|enumerator|wan miniport|virtual/i;

export default function ports(root) {
  const saved = state.tests.ports?.data || {};
  const items = { ...(saved.items || {}) };
  const labels = { ...Object.fromEntries(DEFAULT_PORTS), ...(saved.labels || {}) };
  const order = saved.order || DEFAULT_PORTS.map((p) => p[0]);
  const events = [];
  let baseline = null;
  let baseNet = null;
  const offs = [];

  const persist = () => {
    const vals = Object.values(items).filter((v) => v && v !== 'na');
    const status = !vals.length ? null : vals.includes('bad') ? 'fail' : vals.includes('warn') ? 'warn' : 'pass';
    setTest('ports', { status, data: { items: { ...items }, labels: { ...labels }, order: [...order] } });
  };

  const net = () => state.scan.network?.data;

  root.innerHTML = `
    ${viewHeader(8, 'Tes interaktif', 'Port & Konektivitas', 'Colokkan flashdisk / mouse / headset ke setiap port satu per satu. Perangkat yang terdeteksi muncul di log secara real-time — lalu tandai status port-nya.')}
    <div class="grid g2" style="align-items:start">
      <section class="panel glow">
        <div class="ph"><h3>Checklist port</h3><span class="sub" id="portCount"></span></div>
        <div id="portList"></div>
        <div class="row mt"><input class="input" id="newPort" placeholder="Tambah port lain (mis. Thunderbolt, VGA)…" style="flex:1"><button class="btn sm" data-act="add">+ Tambah</button></div>
      </section>
      <div class="stack">
        <section class="panel">
          <div class="ph"><h3>Deteksi perangkat live</h3><span class="sub"><span class="c-cyan" id="watchState"><span class="loader"></span> memulai…</span></span></div>
          <div class="events" id="events"><div class="empty">Colokkan perangkat ke port mana saja…</div></div>
        </section>
        <section class="panel">
          <div class="ph"><h3>Nirkabel</h3><button class="btn sm ghost" data-act="rescanNet">${icon('refresh')} Pindai ulang</button></div>
          <div id="wireless"></div>
        </section>
      </div>
    </div>`;

  const listEl = root.querySelector('#portList');
  const evEl = root.querySelector('#events');

  const drawList = () => {
    listEl.innerHTML = order.map((k) => `
      <div class="pc-item">
        <div class="pc-t"><div>${esc(labels[k] || k)}</div></div>
        <div class="seg">${OPTS.map(([v, l]) => `<button data-port="${k}" data-v="${v}" class="${v} ${items[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>`).join('');
    const vals = order.map((k) => items[k]).filter(Boolean);
    root.querySelector('#portCount').textContent = `${vals.length}/${order.length} dicek`;
  };

  const drawWireless = () => {
    const n = net();
    const el = root.querySelector('#wireless');
    if (!n) { el.innerHTML = '<div class="empty"><span class="loader"></span></div>'; return; }
    const wifi = (n.adapters || []).filter((a) => a.wifi);
    el.innerHTML = kv([
      ['WiFi', wifi.length ? wifi.map((a) => `${esc(a.desc)} ${tag(a.status === 'Up' ? 'ok' : 'muted', a.status === 'Up' ? 'terhubung' : a.status)}`).join('<br>') : tag('bad', 'Tidak terdeteksi')],
      ['Jaringan', n.ssid ? `${esc(n.ssid)} ${navigator.onLine ? tag('ok', 'online') : tag('warn', 'offline')}` : '<span class="muted">Belum terhubung — sambungkan ke WiFi untuk tes</span>'],
      ['Bluetooth', (n.bluetooth || []).length ? n.bluetooth.map((b) => `${esc(b.name)} ${tag(b.errorCode ? 'bad' : 'ok', b.errorCode ? 'error' : 'OK')}`).join('<br>') : tag('muted', 'Tidak terdeteksi')],
    ]) + '<p class="small dim" style="margin-bottom:0">Tes WiFi: sambungkan ke hotspot HP lalu klik <b>Pindai ulang</b>. Tes Bluetooth: pairing dengan HP/earphone dari Settings Windows.</p>';
  };

  const addEvent = (kind, name, cls) => {
    events.unshift({ kind, name, cls, t: new Date() });
    events.length = Math.min(events.length, 40);
    evEl.innerHTML = events.map((e) => `<div class="event ${e.kind}"><span class="tm">${e.t.toLocaleTimeString('id-ID')}</span><span class="sym">${e.kind === 'add' ? '+' : e.kind === 'rem' ? '−' : '•'}</span><span>${esc(e.name)}</span>${e.cls ? tag(e.kind === 'add' ? 'ok' : e.kind === 'rem' ? 'muted' : 'info', e.cls) : ''}</div>`).join('');
  };

  // ---- live device watch
  window.api.devwatchStart();
  offs.push(() => window.api.devwatchStop());
  offs.push(window.api.onDevwatch((d) => {
    root.querySelector('#watchState').innerHTML = '● LIVE';
    const map = new Map((d.devices || []).map((x) => [x.id, x]));
    const netMap = new Map((d.net || []).map((x) => [x.name, x]));
    if (!baseline) { baseline = map; baseNet = netMap; return; }
    for (const [id, x] of map) if (!baseline.has(id) && !NOISY.test(x.name)) addEvent('add', x.name, CLS[x.cls] || x.cls);
    for (const [id, x] of baseline) if (!map.has(id) && !NOISY.test(x.name)) addEvent('rem', x.name, CLS[x.cls] || x.cls);
    for (const [n, x] of netMap) {
      const prev = baseNet.get(n);
      if (prev && prev.status !== x.status) addEvent(x.status === 'Up' ? 'add' : 'rem', `${n} → ${x.status === 'Up' ? `terhubung ${x.speed}` : 'terputus'}`, 'LAN/WiFi');
    }
    baseline = map;
    baseNet = netMap;
  }));
  offs.push(window.api.onScreenChanged(({ type, display }) => addEvent(type === 'added' ? 'add' : 'rem', `Monitor eksternal ${type === 'added' ? 'terhubung' : 'dilepas'} (${display.size.width}×${display.size.height})`, 'Display')));
  offs.push(window.api.onPowerChanged(({ ac }) => addEvent(ac ? 'add' : 'rem', ac ? 'Charger dicolok — daya masuk' : 'Charger dicabut', 'Daya')));

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-port]');
    if (b) {
      const k = b.dataset.port;
      items[k] = items[k] === b.dataset.v ? null : b.dataset.v;
      drawList();
      persist();
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'add') {
      const inp = root.querySelector('#newPort');
      const name = inp.value.trim();
      if (!name) return;
      const k = 'c' + Date.now().toString(36);
      labels[k] = name;
      order.push(k);
      inp.value = '';
      drawList();
      persist();
    }
    if (act === 'rescanNet') {
      e.target.closest('button').disabled = true;
      const r = await window.api.scan('network');
      if (r.ok) update((s) => { s.scan.network = { status: 'ok', data: r.data, ms: r.ms }; });
      drawWireless();
      e.target.closest('button').disabled = false;
      toast('Data jaringan diperbarui', 'ok');
    }
  });

  drawList();
  drawWireless();
  return { destroy() { offs.forEach((f) => f()); } };
}
