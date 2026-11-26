import { state, setTest, update } from '../store.js';
import { esc, icon, panel, viewHeader, mountResult, toast, notice } from '../ui.js';

export default function media(root) {
  const offs = [];
  let actx = null;
  let master = null;
  let playing = null;
  let micStream = null;
  let micRaf = null;
  let camStream = null;
  let recorder = null;
  let recUrl = null;
  const spk = { left: false, right: false, ...(state.tests.speaker?.data || {}) };

  const ac = () => {
    if (!actx) {
      actx = new AudioContext();
      master = actx.createGain();
      master.gain.value = 0.6;
      master.connect(actx.destination);
    }
    return actx;
  };

  root.innerHTML = `
    ${viewHeader(7, 'Tes interaktif', 'Audio & Kamera', 'Uji speaker kiri/kanan, mikrofon, dan webcam. Naikkan volume Windows ke ±70% sebelum tes speaker.')}
    <div class="grid g2">
      <section class="panel glow">
        <div class="ph"><h3>Speaker</h3><span class="sub">stereo · sweep</span></div>
        <div class="lr">
          <div class="spk" data-spk="left"><div class="nm">KIRI</div><div class="small muted mt-s">klik untuk bunyi</div></div>
          <div class="spk" data-spk="both"><div class="nm">L + R</div><div class="small muted mt-s">keduanya</div></div>
          <div class="spk" data-spk="right"><div class="nm">KANAN</div><div class="small muted mt-s">klik untuk bunyi</div></div>
        </div>
        <div class="row mt">
          <button class="btn" data-act="sweep">${icon('audio')} Sweep 60 Hz → 14 kHz</button>
          <button class="btn ghost" data-act="stopAudio">${icon('stop')} Stop</button>
          <span class="spacer"></span>
          <label class="row small muted">Volume <input type="range" min="0" max="100" value="60" id="vol"></label>
        </div>
        <p class="small dim">Sweep membantu menemukan speaker <b>pecah/kresek</b> — dengarkan getaran atau dengung di frekuensi tertentu.</p>
        <div class="chk-grid" style="grid-template-columns:1fr 1fr">
          <button class="chk ${spk.left ? 'on' : ''}" data-ok="left" style="cursor:pointer"><i></i>Speaker kiri terdengar jelas</button>
          <button class="chk ${spk.right ? 'on' : ''}" data-ok="right" style="cursor:pointer"><i></i>Speaker kanan terdengar jelas</button>
        </div>
        <div id="rSpk"></div>
      </section>

      <section class="panel">
        <div class="ph"><h3>Mikrofon</h3><span class="sub" id="micState">mati</span></div>
        <div class="row"><select class="input" id="micSel" style="flex:1"><option value="">Mikrofon default</option></select>
          <button class="btn" data-act="mic">${icon('mic')} Aktifkan</button></div>
        <div class="mt"><div class="vu" id="vu">${'<i></i>'.repeat(28)}</div></div>
        <canvas class="wave mt-s" id="wave"></canvas>
        <div class="row mt">
          <button class="btn" data-act="rec" disabled id="recBtn">${icon('play')} Rekam 5 detik</button>
          <audio id="playback" controls style="height:34px;flex:1;display:none"></audio>
        </div>
        <p class="small dim">Bicara/tepuk tangan dekat laptop. Bar harus bergerak; putar rekaman untuk cek suara jernih tanpa desis berlebihan.</p>
        <div id="rMic"></div>
      </section>
    </div>

    <section class="panel mt">
      <div class="ph"><h3>Webcam</h3><span class="sub" id="camInfo"></span></div>
      <div class="grid" style="grid-template-columns: minmax(0, 1.3fr) 1fr; align-items:start">
        <div class="video-box" id="vbox"><video id="video" autoplay muted playsinline></video><div class="vb-hud" id="hud">KAMERA MATI</div></div>
        <div class="stack">
          <div class="row"><select class="input" id="camSel" style="flex:1"><option value="">Kamera default</option></select></div>
          <div class="row"><button class="btn primary" data-act="cam">${icon('camera')} Nyalakan kamera</button>
            <button class="btn" data-act="snap" id="snapBtn" disabled>${icon('camera2')} Ambil foto</button></div>
          <p class="small dim" style="margin:0">Foto akan dilampirkan di laporan PDF — berguna sebagai bukti kondisi (misal: foto body, layar, atau serial stiker di depan kamera).</p>
          <div class="photos" id="photos"></div>
        </div>
      </div>
      <div id="rCam"></div>
    </section>`;

  offs.push(mountResult(root.querySelector('#rSpk'), 'speaker', 'Hasil speaker'));
  offs.push(mountResult(root.querySelector('#rMic'), 'mic', 'Hasil mikrofon'));
  offs.push(mountResult(root.querySelector('#rCam'), 'camera', 'Hasil webcam'));

  // ------------------------------------------------------------- speaker
  const stopAudio = () => {
    if (playing) { try { playing.stop(); } catch (_) {} playing = null; }
    root.querySelectorAll('.spk').forEach((s) => s.classList.remove('active'));
  };
  const playTone = (which) => {
    stopAudio();
    const a = ac();
    const pan = a.createStereoPanner();
    pan.pan.value = which === 'left' ? -1 : which === 'right' ? 1 : 0;
    pan.connect(master);
    const g = a.createGain();
    g.connect(pan);
    const osc = a.createOscillator();
    osc.type = 'triangle';
    osc.connect(g);
    const t0 = a.currentTime;
    // three rising beeps so it's easy to recognise
    [0, 0.45, 0.9].forEach((dt, i) => {
      osc.frequency.setValueAtTime([523, 659, 784][i], t0 + dt);
      g.gain.setValueAtTime(0, t0 + dt);
      g.gain.linearRampToValueAtTime(0.9, t0 + dt + 0.03);
      g.gain.linearRampToValueAtTime(0, t0 + dt + 0.38);
    });
    osc.start(t0);
    osc.stop(t0 + 1.4);
    playing = osc;
    root.querySelector(`[data-spk="${which}"]`)?.classList.add('active');
    osc.onended = () => { if (playing === osc) stopAudio(); };
  };
  const sweep = () => {
    stopAudio();
    const a = ac();
    const g = a.createGain();
    g.gain.value = 0.5;
    g.connect(master);
    const osc = a.createOscillator();
    osc.type = 'sine';
    osc.connect(g);
    const t0 = a.currentTime;
    osc.frequency.setValueAtTime(60, t0);
    osc.frequency.exponentialRampToValueAtTime(14000, t0 + 8);
    g.gain.setValueAtTime(0.5, t0 + 7.6);
    g.gain.linearRampToValueAtTime(0, t0 + 8);
    osc.start(t0);
    osc.stop(t0 + 8);
    playing = osc;
    root.querySelector('[data-spk="both"]')?.classList.add('active');
    osc.onended = () => { if (playing === osc) stopAudio(); };
  };
  root.querySelector('#vol').addEventListener('input', (e) => { ac(); master.gain.value = e.target.value / 100; });

  // ------------------------------------------------------------- devices
  const fillDevices = async () => {
    const list = await navigator.mediaDevices.enumerateDevices();
    const fill = (sel, kind) => {
      const cur = sel.value;
      const items = list.filter((d) => d.kind === kind);
      sel.innerHTML = items.length ? items.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || `${kind} ${i + 1}`)}</option>`).join('') : '<option value="">Tidak ada perangkat</option>';
      if (cur && items.some((d) => d.deviceId === cur)) sel.value = cur;
    };
    fill(root.querySelector('#micSel'), 'audioinput');
    fill(root.querySelector('#camSel'), 'videoinput');
  };
  fillDevices();

  // ------------------------------------------------------------- mic
  const stopMic = () => {
    cancelAnimationFrame(micRaf);
    micStream?.getTracks().forEach((t) => t.stop());
    micStream = null;
  };
  const startMic = async () => {
    stopMic();
    const id = root.querySelector('#micSel').value;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      toast('Mikrofon tidak bisa dibuka: ' + e.message, 'bad');
      root.querySelector('#micState').innerHTML = '<span class="c-bad">gagal</span>';
      return;
    }
    fillDevices();
    root.querySelector('#micState').innerHTML = '<span class="c-ok">● aktif</span>';
    root.querySelector('#recBtn').disabled = false;
    const a = ac();
    const src = a.createMediaStreamSource(micStream);
    const an = a.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const bars = [...root.querySelectorAll('#vu i')];
    const wave = root.querySelector('#wave');
    const wctx = wave.getContext('2d');
    let heard = false;
    const loop = () => {
      an.getFloatTimeDomainData(buf);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]));
      const db = 20 * Math.log10(peak || 1e-6);
      const lvl = Math.max(0, Math.min(1, (db + 60) / 60));
      const n = Math.round(lvl * bars.length);
      bars.forEach((b, i) => { b.className = i < n ? `on ${i > bars.length * 0.85 ? 'peak' : i > bars.length * 0.65 ? 'hot' : ''}` : ''; });
      if (db > -28 && !heard) { heard = true; root.querySelector('#micState').innerHTML = '<span class="c-ok">● suara terdeteksi</span>'; }
      const dpr = window.devicePixelRatio || 1;
      const w = wave.clientWidth, h = wave.clientHeight;
      if (wave.width !== w * dpr) { wave.width = w * dpr; wave.height = h * dpr; }
      wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wctx.clearRect(0, 0, w, h);
      wctx.strokeStyle = '#00e5ff'; wctx.shadowColor = '#00e5ff'; wctx.shadowBlur = 6; wctx.lineWidth = 1.5;
      wctx.beginPath();
      for (let i = 0; i < w; i++) {
        const v = buf[Math.floor((i / w) * buf.length)];
        const y = h / 2 + v * h * 0.9;
        i ? wctx.lineTo(i, y) : wctx.moveTo(i, y);
      }
      wctx.stroke();
      micRaf = requestAnimationFrame(loop);
    };
    loop();
  };
  const record = () => {
    if (!micStream || recorder) return;
    const chunks = [];
    recorder = new MediaRecorder(micStream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      if (recUrl) URL.revokeObjectURL(recUrl);
      recUrl = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      const audio = root.querySelector('#playback');
      if (audio) { audio.src = recUrl; audio.style.display = ''; audio.play().catch(() => {}); }
      recorder = null;
      const btn = root.querySelector('#recBtn');
      if (btn) btn.innerHTML = `${icon('play')} Rekam lagi`;
    };
    recorder.start();
    let left = 5;
    const btn = root.querySelector('#recBtn');
    btn.innerHTML = `<span class="loader"></span> Merekam… ${left}`;
    const iv = setInterval(() => {
      left--;
      if (left <= 0 || !recorder) { clearInterval(iv); recorder?.state === 'recording' && recorder.stop(); return; }
      btn.innerHTML = `<span class="loader"></span> Merekam… ${left}`;
    }, 1000);
  };

  // ------------------------------------------------------------- camera
  const stopCam = () => { camStream?.getTracks().forEach((t) => t.stop()); camStream = null; };
  const startCam = async () => {
    stopCam();
    const id = root.querySelector('#camSel').value;
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      toast('Kamera tidak bisa dibuka: ' + e.message, 'bad');
      root.querySelector('#hud').innerHTML = '<span class="c-bad">GAGAL MEMBUKA KAMERA</span>';
      return;
    }
    fillDevices();
    const video = root.querySelector('#video');
    video.srcObject = camStream;
    const s = camStream.getVideoTracks()[0].getSettings();
    const mp = ((s.width * s.height) / 1e6).toFixed(1);
    root.querySelector('#hud').textContent = `● LIVE · ${s.width}×${s.height} · ${Math.round(s.frameRate || 0)} FPS`;
    root.querySelector('#camInfo').textContent = `${camStream.getVideoTracks()[0].label} · ${mp} MP`;
    if (!root.querySelector('#vbox .rec')) root.querySelector('#vbox').insertAdjacentHTML('beforeend', '<div class="rec"></div>');
    root.querySelector('#snapBtn').disabled = false;
    setTest('camera', { data: { width: s.width, height: s.height, fps: s.frameRate } }, true);
  };
  const snap = () => {
    const video = root.querySelector('#video');
    if (!video.videoWidth) return;
    if (state.photos.length >= 6) { toast('Maksimal 6 foto', 'warn'); return; }
    const c = document.createElement('canvas');
    const scale = Math.min(1, 1280 / video.videoWidth);
    c.width = video.videoWidth * scale;
    c.height = video.videoHeight * scale;
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    update((s) => s.photos.push({ src: c.toDataURL('image/jpeg', 0.82), at: new Date().toISOString() }), true);
    drawPhotos();
    toast('Foto disimpan ke laporan', 'ok');
  };
  const drawPhotos = () => {
    root.querySelector('#photos').innerHTML = state.photos.map((p, i) => `<div class="ph-item"><img src="${p.src}" alt=""><button data-del="${i}" title="Hapus">×</button></div>`).join('');
  };
  drawPhotos();

  // ------------------------------------------------------------- events
  root.addEventListener('click', (e) => {
    const s = e.target.closest('[data-spk]');
    if (s) return playTone(s.dataset.spk);
    const ok = e.target.closest('[data-ok]');
    if (ok) {
      spk[ok.dataset.ok] = !spk[ok.dataset.ok];
      ok.classList.toggle('on', spk[ok.dataset.ok]);
      const patch = { data: { ...spk } };
      if (spk.left && spk.right && !state.tests.speaker?.status) patch.status = 'pass';
      setTest('speaker', patch);
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) { update((st) => st.photos.splice(+del.dataset.del, 1), true); drawPhotos(); return; }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'sweep') sweep();
    if (a === 'stopAudio') stopAudio();
    if (a === 'mic') startMic();
    if (a === 'rec') record();
    if (a === 'cam') startCam();
    if (a === 'snap') snap();
  });
  root.querySelector('#micSel').addEventListener('change', () => micStream && startMic());
  root.querySelector('#camSel').addEventListener('change', () => camStream && startCam());

  return {
    destroy() {
      offs.forEach((f) => f());
      stopAudio();
      stopMic();
      stopCam();
      if (recorder?.state === 'recording') recorder.stop();
      if (actx) actx.close();
    },
  };
}
