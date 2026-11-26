import { state, subscribe } from '../store.js';
import { esc, icon, kv, val, fmt, tag, panel, viewHeader, toast } from '../ui.js';
import { identity, memType, PANEL_MAKERS } from '../analyze.js';

const LIC_STATUS = { 0: 'Tidak berlisensi', 1: 'Aktif (Licensed)', 2: 'Masa tenggang OOB', 3: 'Masa tenggang OOT', 4: 'Non-genuine', 5: 'Notifikasi', 6: 'Masa tenggang diperpanjang' };
const CM_CODES = { 1: 'Tidak terkonfigurasi', 3: 'Driver rusak', 10: 'Tidak bisa start', 12: 'Resource konflik', 14: 'Perlu restart', 18: 'Install ulang driver', 19: 'Registry rusak', 21: 'Sedang dihapus', 22: 'Dinonaktifkan', 24: 'Tidak ada / tidak terpasang benar', 28: 'Driver belum terpasang', 31: 'Tidak berfungsi', 39: 'Driver korup/hilang', 43: 'Perangkat melaporkan error', 48: 'Driver diblokir' };

function wifiGen(radio, has6) {
  if (radio.includes('802.11be')) return 'WiFi 7 (802.11be)';
  if (radio.includes('802.11ax')) return has6 ? 'WiFi 6E (802.11ax)' : 'WiFi 6 (802.11ax)';
  if (radio.includes('802.11ac')) return 'WiFi 5 (802.11ac)';
  if (radio.includes('802.11n')) return 'WiFi 4 (802.11n)';
  return radio.length ? radio.join(', ') : null;
}

export default function specs(root, { rescan }) {
  let displays = [];
  window.api.displays().then((d) => { displays = d; draw(); });

  const draw = () => {
    const S = (n) => state.scan[n]?.data;
    const sys = S('system'), os = S('os'), cpu = S('cpu'), mem = S('memory'), gpu = S('gpu'), net = S('network'), dev = S('devices');
    const id = identity(state);
    const pending = (n) => (state.scan[n]?.status === 'pending' ? '<div class="empty"><span class="loader"></span> memindai…</div>' : state.scan[n]?.status === 'error' ? `<div class="empty c-bad">Gagal: ${esc(state.scan[n].error)}</div>` : null);

    const idPanel = pending('system') || kv([
      ['Merek', val(id.brand)],
      ['Model', val(id.model)],
      ['Keluarga / SKU', val([sys.family, sys.sku].filter((x) => x && !/default string/i.test(x)).join(' · '))],
      ['Serial number', `${val(sys.serial)} ${id.serialGeneric ? tag(id.isLaptop ? 'warn' : 'info', 'generik') : ''}`],
      ['Motherboard', val(`${sys.boardMaker} ${sys.boardProduct}`)],
      ['BIOS', val(`${sys.biosVendor} ${sys.biosVersion}`)],
      ['Tanggal BIOS', `${fmt.date(sys.biosDate)} <span class="muted">(${fmt.ago(sys.biosDate)})</span>`],
      ['UUID', `<span class="small">${val(sys.uuid)}</span>`],
      ['Nama komputer', val(sys.computerName)],
    ]);

    const lic = os?.license || {};
    const en = os?.enrolment || {};
    const osPanel = pending('os') || kv([
      ['Sistem operasi', val(`${os.caption} ${os.displayVersion}`)],
      ['Build', val(`${os.build} · ${os.arch}`)],
      ['Tanggal instal', `${fmt.date(os.installDate)} <span class="muted">(${fmt.ago(os.installDate)})</span>`],
      ['Boot terakhir', fmt.date(os.lastBoot)],
      ['Status lisensi', lic.found ? `${lic.status === 1 ? tag('ok', LIC_STATUS[1]) : tag('warn', LIC_STATUS[lic.status] || 'Tidak diketahui')}` : tag('bad', 'Tidak ada lisensi')],
      ['Kanal lisensi', `${val(lic.channel)}${lic.partialKey ? ` <span class="muted">· key …${esc(lic.partialKey)}</span>` : ''}`],
      lic.kmsHost ? ['KMS host', val(lic.kmsHost)] : null,
      ['Lisensi OEM di BIOS', lic.oemKeyInBios ? tag('ok', 'Ada') : tag('muted', 'Tidak ada')],
      ['Pemilik terdaftar', val([os.registeredOwner, os.registeredOrg].filter(Boolean).join(' · '))],
    ]);

    const secPanel = pending('os') || kv([
      ['Azure AD / Entra', en.azureAdJoined ? tag('bad', `Terdaftar${en.tenant ? ' · ' + en.tenant : ''}`) : tag('ok', 'Tidak')],
      ['MDM (Intune dll.)', (en.mdm || []).length ? tag('bad', en.mdm.map((m) => m.provider).join(', ')) : tag('ok', 'Tidak')],
      ['Domain kantor', en.domainJoined || sys?.partOfDomain ? tag('warn', sys?.domain || 'Ya') : tag('ok', 'Tidak (Workgroup)')],
      ['BitLocker C:', [1, 3, 5].includes(os.bitlocker) ? tag('info', 'Aktif') : os.bitlocker === 2 ? tag('muted', 'Nonaktif') : val(null)],
      ['TPM', os.tpm ? tag('ok', os.tpm) : tag('warn', 'Tidak terdeteksi')],
      ['Virtualisasi CPU', cpu ? (cpu.virtualization ? tag('ok', 'Aktif') : tag('muted', 'Nonaktif di BIOS')) : val(null)],
    ]);

    const temps = (cpu?.temps || []).map((t) => t.c);
    const cpuPanel = pending('cpu') || kv([
      ['Nama', val(cpu.name)],
      ['Core / Thread', val(`${cpu.cores} core · ${cpu.threads} thread`)],
      ['Base clock', fmt.mhz(cpu.baseClockMHz || cpu.maxClockMHz)],
      ['Clock saat ini', fmt.mhz(cpu.currentMHz)],
      ['Cache L2 / L3', `${cpu.l2KB ? (cpu.l2KB / 1024).toFixed(1) + ' MB' : '—'} / ${cpu.l3KB ? (cpu.l3KB / 1024).toFixed(0) + ' MB' : '—'}`],
      ['Beban', cpu.loadPct != null ? `${cpu.loadPct}%` : '—'],
      ['Suhu (ACPI)', temps.length ? `${Math.max(...temps)}°C <span class="muted small">· sensor ACPI, akurasi tergantung vendor</span>` : '<span class="muted">Tidak tersedia</span>'],
      ['Identitas', `<span class="small">${val(cpu.caption)}</span>`],
    ]);

    let memPanel = pending('memory');
    if (!memPanel) {
      const slots = Math.max(mem.slots || 0, mem.modules.length);
      const cells = [];
      for (let i = 0; i < slots; i++) {
        const m = mem.modules[i];
        cells.push(m
          ? `<div class="slot"><div class="sz">${m.sizeGB} GB</div><div class="nm">${esc(m.slot || 'Slot ' + (i + 1))}</div><div class="small dim">${esc(memType(m) || '')} ${m.configured || m.speed || ''} MT/s</div></div>`
          : `<div class="slot empty"><div class="sz muted">KOSONG</div><div class="nm">Slot ${i + 1}</div><div class="small muted">bisa upgrade</div></div>`);
      }
      memPanel = `<div class="slots">${cells.join('')}</div>
        <div class="mt">${kv([
          ['Terpasang', `${mem.installedGB} GB ${esc(memType(mem.modules[0]) || '')}`],
          ['Terbaca Windows', `${mem.visibleGB} GB <span class="muted">(${(mem.installedGB - mem.visibleGB).toFixed(1)} GB dipakai hardware/iGPU)</span>`],
          ['Maks. didukung', mem.maxGB ? `${mem.maxGB} GB` : '—'],
          ['Mode channel', mem.modules.length >= 2 ? tag('ok', 'Dual-channel (estimasi)') : tag('warn', 'Single-channel')],
        ])}</div>
        <div class="tbl-wrap mt"><table class="tbl"><thead><tr><th>Slot</th><th>Ukuran</th><th>Merek</th><th>Part number</th><th>Speed</th></tr></thead><tbody>
        ${mem.modules.map((m) => `<tr><td class="mono">${esc(m.slot)}</td><td class="mono">${m.sizeGB} GB</td><td>${esc(m.maker || '—')}</td><td class="mono">${esc(m.part || '—')}</td><td class="mono">${m.configured || '—'}/${m.speed || '—'}</td></tr>`).join('')}
        </tbody></table></div>`;
    }

    const gpuPanel = pending('gpu') || (gpu.gpus || []).map((g) => kv([
      ['GPU', `${esc(g.name)} ${g.errorCode ? tag('bad', 'error ' + g.errorCode) : ''}`],
      ['VRAM', g.vramMB ? (g.vramMB >= 1024 ? `${(g.vramMB / 1024).toFixed(g.vramMB % 1024 ? 1 : 0)} GB` : `${g.vramMB} MB`) : '—'],
      ['Driver', `${val(g.driverVersion)} <span class="muted">· ${fmt.date(g.driverDate)}</span>`],
      g.resX ? ['Mode aktif', `${g.resX}×${g.resY} @ ${g.refresh} Hz`] : null,
    ])).join('<hr class="hr">');

    const monRows = (gpu?.monitors || []).map((m) => {
      const ed = displays.find((d) => d.internal === m.internal) || displays[0];
      return kv([
        ['Panel', `${esc(m.name || m.product)} ${m.internal ? tag('cyan', 'internal') : tag('muted', 'eksternal')}`],
        ['Produsen panel', `${esc(PANEL_MAKERS[m.maker] || m.maker || '—')} <span class="muted">(${esc(m.maker)}${esc(m.product)})</span>`],
        ['Ukuran', m.diagonalInch ? `${m.diagonalInch}" <span class="muted">(${m.widthCm}×${m.heightCm} cm)</span>` : '—'],
        ['Tahun produksi panel', m.year ? `${m.year}${m.week ? ` · minggu ${m.week}` : ''}` : '—'],
        ed ? ['Resolusi / refresh', `${ed.size.width * ed.scaleFactor}×${ed.size.height * ed.scaleFactor} @ ${Math.round(ed.hz)} Hz · skala ${Math.round(ed.scaleFactor * 100)}%`] : null,
      ]);
    }).join('<hr class="hr">');

    const netPanel = pending('network') || `${kv([
      ['WiFi', (net.adapters || []).filter((a) => a.wifi).map((a) => `${esc(a.desc)} ${tag(a.status === 'Up' ? 'ok' : 'muted', a.status)}`).join('<br>') || tag('warn', 'Tidak ada')],
      ['Standar WiFi', val(wifiGen(net.wifiRadio || [], net.wifi6GHz))],
      ['Terhubung ke', val(net.ssid)],
      ['Ethernet', (net.adapters || []).filter((a) => !a.wifi).map((a) => `${esc(a.desc)} ${tag(a.status === 'Up' ? 'ok' : 'muted', a.status === 'Up' ? a.speed : a.status)}`).join('<br>') || '<span class="muted">Tidak ada</span>'],
      ['Bluetooth', (net.bluetooth || []).map((b) => `${esc(b.name)} ${b.errorCode ? tag('bad', 'error') : ''}`).join('<br>') || tag('muted', 'Tidak terdeteksi')],
    ])}`;

    const list = (arr) => (arr || []).length ? arr.map((x) => esc(x.name)).join('<br>') : '<span class="muted">Tidak terdeteksi</span>';
    const devPanel = pending('devices') || `${kv([
      ['Kamera', list(dev.cameras)],
      ['Audio', list(dev.audio)],
      ['Sidik jari', list(dev.biometric)],
      ['Touchscreen', list(dev.touchscreen)],
      ['Card reader', list(dev.cardReader)],
      ['Thunderbolt / USB4', list(dev.thunderbolt)],
      ['Total perangkat', `${dev.totalDevices}`],
    ])}
    <div class="mt">${(dev.problems || []).length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Perangkat bermasalah</th><th>Kelas</th><th>Kode</th></tr></thead><tbody>
      ${dev.problems.map((p) => `<tr><td>${esc(p.name || p.id)}</td><td class="mono">${esc(p.class)}</td><td>${tag(p.code === 22 ? 'info' : p.code === 43 ? 'bad' : 'warn', `${p.code} · ${CM_CODES[p.code] || 'error'}`)}</td></tr>`).join('')}
      </tbody></table></div>` : `<div class="flag ok">${icon('check')}<div><div class="t">Semua perangkat normal</div><div class="d">Tidak ada perangkat error di Device Manager.</div></div></div>`}</div>`;

    root.innerHTML = `
      ${viewHeader(1, 'Data sistem', 'Spesifikasi', 'Semua data dibaca langsung dari firmware & Windows (WMI). Bandingkan dengan spesifikasi yang dijanjikan penjual.',
        `<button class="btn" data-act="copy">${icon('copy')} Salin ringkasan</button><button class="btn" data-act="rescan">${icon('refresh')} Pindai ulang</button>`)}
      <div class="grid g2">
        ${panel('Identitas perangkat', idPanel, { sub: 'SMBIOS' })}
        ${panel('Windows & lisensi', osPanel)}
        ${panel('Prosesor', cpuPanel)}
        ${panel('Kepemilikan & keamanan', secPanel, { sub: 'anti eks-kantor' })}
        <div class="span-all">${panel('Memori (RAM)', memPanel)}</div>
        ${panel('Grafis', gpuPanel)}
        ${panel('Panel layar', pending('gpu') || monRows || '<div class="empty">Tidak ada data monitor</div>', { sub: 'EDID' })}
        ${panel('Jaringan', netPanel)}
        ${panel('Perangkat & driver', devPanel)}
      </div>`;
  };

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'rescan') {
      b.disabled = true;
      toast('Memindai ulang semua modul…');
      await rescan();
      toast('Pemindaian selesai', 'ok');
    } else if (b.dataset.act === 'copy') {
      const S = (n) => state.scan[n]?.data || {};
      const id = identity(state);
      const m = S('memory');
      const lines = [
        `${id.brand} ${id.model}`, `S/N: ${S('system').serial}`, `CPU: ${S('cpu').name}`,
        `RAM: ${m.installedGB} GB ${memType(m.modules?.[0]) || ''} (${m.modules?.length}/${m.slots} slot)`,
        ...(S('storage').disks || []).map((d) => `Disk: ${d.name} ${d.sizeGB} GB ${d.bus} ${d.media}`),
        ...(S('gpu').gpus || []).map((g) => `GPU: ${g.name}`),
        `OS: ${S('os').caption} ${S('os').displayVersion}`,
      ];
      await navigator.clipboard.writeText(lines.join('\n'));
      toast('Ringkasan disalin ke clipboard', 'ok');
    }
  });

  draw();
  return { destroy: subscribe(draw) };
}
