# CekLaptop

Aplikasi portable untuk memeriksa kondisi laptop (bekas) — jalan langsung dari flashdisk, tanpa instalasi, tanpa internet.

## Pakai dari flashdisk

1. Copy `dist/CekLaptop-1.0.0-portable.exe` ke flashdisk.
2. Di laptop yang dicek: klik dua kali → **Yes** di prompt UAC (butuh admin untuk SMART disk & benchmark).
3. Jika muncul "Windows protected your PC": klik **More info → Run anyway** (exe belum ditandatangani).
4. Laporan PDF + JSON tersimpan di folder `Laporan-CekLaptop` di samping exe (di flashdisk).

Aplikasi tidak meninggalkan jejak di laptop yang dicek: profil Chromium disimpan di folder temp dan dihapus saat keluar.

## Fitur

| Modul | Isi |
|---|---|
| Spesifikasi | Merek/model/serial, BIOS, CPU, RAM per slot, GPU + VRAM, panel layar (EDID), WiFi/BT, perangkat error |
| Kepemilikan | Deteksi Azure AD / Intune MDM / domain (laptop eks-kantor), status & kanal lisensi Windows, BitLocker, TPM |
| Baterai | Kesehatan (kapasitas penuh ÷ desain), siklus, tes charger cabut-colok otomatis |
| Penyimpanan | SMART: sisa umur SSD, jam menyala, suhu, error; tes kecepatan (WinSAT) |
| Layar | Dead/stuck pixel, warna, gradien, ghosting (fullscreen), touchscreen |
| Keyboard | Layout visual, deteksi tombol mati & chatter (input ganda) |
| Touchpad | Gerak, klik kiri/kanan/ganda, drag, scroll 2 arah, pinch |
| Audio & Kamera | Speaker L/R + sweep, mic VU + rekam, webcam + foto untuk laporan |
| Port | Deteksi perangkat colok/cabut live, monitor eksternal, charger, checklist port |
| Stress test | CPU semua core + GPU WebGL, grafik skor/frekuensi/suhu, deteksi throttling |
| Fisik | Checklist fisik + cocokkan serial stiker vs BIOS |
| Laporan | Skor & grade A–D, red flag, PDF + JSON |

## Development

```bash
npm install
npm start          # jalankan (tanpa admin: data SMART & benchmark tidak tersedia)
npm run icon       # render ulang build/icon.png
npm run build      # buat dist/CekLaptop-<versi>-portable.exe
```

Struktur:

- `src/main/` — proses Electron: jendela, IPC, stress test (worker threads), benchmark disk
- `src/main/scripts/*.ps1` — pengambil data hardware (PowerShell + WMI), dijalankan via `-EncodedCommand`
- `src/renderer/js/analyze.js` — logika skor, grade & red flag
- `src/renderer/js/views/` — satu file per layar
- `src/renderer/js/report-html.js` — template laporan PDF

`CEKLAPTOP_SHOT=<folder> npm start` membuka semua layar, menyimpan screenshot + log error console, menjalankan self-test stress & PDF, lalu keluar.

### Catatan build di Windows

Jika `npm run build` gagal dengan *"Cannot create symbolic link"* saat mengekstrak `winCodeSign`, ekstrak manual arsip `.7z` di `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\` ke subfolder `winCodeSign-2.6.0` (error symlink file macOS boleh diabaikan), atau aktifkan Developer Mode Windows.

## Batasan

- Hanya Windows 10/11 x64.
- Suhu CPU dibaca dari sensor ACPI — banyak laptop tidak melaporkan nilai akurat. Throttling tetap terdeteksi dari penurunan skor CPU.
- Tombol Fn tidak bisa dideteksi software.
- Data SMART bergantung pada dukungan driver disk.
