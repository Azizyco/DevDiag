// CPU stress test using one worker thread per logical core.
// Workers report finished work-chunks through a SharedArrayBuffer so the main
// thread can measure throughput per second: a falling score under constant load
// is a direct sign of thermal/power throttling, independent of sensor support.
const { Worker } = require('worker_threads');
const os = require('os');

const WORKER_SRC = `
const { workerData } = require('worker_threads');
const flag = new Int32Array(workerData.flag);
const counter = new Int32Array(workerData.counter);
const idx = workerData.idx;
let acc = 1.000001;
while (Atomics.load(flag, 0) === 0) {
  for (let i = 1; i < 250000; i++) {
    acc = Math.sqrt(acc * 1.0000001 + i) * Math.sin(i) + Math.cos(acc);
  }
  if (acc === 42.4242) counter[idx] = -1; // keep the JIT from removing the loop
  Atomics.add(counter, idx, 1);
}
`;

let session = null;

function start({ seconds, threads }, onTick, onDone) {
  stop();
  const n = Math.max(1, Math.min(threads || os.cpus().length, 128));
  const flag = new SharedArrayBuffer(4);
  const counter = new SharedArrayBuffer(4 * n);
  const flagArr = new Int32Array(flag);
  const countArr = new Int32Array(counter);
  const workers = [];
  for (let i = 0; i < n; i++) {
    workers.push(new Worker(WORKER_SRC, { eval: true, workerData: { flag, counter, idx: i } }));
  }
  const startedAt = Date.now();
  let lastTotal = 0;
  let lastTime = startedAt;
  const tick = setInterval(() => {
    const now = Date.now();
    let total = 0;
    for (let i = 0; i < n; i++) total += Atomics.load(countArr, i);
    const rate = ((total - lastTotal) * 1000) / (now - lastTime);
    lastTotal = total;
    lastTime = now;
    const elapsed = (now - startedAt) / 1000;
    onTick({ elapsed, score: Math.round(rate * 10), threads: n });
    if (elapsed >= seconds) finish('selesai');
  }, 1000);

  const finish = (reason) => {
    if (!session) return;
    clearInterval(tick);
    Atomics.store(flagArr, 0, 1);
    setTimeout(() => workers.forEach((w) => w.terminate()), 500);
    session = null;
    onDone && onDone({ reason });
  };
  session = { finish };
  return { threads: n };
}

function stop(reason = 'dihentikan') {
  if (session) session.finish(reason);
}

module.exports = { start, stop };
