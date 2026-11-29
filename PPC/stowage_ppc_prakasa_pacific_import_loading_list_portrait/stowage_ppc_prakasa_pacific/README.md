# Stowage Plan PPC – Sinkronisasi bersama (Vercel + Laravel API)

## Revisi database Laravel (samakan dengan LPC, layout PPC tetap dipertahankan)
- `js/api-bridge.js` sekarang dipakai PPC untuk membaca/menyimpan **voyage, plan, master kontainer, dan posisi** ke database Laravel yang sama dengan LPC. `window.STOWAGE_API_BASE` di `index.html` dapat diubah tanpa menyunting kode JS.
- `js/cloud-sync.js` dan `api/sheetdb.js` **tidak lagi dipakai** (file sengaja dibiarkan sebagai arsip). Seluruh perubahan posisi tersimpan otomatis lewat `PUT /plans/{plan}/positions`, bukan SheetDB.
- Import Excel (`sheet LL`) langsung mengirim ke `POST /containers/import`; tombol dock sekarang **Refresh Voyage/Plan** dan **↻ Sinkron** (mengambil posisi terbaru dari server).
- Reset Data memakai endpoint Laravel: kosongkan posisi plan aktif atau hapus semua kontainer lalu kosongkan posisi.
- Karena layout PPC berbeda, `api-bridge.js` memetakan **AFTER HATCH (bay `AH`) → bay `99`** dan **Tier tampilan `84/82` → tier API `10/8`** saat menyimpan, lalu mengembalikan `99` menjadi `AH` saat membaca. Layout, cetak portrait, dan `CELL_LAYOUT` tidak diubah.
- Bridge otomatis mengutamakan voyage/plan yang namanya mengandung `PPC` bila tersedia. Jika PPC dan LPC memakai plan yang sama, dua layout akan bertabrakan; sebaiknya buat voyage/plan terpisah untuk PPC.
- Podok/status koneksi memakai elemen `cloudSyncStatus` yang kini menampilkan status Laravel API.

## 1. Buat tab baru di Google Sheets (arsip SheetDB, tidak dipakai aplikasi)
Gunakan spreadsheet yang sama dengan database `CONTAINER_DATABASE`, lalu tambahkan tab bernama **STOWAGE_POSITIONS**.

Baris pertama (header) harus persis seperti ini:

`id | nomor_container | feet | bay | row | tier | cell_no | type | dir40 | loading_port | destination_port | weight_ton | mov`

Satu baris = satu kontainer yang benar-benar diletakkan pada posisi kapal. Jangan isi data posisi secara manual saat aplikasi sedang dipakai, kecuali untuk migrasi awal.

## 2. Konfigurasi SheetDB
SheetDB harus terhubung ke spreadsheet yang sama. Saat ini aplikasi memanggil SheetDB langsung dari browser agar tetap berjalan pada hosting statis. `.env` dan fungsi serverless `/api/sheetdb` hanya disiapkan untuk opsi backend di kemudian hari; browser tidak membaca `.env`.

- Jangan commit `.env` atau `.env.local`; keduanya diabaikan Git.
- Jika nanti beralih ke proxy, set `SHEETDB_API_URL` di Vercel **Project Settings → Environment Variables** dan deploy fungsi `/api/sheetdb`.

## 3. Deploy ke Vercel
Upload seluruh isi folder project dengan struktur:
- `index.html`
- `css/style.css`
- `js/*.js`
- `api/sheetdb.js` (opsional; belum dipakai aplikasi saat ini)

Commit/push ke GitHub, atur `SHEETDB_API_URL` di Vercel, lalu tunggu deployment selesai. Semua visitor harus membuka URL deployment yang sama.

## 4. Cara kerja
- Saat aplikasi dibuka, posisi diambil dari tab `STOWAGE_POSITIONS`.
- Saat ada visitor menambah/mengedit/menghapus posisi, perubahan dikirim ke SheetDB.
- Tab lain memeriksa pembaruan setiap 7 detik.
- Kolom `id` menjadi kunci update dan delete.

## 5. Arah 40 FT
- **Ke Depan (menuju Bay 01)** = bay pasangan bernomor 2 lebih kecil (misalnya Bay 05 menuju Bay 03).
- **Ke Belakang (menuju Bay 13)** = bay pasangan bernomor 2 lebih besar (misalnya Bay 05 menuju Bay 07).
- Arah depan tetap menggunakan aturan fisik bay -2; teks pilihan diperjelas dan drag dari daftar memakai arah depan sebagai pilihan awal.

## 6. Cetak
Print diatur A4 portrait dengan dua panel Bay tersusun atas-bawah per halaman (delapan panel menjadi empat halaman). Urutannya dari After Hatch di bagian atas hingga Bay 13 di bagian bawah. Pada dialog print pilih:
- Paper: A4
- Layout: Portrait
- Scale: 100% atau Fit to printable area
- Margins: Default/Minimum
- Matikan Header and Footer browser

## Catatan penting sebelum dipakai ramai-ramai
Versi ini memakai SheetDB sebagai penyimpanan bersama dengan polling 7 detik. Dua orang yang mengedit posisi yang sama hampir bersamaan masih dapat menghasilkan konflik (last write wins). Saat ini endpoint SheetDB dipanggil langsung dari browser sehingga dapat dilihat pengunjung. Untuk penggunaan operasional multi-user yang kritis, backend dengan transaksi/locking dan autentikasi (mis. Supabase/Firebase) lebih aman. Fungsi `/api/sheetdb` yang disiapkan belum digunakan aplikasi; jika diaktifkan nanti, tambahkan autentikasi server-side bila operasi tulis harus dibatasi untuk pengguna tertentu.

Sebelum penggunaan produksi, uji tambah, edit, hapus, 40 FT, dan buka URL dari dua perangkat/browser sekaligus.


## Revisi mode lapangan dan informasi voyage
- Tombol **Fokus Bay** mengaktifkan fullscreen browser (jika didukung) dan menyembunyikan sidebar agar navigasi Bay serta konten Bay menjadi fokus.
- Main Menu kini memiliki Pelabuhan Awal dan Pelabuhan Tujuan.
- Tambahkan kolom berikut pada tab `STOWAGE_POSITIONS` setelah kolom `mov`: `stowage_loading_port`, `stowage_destination_port`, `ship_name`, `voyage`, `stowage_date`. Informasi voyage disimpan bersama setiap posisi agar dapat dibaca perangkat lain.
- Tambahkan kolom `remarks` setelah `stowage_date` agar catatan kontainer ikut tersimpan dan terbaca pada perangkat lain.
- Kontainer yang sudah ditempatkan otomatis hilang dari list tersedia; saat dihapus dari Bay, akan muncul kembali. Nomor kontainer duplikat juga ditolak.
- Print CSS diperbaiki agar panel tidak memotong bagian IN HOLE. Pilih A4 Portrait dan aktifkan Background graphics saat menyimpan PDF.

### Perbaikan preview cetak
Preview cetak menggunakan A4 portrait dengan dua panel Bay tersusun vertikal per halaman, tinggi panel dibuat konsisten, dan isi panel dibatasi agar tidak menimpa panel di bawahnya. Pada dialog cetak, gunakan ukuran kertas A4, orientasi Portrait, skala 100% atau Default, dan matikan Headers and footers.


## Mode sinkronisasi manual (hemat kuota SheetDB)
- Sinkronisasi posisi tidak lagi berjalan otomatis setiap 7 detik.
- Saat halaman dibuka, aplikasi melakukan satu kali GET untuk mengambil posisi terakhir dari tab `STOWAGE_POSITIONS`.
- Setiap perubahan penempatan, pertukaran, edit, atau penghapusan disimpan lokal dan ditandai belum tersinkron; tidak mengirim request.
- Tekan tombol **Unggah** pada panel List Container:
  - Jika ada perubahan lokal, aplikasi mengirim snapshot perubahan (POST) ke `STOWAGE_POSITIONS`.
  - Jika tidak ada perubahan lokal, aplikasi mengambil update terbaru dari server (GET).
- Pengguna perangkat lain perlu menekan **Unggah** untuk mengambil perubahan terbaru.
- Tab `CONTAINER_DATABASE` tetap menjadi sumber daftar kontainer. Data sumber dimuat ketika daftar dibuka dan menggunakan cache sesi browser.
- Catatan: perubahan lokal yang belum dikirim hanya ada di browser/perangkat tersebut. Tekan Unggah sebelum berpindah perangkat atau menutup sesi.


## Sinkronisasi hemat kuota: snapshot batch
Sinkronisasi manual sekarang mengirim satu snapshot lengkap melalui satu POST SheetDB, bukan satu request per kontainer. Snapshot lama tidak dihapus sehingga jika koneksi terputus saat upload, snapshot sebelumnya tetap aman. Saat membaca data, aplikasi memilih snapshot terbaru.
Tambahkan tiga header berikut di tab `STOWAGE_POSITIONS`:
- `snapshot_id`
- `record_kind`
- `snapshot_time`
Baris marker snapshot menggunakan `record_kind=SNAPSHOT`; baris kontainer menggunakan `record_kind=CONTAINER`. Data lama tanpa penanda snapshot tetap dibaca sebagai data legacy sampai snapshot pertama tersimpan.
Setiap klik Unggah yang mengirim perubahan = 1 request. Saat perangkat lain mengambil data = 1 GET request. Pembukaan aplikasi juga melakukan GET untuk memuat posisi awal.
Snapshot lama akan menumpuk di sheet; bersihkan/arsipkan snapshot lama secara berkala setelah memastikan snapshot terbaru sudah benar.


## Revisi navigasi lapangan
- Urutan area Bay vertikal dari atas ke bawah: After Hatch, Bay 01, Bay 03, Bay 05, Bay 07, Bay 09, Bay 11, lalu Bay 13. Saat aplikasi pertama dibuka, posisi scroll otomatis berada di bagian bawah pada Bay 13.
- Area Bay menggunakan scroll vertikal, termasuk pada tablet 10 inci; auto-scroll saat drag juga mengikuti tepi atas/bawah. Pada perangkat sentuh, sidebar menjadi drawer agar area Bay tetap lebar.
- Header navigasi Bay dihilangkan. Area header utama sekarang menjadi dock List Container yang sticky di atas area Bay.
- Dock menyediakan pencarian nomor kontainer, dropdown filter ukuran, dropdown urut tonase, menu dropdown aksi (Refresh DB, Unggah DB, Unggah, dan Reset Data), status pemuatan database, serta kartu kontainer ringkas horizontal untuk drag-and-drop. Tombol Import Excel tersedia di Main Menu, tepat di bawah tombol cetak.
- Jika data CONTAINER_DATABASE gagal dimuat atau kosong, dock menampilkan keterangan dan tidak menampilkan daftar kosong tanpa penjelasan.
- Dropdown sidebar dihapus. Sidebar memuat Main Menu; ikon sembunyikan/tampilkan berada di kiri judul List Container dan berganti sesuai status sidebar.
- Tombol fullscreen dihapus.
- Tanda X untuk cell pasangan 40 FT dinaikkan z-index di tampilan web dan cetak.
- Aturan validasi penempatan 20/40 FT pada `stowage-rules.js` tidak diubah; seluruh pemeriksaan cell pasangan, batas Bay 13/After Hatch, dan aturan swap tetap berlaku.


## Susunan header CONTAINER_DATABASE

Buat tab `CONTAINER_DATABASE` pada Google Spreadsheet yang sama dengan header berikut pada baris pertama:

| Kolom | Contoh isi | Wajib |
|---|---|---|
| `Nomor Container` | `TGHU3364723` | Ya |
| `Pelabuhan Awal` | `SUB` | Ya |
| `Pelabuhan Tujuan` | `WGP` | Ya |
| `Berat` | `26` | Ya |
| `Type` | `DC` | Ya |
| `Feet` | `20 FT` atau `40 FT` | Ya |
| `Description` | Deskripsi barang | Tidak |
| `Seal` | Nomor segel | Tidak |
| `Remarks` | Catatan tambahan | Tidak |
| `Source` | `IMPORT` | Tidak |

Aplikasi juga menerima beberapa nama alias saat membaca database, tetapi susunan header yang disarankan adalah nama persis pada tabel di atas.

## Import dan unggah Loading List

- Tombol **Import Excel** membaca sheet bernama `LL`; jika tidak ada, sheet pertama dipakai.
- Header yang dicari adalah `NO CONTAINER`, beserta `TONASE/WEIGHT/BERAT`, `40/40 FT/40 FEET`, `20/20 FT/20 FEET`, `DESCRIPTION/DESKRIPSI`, `SEAL`, dan `REMARKS/REMARK/KETERANGAN`.
- Nomor yang muncul lebih dari sekali hanya menyimpan satu baris. Baris Excel terakhir untuk nomor yang sama menjadi data terbaru.
- Data hasil import disimpan lokal di browser pada key `stowageImportedContainersV1`.
- Tombol **Unggah DB** mengirim hanya data import unik ke tab `CONTAINER_DATABASE`. Tunggu pemberitahuan berhasil lalu tekan **Refresh DB** jika daftar belum diperbarui.
- Tombol **Reset Data** membuka pilihan reset konten Bay saja atau mengosongkan semua data. Reset Bay menyimpan snapshot kosong ke SheetDB dan mempertahankan database master serta metadata voyage. Opsi semua juga menghapus baris database kontainer `CONTAINER_DATABASE` dan membersihkan cache/import serta metadata voyage lokal. Jika pengosongan Bay berhasil tetapi penghapusan database gagal, modal melaporkan bahwa operasi hanya selesai sebagian.
