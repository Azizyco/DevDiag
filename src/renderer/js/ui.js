// Small UI toolkit: escaping, formatting, icons, gauges and shared widgets.
import { state, setTest, subscribe } from './store.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Show value or a muted dash. */
export const val = (v, suffix = '') =>
  v === null || v === undefined || v === '' || Number.isNaN(v) ? '<span class="muted">—</span>' : esc(v) + (suffix ? ` ${esc(suffix)}` : '');

export const fmt = {
  num: (n, d = 0) => (n === null || n === undefined || Number.isNaN(+n) ? '—' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })),
  gb: (n) => (n == null ? '—' : n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)} TB` : `${Math.round(n)} GB`),
  mhz: (n) => (n == null ? '—' : n >= 1000 ? `${(n / 1000).toFixed(2)} GHz` : `${n} MHz`),
  date: (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  },
  dateTime: (d = new Date()) => d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  hours: (h) => {
    if (h == null) return '—';
    const days = h / 24;
    if (days < 60) return `${fmt.num(h)} jam`;
    const yrs = days / 365;
    return `${fmt.num(h)} jam (~${yrs >= 1 ? yrs.toFixed(1) + ' thn' : Math.round(days / 30) + ' bln'})`;
  },
  ago: (iso) => {
    if (!iso) return '';
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days < 1) return 'hari ini';
    if (days < 60) return `${days} hari lalu`;
    if (days < 730) return `${Math.round(days / 30)} bulan lalu`;
    return `${(days / 365).toFixed(1)} tahun lalu`;
  },
};

// ---------------------------------------------------------------------------
// Icons (24px stroke icons)
// ---------------------------------------------------------------------------
const P = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  chip: '<rect x="5" y="5" width="14" height="14" rx="1"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="1"/><path d="M22 11v2"/><path d="M6 10v4M9.5 10v4M13 10v4"/>',
  disk: '<rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/><path d="M17 17h.01"/>',
  display: '<rect x="2" y="3" width="20" height="14" rx="1"/><path d="M8 21h8M12 17v4"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="1"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  pointer: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 15h16M12 15v6"/>',
  audio: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  camera: '<path d="M23 7l-7 5 7 5z"/><rect x="1" y="5" width="15" height="14" rx="1"/>',
  ports: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
  flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 2-5s0 3 2 4c0-5 2-7 2-11z"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
  report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  x: '<circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.7 4.4A9 9 0 0 0 20.5 15"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="1"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="1"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 20h.01"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/>',
  cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/>',
  memory: '<path d="M6 19v-3M10 19v-3M14 19v-3M18 19v-3M8 11V9M16 11V9M12 11V9"/><path d="M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1.1a2 2 0 0 0 0 3.8V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5.1a2 2 0 0 0 0-3.8z"/>',
  gpu: '<rect x="2" y="6" width="20" height="12" rx="1"/><circle cx="9" cy="12" r="3"/><path d="M15 10h4M15 14h4"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
  camera2: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
};
export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${P[name] || P.info}</svg>`;
}

export const STATUS_COLOR = { ok: 'var(--ok)', pass: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)', fail: 'var(--bad)', info: 'var(--info)', null: 'var(--muted)' };
export const STATUS_TEXT = { ok: 'Baik', pass: 'Lulus', warn: 'Catatan', bad: 'Bermasalah', fail: 'Gagal', info: 'Info', na: 'Tidak ada' };

export function tag(status, text) {
  const cls = { pass: 'ok', fail: 'bad', na: 'muted' }[status] || status || 'muted';
  return `<span class="tag ${cls}">${esc(text ?? STATUS_TEXT[status] ?? 'Belum dites')}</span>`;
}

let gid = 0;
/** Circular gauge (SVG string). value 0-100 or null. */
export function gauge(value, { size = 120, stroke = 9, label = '', text, status, decor = false, fontSize } = {}) {
  const id = `gg${++gid}`;
  const r = (size - stroke) / 2 - (decor ? 10 : 0);
  const c = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  const col = status ? STATUS_COLOR[status] : v >= 80 ? 'var(--ok)' : v >= 60 ? 'var(--warn)' : 'var(--bad)';
  const display = text ?? (value == null ? '—' : Math.round(v));
  const cx = size / 2;
  const deco = decor
    ? `<circle class="spin-slow" cx="${cx}" cy="${cx}" r="${size / 2 - 3}" fill="none" stroke="var(--cyan)" stroke-opacity=".35" stroke-width="1" stroke-dasharray="2 6"/>
       <circle class="spin-rev" cx="${cx}" cy="${cx}" r="${size / 2 - 7}" fill="none" stroke="var(--magenta)" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="40 30 4 30"/>`
    : '';
  return `<div class="gauge" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs><filter id="${id}"><feGaussianBlur stdDeviation="2.5"/></filter></defs>
      ${deco}
      <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="rgba(0,229,255,.08)" stroke-width="${stroke}"/>
      ${value == null ? '' : `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${col}" stroke-width="${stroke}" stroke-dasharray="${(c * v) / 100} ${c}" transform="rotate(-90 ${cx} ${cx})" filter="url(#${id})" opacity=".7"/>
      <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${col}" stroke-width="${stroke - 3}" stroke-dasharray="${(c * v) / 100} ${c}" transform="rotate(-90 ${cx} ${cx})"/>`}
    </svg>
    <div class="g-center"><div><div class="g-val" style="font-size:${fontSize || size * 0.26}px;color:${value == null ? 'var(--muted)' : col}">${display}</div>${label ? `<div class="g-lbl">${esc(label)}</div>` : ''}</div></div>
  </div>`;
}

export function meter(pct, status = '', ticks = false) {
  const p = Math.max(0, Math.min(100, pct || 0));
  return `<div class="meter ${status} ${ticks ? 'seg-ticks' : ''}"><i style="width:${p}%"></i></div>`;
}

export function kv(rows) {
  return `<div class="kv">${rows
    .filter(Boolean)
    .map(([k, v]) => `<div class="k">${esc(k)}</div><div class="v">${v}</div>`)
    .join('')}</div>`;
}

export function viewHeader(num, eyebrow, title, desc, actions = '') {
  return `<div class="vh"><div><div class="eyebrow">MODUL ${String(num).padStart(2, '0')} // ${esc(eyebrow)}</div><h1>${esc(title)}</h1>${desc ? `<p>${desc}</p>` : ''}</div><div class="vh-actions">${actions}</div></div>`;
}

export function panel(title, body, { sub = '', actions = '', cls = '' } = {}) {
  return `<section class="panel ${cls}"><div class="ph"><h3>${esc(title)}</h3><div class="row">${sub ? `<span class="sub">${sub}</span>` : ''}${actions}</div></div>${body}</section>`;
}

export function flagList(flags) {
  if (!flags.length) return `<div class="flag ok">${icon('check')}<div><div class="t">Tidak ada temuan</div><div class="d">Belum ada indikasi masalah dari data yang terkumpul.</div></div></div>`;
  const ic = { bad: 'x', warn: 'alert', info: 'info', ok: 'check' };
  return `<div class="flags">${flags
    .map((f) => `<div class="flag ${f.level}">${icon(ic[f.level])}<div><div class="t">${esc(f.title)}</div>${f.detail ? `<div class="d">${esc(f.detail)}</div>` : ''}</div></div>`)
    .join('')}</div>`;
}

export function notice(html, type = '') {
  return `<div class="notice ${type}">${icon(type === 'info' ? 'info' : 'alert')}<div>${html}</div></div>`;
}

export function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toast').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, 3200);
  setTimeout(() => el.remove(), 3600);
}

/**
 * Pass / note / fail control bound to state.tests[key].
 * Returns a cleanup function.
 */
export function mountResult(container, key, label = 'Hasil tes') {
  const opts = [['pass', 'Lulus'], ['warn', 'Ada catatan'], ['fail', 'Gagal']];
  const draw = () => {
    const t = state.tests[key] || {};
    const focused = document.activeElement && document.activeElement.dataset.note === key;
    if (focused) return;
    container.innerHTML = `<div class="result">
      <span class="lbl">${esc(label)}</span>
      <div class="seg">${opts.map(([v, l]) => `<button data-v="${v}" class="${v} ${t.status === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <input data-note="${key}" placeholder="Catatan (opsional)…" value="${esc(t.note || '')}">
    </div>`;
  };
  draw();
  container.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    const cur = state.tests[key]?.status;
    setTest(key, { status: cur === b.dataset.v ? null : b.dataset.v });
  });
  container.addEventListener('input', (e) => {
    if (e.target.dataset.note === key) setTest(key, { note: e.target.value }, true);
  });
  return subscribe(draw);
}

// ---------------------------------------------------------------------------
// Neon line chart on canvas
// ---------------------------------------------------------------------------
export class LineChart {
  constructor(canvas, { color = '#00e5ff', min = 0, max = null, points = 120 } = {}) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.color = color;
    this.min = min;
    this.max = max;
    this.points = points;
    this.data = [];
    this.marker = null;
  }
  push(v) {
    this.data.push(v);
    if (this.data.length > this.points) this.data.shift();
    this.draw();
  }
  reset() { this.data = []; this.draw(); }
  draw() {
    const { c, ctx } = this;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,229,255,.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, (h * i) / 4); ctx.lineTo(w, (h * i) / 4); ctx.stroke(); }
    const vals = this.data.filter((v) => v != null);
    if (vals.length < 2) return;
    const max = this.max ?? Math.max(...vals) * 1.15;
    const min = this.min ?? Math.min(...vals) * 0.85;
    const range = max - min || 1;
    const step = w / (this.points - 1);
    const pad = 26;
    const y = (v) => pad + (h - pad - 6) * (1 - (v - min) / range);
    ctx.beginPath();
    let started = false;
    this.data.forEach((v, i) => {
      if (v == null) return;
      const x = i * step;
      started ? ctx.lineTo(x, y(v)) : ctx.moveTo(x, y(v));
      started = true;
    });
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineTo((this.data.length - 1) * step, h);
    ctx.lineTo(0, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, this.color + '40');
    g.addColorStop(1, this.color + '00');
    ctx.fillStyle = g;
    ctx.fill();
    if (this.marker != null) {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(255,59,92,.6)';
      ctx.beginPath(); ctx.moveTo(0, y(this.marker)); ctx.lineTo(w, y(this.marker)); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
