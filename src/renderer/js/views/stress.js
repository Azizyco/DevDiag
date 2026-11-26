import { state, setTest, acquireMonitor } from '../store.js';
import { esc, icon, panel, viewHeader, notice, toast, LineChart, tag, fmt } from '../ui.js';

const TEMP_LIMIT = 95;

const FRAG = `
precision highp float;
uniform vec2 r; uniform float t;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float map(vec3 p){
  p.xz *= rot(t*.35); p.xy *= rot(t*.21);
  float s = 1.0;
  for (int j = 0; j < 8; j++) {
    p = abs(p) - vec3(.55, .8, .45);
    float k = 1.45 / clamp(dot(p, p), .25, 1.1);
    p *= k; s *= k;
  }
  return (length(p) - .9) / s;
}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - r) / r.y;
  vec3 ro = vec3(0., 0., -3.2 + .4 * sin(t * .5)), rd = normalize(vec3(uv, 1.6));
  float d = 0.; float g = 0.;
  for (int i = 0; i < 140; i++) {
    float h = map(ro + rd * d);
    g += .012 / (.02 + abs(h));
    if (h < .0008 || d > 9.) break;
    d += h * .8;
  }
  vec3 col = mix(vec3(0., .9, 1.), vec3(1., .17, .84), .5 + .5 * sin(d * 1.3 + t)) * g * .09;
  col += vec3(.02, .03, .06);
  gl_FragColor = vec4(pow(col, vec3(.85)), 1.);
}`;

function startGpu(canvas, onFps, onLost) {
  const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) { onLost('WebGL tidak tersedia'); return () => {}; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(prog, 'r');
  const uT = gl.getUniformLocation(prog, 't');
  let raf, frames = 0, last = performance.now(), stopped = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!stopped) onLost('Context WebGL hilang (driver GPU reset)'); }, { once: true });
  const loop = (now) => {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth * dpr, h = canvas.clientHeight * dpr;
    if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uR, w, h);
    gl.uniform1f(uT, now / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    frames++;
    if (now - last >= 1000) { onFps((frames * 1000) / (now - last)); frames = 0; last = now; }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => { stopped = true; cancelAnimationFrame(raf); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}

export default function stress(root) {
  let seconds = 180;
  let withGpu = true;
  let running = false;
  let scores = [];
  let samples = [];
  let fpsList = [];
  let stopGpu = null;
  let releaseMon = null;
  let aborted = false;
  let gpuError = null;
  const offs = [];
  const cpu = state.scan.cpu?.data;

  root.innerHTML = `
    ${viewHeader(9, 'Performa', 'Stress Test', 'Membebani semua core CPU (dan GPU) lalu memantau skor, frekuensi & suhu. Skor yang turun saat beban konstan = <b>thermal throttling</b> — tanda pasta termal kering, kipas lemah atau heatsink berdebu.')}
    <section class="panel glow">
      <div class="row">
        <span class="small muted mono">DURASI</span>
        <div class="seg" id="dur">${[[60, '1 menit'], [180, '3 menit'], [300, '5 menit']].map(([v, l]) => `<button data-dur="${v}" class="${v === seconds ? 'on pass' : ''}">${l}</button>`).join('')}</div>
        <label class="row small" style="margin-left:12px;cursor:pointer"><input type="checkbox" id="gpuChk" ${withGpu ? 'checked' : ''}> Sertakan GPU (WebGL)</label>
        <span class="spacer"></span>
        <span class="small dim mono" id="threads">${cpu ? `${cpu.threads} thread · ${esc(cpu.name)}` : ''}</span>
        <button class="btn primary lg" id="startBtn">${icon('play')} Mulai</button>
        <button class="btn danger lg" id="stopBtn" hidden>${icon('stop')} Hentikan</button>
      </div>
      <div class="mt-s small muted">Colokkan charger selama tes. Tes otomatis berhenti jika suhu sensor mencapai ${TEMP_LIMIT}°C.</div>
    </section>

    <div class="grid g4 mt">
      <section class="panel flat stat"><div class="k">Skor CPU kini</div><div class="v c-cyan" id="sNow">—</div><div class="s" id="sBase">awal —</div></section>
      <section class="panel flat stat"><div class="k">Perubahan</div><div class="v" id="sDrop">—</div><div class="s">vs 5 detik pertama</div></section>
      <section class="panel flat stat"><div class="k">Frekuensi</div><div class="v" id="sMhz">—</div><div class="s" id="sBaseMhz">base ${cpu?.baseClockMHz ? fmt.mhz(cpu.baseClockMHz) : '—'}</div></section>
      <section class="panel flat stat"><div class="k">Suhu maks (ACPI)</div><div class="v" id="sTemp">—</div><div class="s" id="sLeft">siap</div></section>
    </div>
    <div id="throttle" class="mt" hidden><div class="throttle-banner">⚠ THERMAL THROTTLING TERDETEKSI</div></div>

    <div class="grid g2 mt">
      <div class="chart"><span class="c-title">Skor CPU (throughput)</span><span class="c-val c-cyan" id="cScore"></span><canvas id="chScore"></canvas></div>
      <div class="chart"><span class="c-title">Frekuensi CPU (MHz)</span><span class="c-val" style="color:#8b5cff" id="cMhz"></span><canvas id="chMhz"></canvas></div>
      <div class="chart"><span class="c-title">Suhu sensor (°C)</span><span class="c-val" style="color:#ffb020" id="cTemp"></span><canvas id="chTemp"></canvas></div>
      <div class="chart" id="gpuBox" style="height:150px;overflow:hidden"><span class="c-title">GPU render (FPS)</span><span class="c-val c-ok" id="cFps"></span><canvas id="gpuCanvas" style="opacity:.9"></canvas></div>
    </div>
    <div id="summary" class="mt"></div>`;

  const chScore = new LineChart(root.querySelector('#chScore'), { color: '#00e5ff', min: 0, points: 300 });
  const chMhz = new LineChart(root.querySelector('#chMhz'), { color: '#8b5cff', min: 0, points: 300 });
  const chTemp = new LineChart(root.querySelector('#chTemp'), { color: '#ffb020', min: 20, max: 105, points: 300 });
  chTemp.marker = TEMP_LIMIT;
  const $ = (s) => root.querySelector(s);

  const baselineScore = () => {
    const w = scores.slice(1, 6);
    return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
  };

  const drawSummary = () => {
    const t = state.tests.stress;
    if (!t?.data) { $('#summary').innerHTML = ''; return; }
    const d = t.data;
    $('#summary').innerHTML = panel('Hasil stress test', `
      <div class="grid g4">
        <div class="stat"><div class="k">Status</div><div class="v" style="font-size:18px">${tag(t.status, t.status === 'pass' ? 'Stabil' : t.status === 'warn' ? 'Throttling ringan' : 'Throttling berat')}</div></div>
        <div class="stat"><div class="k">Skor awal → akhir</div><div class="v" style="font-size:20px">${fmt.num(d.startScore)} → ${fmt.num(d.endScore)}</div></div>
        <div class="stat"><div class="k">Penurunan</div><div class="v ${d.dropPct > 25 ? 'c-bad' : d.dropPct > 10 ? 'c-warn' : 'c-ok'}">${d.dropPct}<small>%</small></div></div>
        <div class="stat"><div class="k">Frek. rata-rata / min</div><div class="v" style="font-size:20px">${d.avgMHz ? fmt.mhz(d.avgMHz) : '—'} / ${d.minMHz ? fmt.mhz(d.minMHz) : '—'}</div></div>
      </div>
      <div class="small dim mt-s">Durasi ${d.duration} dtk · ${d.threads} thread · suhu maks ${d.maxTemp ?? '—'}°C${d.gpuFps ? ` · GPU rata-rata ${d.gpuFps} FPS` : ''}${d.aborted ? ' · <span class="c-bad">DIHENTIKAN: suhu kritis</span>' : ''}${d.gpuError ? ` · <span class="c-bad">${esc(d.gpuError)}</span>` : ''}</div>`, { sub: fmt.dateTime(new Date(t.at)) });
  };

  const finish = (reason) => {
    if (!running) return;
    running = false;
    $('#startBtn').hidden = false;
    $('#stopBtn').hidden = true;
    if (stopGpu) { stopGpu(); stopGpu = null; }
    if (releaseMon) { releaseMon(); releaseMon = null; }
    const duration = scores.length;
    if (duration < 15) {
      $('#sLeft').textContent = 'dibatalkan (terlalu singkat untuk dinilai)';
      return;
    }
    const startScore = Math.round(baselineScore());
    const tail = scores.slice(-15);
    const endScore = Math.round(tail.reduce((a, b) => a + b, 0) / tail.length);
    const dropPct = Math.max(0, Math.round(((startScore - endScore) / startScore) * 100));
    const mhz = samples.map((s) => s.mhz).filter(Boolean);
    const temps = samples.flatMap((s) => s.temps || []);
    const maxTemp = temps.length ? Math.max(...temps) : null;
    const gpuFps = fpsList.length ? Math.round(fpsList.reduce((a, b) => a + b, 0) / fpsList.length) : null;
    let status = dropPct > 25 ? 'fail' : dropPct > 10 ? 'warn' : 'pass';
    if (aborted || gpuError) status = 'fail';
    setTest('stress', {
      status,
      data: {
        duration, threads: cpu?.threads, startScore, endScore, dropPct, maxTemp, aborted, gpuError, gpuFps, reason,
        avgMHz: mhz.length ? Math.round(mhz.reduce((a, b) => a + b, 0) / mhz.length) : null,
        minMHz: mhz.length > 3 ? Math.min(...mhz.slice(3)) : null,
      },
    });
    if (withGpu) setTest('gpu', { status: gpuError ? 'fail' : 'pass', data: { fps: gpuFps } }, true);
    $('#sLeft').textContent = 'selesai';
    drawSummary();
    toast(`Stress test selesai — ${status === 'pass' ? 'stabil' : `throttling ${dropPct}%`}`, status === 'pass' ? 'ok' : 'warn');
  };

  const start = async () => {
    if (running) return;
    running = true;
    aborted = false;
    gpuError = null;
    scores = []; samples = []; fpsList = [];
    chScore.reset(); chMhz.reset(); chTemp.reset();
    $('#throttle').hidden = true;
    $('#startBtn').hidden = true;
    $('#stopBtn').hidden = false;
    $('#summary').innerHTML = '';
    releaseMon = acquireMonitor((d) => {
      if (!running) return;
      samples.push(d);
      if (d.mhz) { chMhz.push(d.mhz); $('#sMhz').innerHTML = `${fmt.num(d.mhz)}<small>MHz</small>`; $('#cMhz').textContent = d.mhz; }
      const tmax = d.temps?.length ? Math.max(...d.temps) : null;
      if (tmax != null) {
        chTemp.push(tmax);
        $('#cTemp').textContent = `${tmax}°`;
        const allMax = Math.max(...samples.flatMap((s) => s.temps || []));
        $('#sTemp').innerHTML = `<span class="${allMax >= 90 ? 'c-bad' : allMax >= 80 ? 'c-warn' : ''}">${allMax}</span><small>°C</small>`;
        if (tmax >= TEMP_LIMIT) { aborted = true; window.api.stressStop('suhu kritis'); toast(`Suhu ${tmax}°C — tes dihentikan demi keamanan`, 'bad'); }
      }
    });
    if (withGpu) {
      stopGpu = startGpu($('#gpuCanvas'), (fps) => { fpsList.push(fps); $('#cFps').textContent = `${Math.round(fps)} FPS`; }, (err) => { gpuError = err; toast(err, 'bad'); });
    }
    await window.api.stressStart({ seconds });
  };

  offs.push(window.api.onStressTick((t) => {
    if (!running) return;
    scores.push(t.score);
    chScore.push(t.score);
    const base = baselineScore();
    $('#sNow').textContent = fmt.num(t.score);
    $('#cScore').textContent = fmt.num(t.score);
    if (base && scores.length > 6) {
      const ch = Math.round(((t.score - base) / base) * 100);
      $('#sBase').textContent = `awal ${fmt.num(base)}`;
      $('#sDrop').innerHTML = `<span class="${ch < -25 ? 'c-bad' : ch < -10 ? 'c-warn' : 'c-ok'}">${ch > 0 ? '+' : ''}${ch}</span><small>%</small>`;
      const recent = scores.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, scores.length);
      $('#throttle').hidden = !(recent < base * 0.85);
      chScore.marker = base * 0.85;
    }
    const left = Math.max(0, Math.round(seconds - t.elapsed));
    $('#sLeft').textContent = `sisa ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  }));
  offs.push(window.api.onStressDone(({ reason }) => finish(reason)));

  root.addEventListener('click', (e) => {
    const d = e.target.closest('[data-dur]');
    if (d && !running) {
      seconds = +d.dataset.dur;
      root.querySelectorAll('[data-dur]').forEach((b) => b.className = +b.dataset.dur === seconds ? 'on pass' : '');
    }
  });
  $('#gpuChk').addEventListener('change', (e) => { withGpu = e.target.checked; });
  $('#startBtn').addEventListener('click', start);
  $('#stopBtn').addEventListener('click', () => window.api.stressStop('dihentikan pengguna'));

  if (!(state.scan.cpu?.data?.temps || []).length) {
    $('#summary').insertAdjacentHTML('beforebegin', `<div class="mt">${notice('Sensor suhu ACPI tidak tersedia di perangkat ini — throttling tetap terdeteksi dari penurunan skor CPU.', 'info')}</div>`);
  }
  drawSummary();

  return {
    destroy() {
      if (running) { window.api.stressStop('pindah halaman'); running = false; }
      if (stopGpu) stopGpu();
      if (releaseMon) releaseMon();
      offs.forEach((f) => f());
    },
  };
}
