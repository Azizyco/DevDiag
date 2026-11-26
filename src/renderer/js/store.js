// Global session state + a tiny pub/sub. Everything lives in memory only;
// a report file on the flashdisk is the only thing that gets persisted.
export const state = {
  info: {},
  startedAt: new Date().toISOString(),
  scan: {},          // module name -> { status, data, error, ms }
  tests: {},         // test key -> { status: 'pass'|'warn'|'fail'|null, note, data, at }
  physical: { items: {}, stickerSerial: '', notes: '' },
  photos: [],        // data URLs captured from the webcam
  meta: { inspector: '', owner: '', price: '', notes: '' },
  live: { monitor: null },
};

const listeners = new Set();
let queued = false;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    listeners.forEach((fn) => { try { fn(state); } catch (e) { console.error(e); } });
  });
}

export function update(mutator, silent = false) {
  mutator(state);
  if (!silent) emit();
}

/** silent=true updates without re-rendering subscribers (e.g. while typing). */
export function setTest(key, patch, silent = false) {
  update((s) => { s.tests[key] = { ...(s.tests[key] || {}), ...patch, at: Date.now() }; }, silent);
}

export const scanData = (name) => state.scan[name]?.data || null;

// Reference-counted live sensor monitor shared by several views.
let monitorRefs = 0;
let offMonitor = null;
const monitorSubs = new Set();
export function acquireMonitor(cb) {
  monitorSubs.add(cb);
  if (monitorRefs++ === 0) {
    window.api.monitorStart();
    offMonitor = window.api.onMonitor((d) => {
      state.live.monitor = d;
      monitorSubs.forEach((fn) => fn(d));
    });
  }
  return () => {
    monitorSubs.delete(cb);
    if (--monitorRefs === 0) {
      window.api.monitorStop();
      offMonitor && offMonitor();
      offMonitor = null;
    }
  };
}
