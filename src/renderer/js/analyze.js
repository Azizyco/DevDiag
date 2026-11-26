// Turns raw scan data + manual test results into category scores, a grade,
// and a list of red flags. Pure function of state — safe to call on every render.

const GENERIC_SERIAL = /^(|default string|to be filled by o\.?e\.?m\.?|system serial number|chassis serial number|none|n\/a|not specified|not applicable|invalid|oem|0+|1234567890?|123456789|serial number|xxxxxxxx+)$/i;
const LAPTOP_CHASSIS = [8, 9, 10, 11, 14, 30, 31, 32];

const BRANDS = [
  [/lenovo/i, 'Lenovo'], [/hewlett|^hp\b/i, 'HP'], [/asus/i, 'ASUS'], [/dell/i, 'Dell'], [/acer/i, 'Acer'],
  [/micro-star|msi/i, 'MSI'], [/apple/i, 'Apple'], [/microsoft/i, 'Microsoft'], [/gigabyte/i, 'Gigabyte'],
  [/samsung/i, 'Samsung'], [/huawei/i, 'Huawei'], [/xiaomi|timi/i, 'Xiaomi'], [/toshiba|dynabook/i, 'Dynabook/Toshiba'],
  [/fujitsu/i, 'Fujitsu'], [/panasonic/i, 'Panasonic'], [/axioo/i, 'Axioo'], [/advan/i, 'Advan'], [/infinix/i, 'Infinix'],
  [/razer/i, 'Razer'], [/lg electronics/i, 'LG'], [/sony/i, 'Sony'], [/vmware/i, 'VMware'], [/innotek|virtualbox/i, 'VirtualBox'],
];
const GENERIC_MODEL = /^(|system product name|to be filled by o\.?e\.?m\.?|default string|not applicable|all series|oem)$/i;

export const PANEL_MAKERS = {
  AUO: 'AU Optronics', BOE: 'BOE', LGD: 'LG Display', SDC: 'Samsung Display', SAM: 'Samsung', SHP: 'Sharp',
  CMN: 'Innolux', IVO: 'InfoVision', CSO: 'CSOT', TMA: 'Tianma', LEN: 'Lenovo (OEM)', APP: 'Apple', NCP: 'Nanjing CEC Panda',
  CEC: 'CEC Panda', HSD: 'HannStar', MEI: 'Panasonic', SEC: 'Samsung (Seiko Epson)', SNY: 'Sony', DEL: 'Dell', HPN: 'HP',
  ACR: 'Acer', AUS: 'ASUS', MSI: 'MSI', GSM: 'LG', BNQ: 'BenQ', PHL: 'Philips', AOC: 'AOC', VSC: 'ViewSonic', XMI: 'Xiaomi',
};

const MEM_TYPES = { 20: 'DDR', 21: 'DDR2', 24: 'DDR3', 26: 'DDR4', 27: 'LPDDR', 28: 'LPDDR2', 29: 'LPDDR3', 30: 'LPDDR4', 34: 'DDR5', 35: 'LPDDR5' };
export const memType = (m) => MEM_TYPES[m?.smbiosType] || null;

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const testScore = (st) => ({ pass: 100, warn: 70, fail: 25 }[st] ?? null);
const statusOf = (score) => (score == null ? null : score >= 80 ? 'ok' : score >= 60 ? 'warn' : 'bad');
const avg = (arr) => {
  const v = arr.filter((x) => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export function identity(s) {
  const sys = s.scan.system?.data || {};
  const bat = s.scan.battery?.data;
  const brandRaw = sys.manufacturer || '';
  const brand = (BRANDS.find(([re]) => re.test(brandRaw)) || [null, brandRaw || 'Tidak diketahui'])[1];
  let model = sys.model;
  if (brand === 'Lenovo' && sys.productVersion && !/^lenovo$/i.test(sys.productVersion)) model = `${sys.productVersion} (${sys.model})`;
  if (GENERIC_MODEL.test((model || '').trim())) model = sys.boardProduct || sys.productName || 'Model tidak diketahui';
  const chassis = sys.chassisTypes || [];
  const isLaptop = chassis.some((c) => LAPTOP_CHASSIS.includes(c)) || Boolean(bat?.present) || sys.pcSystemType === 2;
  const serial = sys.serial || '';
  return {
    brand,
    model: model || '—',
    serial,
    serialGeneric: GENERIC_SERIAL.test(serial.trim()),
    isLaptop,
    isVM: /vmware|virtualbox|qemu|virtual machine|hyper-v/i.test(`${brandRaw} ${sys.model}`),
  };
}

export function batteryHealth(b) {
  const bat = b?.batteries?.[0];
  if (!bat || !bat.designmWh || !bat.fullmWh) return null;
  return clamp(Math.round((bat.fullmWh / bat.designmWh) * 1000) / 10, 0, 100);
}

// Internal disks only, fastest class first (NVMe > SSD > HDD) so the system drive leads.
export function internalDisks(st) {
  const rank = (d) => (/nvme/i.test(d.bus) ? 0 : /ssd/i.test(d.media) ? 1 : /hdd/i.test(d.media) ? 3 : 2);
  return (st?.disks || []).filter((d) => !/usb|sd|mmc|file backed|virtual/i.test(d.bus || '')).sort((a, b) => rank(a) - rank(b));
}

export function diskHealthPct(d) {
  if (d.wear != null) return clamp(100 - d.wear);
  return null;
}

function cat(id, label, view, weight) {
  return { id, label, view, weight, score: null, status: null, summary: 'Belum dites', na: false, pending: false };
}

export function analyze(s) {
  const id = identity(s);
  const sc = (n) => s.scan[n]?.data || null;
  const t = s.tests;
  const flags = [];
  const flag = (level, title, detail = '', critical = false) => flags.push({ level, title, detail, critical });

  const sys = sc('system');
  const os = sc('os');
  const cpu = sc('cpu');
  const mem = sc('memory');
  const st = sc('storage');
  const bat = sc('battery');
  const gpu = sc('gpu');
  const net = sc('network');
  const dev = sc('devices');

  // ---------------------------------------------------------------- battery
  const cBat = cat('battery', 'Baterai', 'battery', 15);
  if (!s.scan.battery || s.scan.battery.status === 'pending') cBat.pending = true;
  else if (!bat?.present) {
    if (id.isLaptop) {
      cBat.score = 10; cBat.summary = 'Baterai tidak terdeteksi';
      flag('bad', 'Baterai tidak terdeteksi', 'Laptop tanpa baterai terbaca — baterai mati total, dilepas, atau konektor rusak.', true);
    } else { cBat.na = true; cBat.summary = 'Tidak ada (PC desktop)'; }
  } else {
    const health = batteryHealth(bat);
    const b0 = bat.batteries?.[0] || {};
    let score = health == null ? null : clamp(100 - Math.max(0, 95 - health) * 2.2);
    if (score != null && b0.cycles > 1000) score -= 10;
    const ch = t.charger?.status;
    if (ch === 'fail') score = Math.min(score ?? 30, 30);
    else if (ch === 'warn' && score != null) score -= 10;
    cBat.score = score == null ? testScore(ch) : clamp(score);
    cBat.summary = health == null ? 'Kapasitas tidak terbaca' : `Kesehatan ${health}%${b0.cycles != null ? ` · ${b0.cycles} siklus` : ''}`;
    if (health != null && health < 50) flag('bad', `Kesehatan baterai ${health}%`, 'Kapasitas tinggal kurang dari setengah. Hitung biaya ganti baterai saat nego.', true);
    else if (health != null && health < 70) flag('warn', `Kesehatan baterai ${health}%`, 'Baterai sudah aus cukup banyak. Daya tahan jauh berkurang dari kondisi baru.');
    else if (health != null && health < 80) flag('info', `Kesehatan baterai ${health}%`, 'Keausan wajar untuk laptop bekas.');
    if (b0.cycles > 800) flag('warn', `Siklus baterai tinggi (${b0.cycles})`, 'Kebanyakan baterai laptop dirancang untuk 300–1000 siklus.');
    if (ch === 'fail') flag('bad', 'Pengisian daya bermasalah', t.charger?.note || 'Charger / port charging gagal dites.', true);
  }

  // ---------------------------------------------------------------- storage
  const cSto = cat('storage', 'Penyimpanan', 'storage', 15);
  if (!st) cSto.pending = !s.scan.storage || s.scan.storage.status === 'pending';
  else {
    const disks = internalDisks(st);
    const scores = [];
    disks.forEach((d) => {
      let sc2 = 100;
      const label = `${d.name} (${d.sizeGB} GB)`;
      if (/unhealthy/i.test(d.health)) { sc2 = 15; flag('bad', `Disk rusak: ${label}`, 'Windows melaporkan status Unhealthy. Data berisiko hilang.', true); }
      else if (/warning/i.test(d.health)) { sc2 = 50; flag('warn', `Peringatan disk: ${label}`, 'Windows melaporkan status Warning pada disk ini.'); }
      const hp = diskHealthPct(d);
      if (hp != null) {
        sc2 = Math.min(sc2, hp);
        if (hp < 50) flag('bad', `SSD aus ${100 - hp}%: ${label}`, 'Sisa umur tulis SSD sudah rendah.', true);
        else if (hp < 80) flag('warn', `SSD aus ${100 - hp}%: ${label}`, 'Pemakaian tulis cukup tinggi.');
      }
      if ((d.readErrors || 0) + (d.writeErrors || 0) > 0) { sc2 -= 30; flag('bad', `Error baca/tulis pada ${d.name}`, `${d.readErrors || 0} error baca, ${d.writeErrors || 0} error tulis yang tidak terkoreksi.`, true); }
      if (d.powerOnHours > 25000) { sc2 -= 10; flag('warn', `Disk sudah menyala ${Math.round(d.powerOnHours).toLocaleString('id-ID')} jam`, 'Pemakaian sangat lama (> 25.000 jam).'); }
      if (d.tempC > 65) flag('warn', `Suhu disk tinggi (${d.tempC}°C)`, d.name);
      if (/hdd/i.test(d.media)) flag('info', `Menggunakan HDD: ${d.name}`, 'HDD jauh lebih lambat dari SSD. Pertimbangkan biaya upgrade ke SSD.');
      scores.push(clamp(sc2));
    });
    if ((st.predict || []).some((p) => p.predictFailure)) { scores.push(10); flag('bad', 'SMART memprediksi kegagalan disk', 'Firmware disk melaporkan bahwa disk akan segera rusak.', true); }
    const bench = t.disk?.data;
    if (bench?.seqRead != null) {
      const isSsd = disks.some((d) => /ssd/i.test(d.media) || /nvme/i.test(d.bus));
      if (isSsd && bench.seqRead < 200) { scores.push(60); flag('warn', `Kecepatan baca rendah (${Math.round(bench.seqRead)} MB/s)`, 'Untuk SSD, ini di bawah normal. Cek apakah SSD palsu / DRAM-less yang sudah penuh.'); }
    }
    const anyRel = disks.some((d) => d.reliability);
    cSto.score = scores.length ? Math.min(...scores) : null;
    const main = disks[0];
    cSto.summary = main ? `${main.bus} ${main.media !== 'Unspecified' ? main.media : ''} ${main.sizeGB} GB · ${anyRel ? (diskHealthPct(main) != null ? `sehat ${diskHealthPct(main)}%` : main.health) : main.health}` : 'Tidak ada disk internal';
    if (!disks.length) { cSto.score = 10; flag('bad', 'Tidak ada disk internal terdeteksi'); }
  }

  // ---------------------------------------------------------------- display
  const cDsp = cat('display', 'Layar', 'display', 12);
  const touchDev = (dev?.touchscreen || []).length > 0;
  {
    const parts = [testScore(t.display?.status), touchDev ? testScore(t.touch?.status) : null];
    cDsp.score = avg(parts);
    if (cDsp.score != null) cDsp.summary = t.display?.status === 'pass' ? 'Tidak ada dead pixel' : t.display?.note || 'Sudah dites';
    if (t.display?.status === 'fail') flag('bad', 'Layar bermasalah', t.display.note || 'Ditemukan dead pixel / garis / bleeding parah.', true);
    else if (t.display?.status === 'warn') flag('warn', 'Catatan pada layar', t.display.note || '');
    if (t.touch?.status === 'fail') flag('bad', 'Touchscreen bermasalah', t.touch.note || '');
  }

  // ---------------------------------------------------------------- input
  const cInp = cat('input', 'Keyboard & Touchpad', 'keyboard', 12);
  cInp.score = avg([testScore(t.keyboard?.status), testScore(t.pointer?.status)]);
  if (cInp.score != null) {
    const kd = t.keyboard?.data;
    cInp.summary = kd ? `${kd.hit}/${kd.total} tombol OK` : 'Sudah dites';
  }
  if (t.keyboard?.status === 'fail') flag('bad', 'Keyboard bermasalah', t.keyboard.note || (t.keyboard.data?.missing?.length ? `Belum/tidak merespons: ${t.keyboard.data.missing.slice(0, 12).join(', ')}` : ''), true);
  else if (t.keyboard?.status === 'warn') flag('warn', 'Catatan keyboard', t.keyboard.note || '');
  if (t.pointer?.status === 'fail') flag('bad', 'Touchpad bermasalah', t.pointer.note || '', true);
  else if (t.pointer?.status === 'warn') flag('warn', 'Catatan touchpad', t.pointer.note || '');

  // ---------------------------------------------------------------- media
  const cMed = cat('media', 'Audio & Kamera', 'media', 8);
  cMed.score = avg([testScore(t.speaker?.status), testScore(t.mic?.status), testScore(t.camera?.status)]);
  if (cMed.score != null) {
    const ok = ['speaker', 'mic', 'camera'].filter((k) => t[k]?.status === 'pass').length;
    cMed.summary = `${ok}/3 komponen lulus`;
  }
  for (const [k, n] of [['speaker', 'Speaker'], ['mic', 'Mikrofon'], ['camera', 'Kamera']]) {
    if (t[k]?.status === 'fail') flag('bad', `${n} bermasalah`, t[k].note || '');
    else if (t[k]?.status === 'warn') flag('warn', `Catatan ${n.toLowerCase()}`, t[k].note || '');
  }
  if (dev && id.isLaptop && !(dev.cameras || []).length) flag('warn', 'Kamera tidak terdeteksi', 'Tidak ada perangkat kamera di Device Manager. Mungkin dimatikan di BIOS, saklar privasi, atau rusak.');

  // ---------------------------------------------------------------- ports & connectivity
  const cPrt = cat('ports', 'Port & Konektivitas', 'ports', 10);
  {
    const items = t.ports?.data?.items || {};
    const vals = Object.values(items).filter((v) => v && v !== 'na');
    let score = vals.length ? avg(vals.map((v) => (v === 'ok' ? 100 : v === 'warn' ? 65 : 20))) : null;
    if (net) {
      const wifi = (net.adapters || []).some((a) => a.wifi);
      if (id.isLaptop && !wifi) { flag('bad', 'Adapter WiFi tidak terdeteksi', 'Kartu WiFi rusak, dilepas, atau driver belum terpasang.', true); score = Math.min(score ?? 40, 40); }
      if (id.isLaptop && !(net.bluetooth || []).length) flag('info', 'Bluetooth tidak terdeteksi', 'Bisa jadi dimatikan, driver belum terpasang, atau memang tidak ada.');
    }
    const broken = Object.entries(items).filter(([, v]) => v === 'bad').map(([k]) => t.ports?.data?.labels?.[k] || k);
    if (broken.length) flag('bad', `Port rusak: ${broken.join(', ')}`, '', true);
    cPrt.score = score == null ? null : clamp(score);
    if (vals.length) cPrt.summary = `${vals.filter((v) => v === 'ok').length}/${vals.length} port OK`;
  }

  // ---------------------------------------------------------------- performance
  const cPerf = cat('performance', 'Performa & Suhu', 'stress', 12);
  {
    const sd = t.stress?.data;
    cPerf.score = testScore(t.stress?.status);
    if (sd) {
      cPerf.summary = `Drop ${sd.dropPct}%${sd.maxTemp ? ` · maks ${sd.maxTemp}°C` : ''}`;
      if (t.stress.status === 'fail') flag('bad', `Throttling berat saat stress test (−${sd.dropPct}%)`, 'Performa turun drastis di bawah beban. Biasanya pasta termal kering, kipas lemah, atau heatsink tersumbat debu.', true);
      else if (t.stress.status === 'warn') flag('warn', `Throttling ringan (−${sd.dropPct}%)`, 'Performa turun saat beban panjang. Pertimbangkan service/cleaning.');
      if (sd.aborted) flag('bad', 'Stress test dihentikan karena suhu kritis', `Suhu mencapai ${sd.maxTemp}°C.`, true);
    }
    if (t.gpu?.status === 'fail') flag('bad', 'GPU bermasalah saat diuji', t.gpu.note || 'Artefak / crash saat render.', true);
  }

  // ---------------------------------------------------------------- system & security
  const cSys = cat('system', 'Sistem & Keamanan', 'specs', 8);
  if (sys || os || dev) {
    let score = 100;
    if (sys && !sys.isAdmin) flag('warn', 'Tidak berjalan sebagai Administrator', 'Data kesehatan disk (SMART), benchmark disk, dan sebagian sensor butuh hak admin. Jalankan ulang: klik kanan → Run as administrator.');
    if (id.isVM) flag('warn', 'Berjalan di mesin virtual', 'Data hardware tidak mencerminkan laptop fisik.');
    if (sys && id.serialGeneric) {
      if (id.isLaptop) { score -= 15; flag('warn', 'Serial number BIOS kosong / generik', `Terbaca "${sys.serial || '(kosong)'}". Pada laptop bermerek ini tidak normal — indikasi motherboard pernah diganti/rekondisi.`); }
      else flag('info', 'Serial number BIOS generik', 'Normal untuk PC rakitan.');
    }
    if (os) {
      const e = os.enrolment || {};
      if (e.azureAdJoined || e.enterpriseJoined || (e.mdm || []).length) {
        score = Math.min(score, 30);
        flag('bad', 'Laptop terdaftar di perusahaan (Azure AD / MDM)', `${e.tenant ? `Tenant: ${e.tenant}. ` : ''}Laptop eks-kantor bisa dikunci jarak jauh (Autopilot/Intune) setelah reset. Minta bukti pelepasan dari perusahaan.`, true);
      } else if (e.domainJoined || sys?.partOfDomain) {
        score -= 15;
        flag('warn', 'Laptop tergabung di domain kantor', `Domain: ${sys?.domain || '-'}. Pastikan sudah dikeluarkan dari domain sebelum dibeli.`);
      }
      const lic = os.license || {};
      if (!lic.found || lic.status !== 1) { score -= 15; flag('warn', 'Windows belum teraktivasi', 'Tidak ada lisensi aktif. Tambahkan biaya lisensi saat nego.'); }
      else if (/volume|gvlk|kms/i.test(lic.channel || '') && !e.domainJoined) {
        score -= 10;
        flag('warn', 'Aktivasi Windows via KMS / Volume', `Umum pada laptop kantor, tapi sering juga dari aktivator tidak resmi.${lic.kmsHost ? ` KMS host: ${lic.kmsHost}.` : ''}`);
      }
      if (lic.oemKeyInBios && lic.channel && !/^OEM/i.test(lic.channel)) flag('info', 'Ada lisensi OEM bawaan di BIOS', 'Laptop punya lisensi Windows asli dari pabrik, tapi saat ini memakai lisensi lain. Bisa diaktifkan ulang dengan key bawaan.');
      if ([1, 3, 5].includes(os.bitlocker)) flag('info', 'BitLocker / Device Encryption aktif di C:', 'Pastikan penjual sudah logout akun Microsoft dan reset bersih, agar tidak terkunci recovery key.');
      if (!os.tpm) flag('info', 'TPM tidak terdeteksi', 'Windows 11 membutuhkan TPM 2.0. Mungkin dimatikan di BIOS.');
      if (os.installDate) {
        const days = (Date.now() - new Date(os.installDate)) / 86400000;
        const poh = Math.max(0, ...internalDisks(st).map((d) => d.powerOnHours || 0));
        if (days < 30) flag('info', `Windows baru diinstal ${Math.max(0, Math.round(days))} hari lalu`, poh > 2000 ? `Padahal disk sudah menyala ${poh.toLocaleString('id-ID')} jam — laptop sudah lama dipakai, instal ulang menyembunyikan riwayat.` : 'Riwayat pemakaian tidak bisa dilihat dari Windows.');
      }
    }
    if (dev) {
      for (const p of dev.problems || []) {
        if (p.code === 22) { flag('info', `Perangkat dinonaktifkan: ${p.name}`, 'Dinonaktifkan manual di Device Manager. Aktifkan lalu tes.'); continue; }
        if (p.code === 28) { score -= 5; flag('warn', `Driver belum terpasang: ${p.name || p.id}`, `Kelas: ${p.class || '-'}`); continue; }
        score -= 12;
        flag(p.code === 43 ? 'bad' : 'warn', `Perangkat error (kode ${p.code}): ${p.name || p.id}`, p.code === 43 ? 'Kode 43 = perangkat melaporkan kegagalan. Sering indikasi kerusakan hardware.' : `Kelas: ${p.class || '-'}`);
      }
    }
    if (gpu && (gpu.gpus || []).some((g) => /basic display|basic render/i.test(g.name))) { score -= 10; flag('warn', 'Driver GPU belum terpasang', 'Masih memakai Microsoft Basic Display Adapter. Performa grafis & kecerahan tidak normal.'); }
    if (mem) {
      const mods = mem.modules || [];
      if (mods.length === 1 && mem.slots > 1) flag('info', 'RAM single-channel, ada slot kosong', `Terpasang 1 keping ${mods[0].sizeGB} GB dari ${mem.slots} slot. Tambah 1 keping untuk dual-channel.`);
      const parts = new Set(mods.map((m) => m.part).filter(Boolean));
      if (parts.size > 1) flag('info', 'Keping RAM berbeda merek/tipe', [...parts].join(' + '));
      if (mods.some((m) => m.configured && m.speed && m.configured < m.speed - 50)) flag('info', 'RAM berjalan di bawah kecepatan rating', mods.map((m) => `${m.configured}/${m.speed} MT/s`).join(', '));
    }
    cSys.score = clamp(score);
    cSys.summary = os?.license?.status === 1 ? 'Windows aktif' : os ? 'Lisensi bermasalah' : 'Data sistem';
  } else cSys.pending = true;

  // ---------------------------------------------------------------- physical
  const cPhy = cat('physical', 'Kondisi Fisik', 'physical', 8);
  {
    const items = Object.values(s.physical.items || {});
    const minor = items.filter((v) => v === 'warn').length;
    const bad = items.filter((v) => v === 'bad').length;
    if (items.length) {
      cPhy.score = clamp(100 - minor * 6 - bad * 20);
      cPhy.summary = `${items.length} item dicek · ${bad} masalah`;
    }
    const sticker = (s.physical.stickerSerial || '').replace(/[\s-]/g, '').toUpperCase();
    const biosSerial = (sys?.serial || '').replace(/[\s-]/g, '').toUpperCase();
    if (sticker && biosSerial && !id.serialGeneric) {
      if (sticker !== biosSerial) {
        cPhy.score = Math.min(cPhy.score ?? 70, 50);
        flag('bad', 'Serial stiker ≠ serial BIOS', `Stiker: ${s.physical.stickerSerial} · BIOS: ${sys.serial}. Motherboard atau casing kemungkinan pernah diganti.`, true);
      } else flag('ok', 'Serial stiker cocok dengan BIOS', sys.serial);
    }
    if (s.physical.items?.swollen === 'bad') flag('bad', 'Indikasi baterai kembung', 'Berbahaya — baterai kembung bisa terbakar. Wajib ganti.', true);
  }

  const categories = [cBat, cSto, cDsp, cInp, cMed, cPrt, cPerf, cSys, cPhy];
  categories.forEach((c) => { if (c.score != null) { c.score = Math.round(c.score); c.status = statusOf(c.score); } });
  const scored = categories.filter((c) => c.score != null);
  const applicable = categories.filter((c) => !c.na);
  const wsum = scored.reduce((a, c) => a + c.weight, 0);
  let score = wsum ? Math.round(scored.reduce((a, c) => a + c.score * c.weight, 0) / wsum) : null;
  const critical = flags.some((f) => f.critical && f.level === 'bad');
  let grade = score == null ? '—' : score >= 88 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'D';
  if (critical && (grade === 'A' || grade === 'B')) { grade = 'C'; score = Math.min(score, 74); }
  const VERDICT = {
    A: 'Kondisi sangat baik — layak dibeli',
    B: 'Kondisi baik dengan catatan kecil',
    C: 'Banyak catatan — pertimbangkan & nego harga',
    D: 'Tidak disarankan',
    '—': 'Menunggu data',
  };
  const coverage = applicable.length ? scored.length / applicable.length : 0;
  const provisional = score != null && coverage < 0.6;
  let verdict = VERDICT[grade];
  if (provisional) verdict = `Sementara — ${applicable.length - scored.length} kategori belum dites`;

  const order = { bad: 0, warn: 1, info: 2, ok: 3 };
  flags.sort((a, b) => order[a.level] - order[b.level]);

  return {
    identity: id,
    categories,
    flags,
    overall: { score, grade, verdict, provisional, coverage, tested: scored.length, total: applicable.length, critical },
  };
}
