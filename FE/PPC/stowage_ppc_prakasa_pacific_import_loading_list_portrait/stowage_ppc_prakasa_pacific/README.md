# Stowage Plan PPC – Laravel API

## Arsitektur

Seluruh data (voyage, master kontainer, stowage plan, dan posisi Bay) disimpan di database Laravel/MySQL. Tidak ada layanan sheet eksternal, cache lokal, atau penyimpanan browser yang dipakai sebagai sumber data.

Setiap plan memiliki loading list sendiri. Plan baru selalu kosong; kontainer hanya muncul setelah pengguna mengimpor loading list.

```text
index.html (PPC / LPC, hosting statis)
  -> http://127.0.0.1:8000/api            (default saat dibuka lokal/Docker)
  -> https://wrench-regular-glitzy.ngrok-free.dev/api (default saat di-hosting publik)
  -> MySQL stowage_db
```

Alamat API dipilih otomatis di `js/api-bridge.js`: lokal (`file://`, `localhost`, `127.0.0.1`) memakai Docker di `127.0.0.1:8000`; hosting lain memakai ngrok. Bisa dipaksa dengan query `?apiBase=https://wrench-regular-glitzy.ngrok-free.dev` atau `?apiBase=http://127.0.0.1:8000/api`.

## Menjalankan backend

Dari folder `server_stowage/`:

```sh
docker compose up -d --build
docker compose ps
```

- Laravel: `http://localhost:8000`
- phpMyAdmin: `http://localhost:8081`
- MySQL: `localhost:3306`, database `stowage_db`
- Schema awal: `database/schema.sql` (dipakai hanya saat volume MySQL pertama kali dibuat)

Hanya tabel domain yang dibuat: `ships`, `voyages`, `stowage_plans`, `containers`, `stowage_positions`, `stowage_snapshots`, dan `migrations`. Tabel bawaan Laravel untuk login (`users`, `password_reset_tokens`, `sessions`), cache, dan queue sudah dihapus karena aplikasi tidak memakai fitur tersebut.

### Tunnel publik (ngrok di Docker)

Tidak perlu memasang ngrok di komputer host. Cukup isi authtoken sekali di `server_stowage/.env`, lalu jalankan lewat Docker Desktop:

```sh
# NGROK_AUTHTOKEN=...  (ambil dari dashboard ngrok)
# NGROK_DOMAIN=wrench-regular-glitzy.ngrok-free.dev (opsional)
docker compose up -d
```

- URL publik: `https://wrench-regular-glitzy.ngrok-free.dev`
- Dashboard tunnel lokal: `http://localhost:4040`

Pastikan bind mount `laravel_app` pointing ke folder `server_stowage` yang aktif. Periksa dengan:

```sh
docker inspect laravel_app --format '{{json .Mounts}}'
```

## Endpoint yang dipakai frontend

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/voyages` | Daftar voyage + kapal |
| GET | `/ships` | Daftar kapal |
| GET | `/plans?application_code=PPC` atau `LPC` | Riwayat plan dengan filter kode voyage dan tanggal stowage |
| POST | `/plans` | Membuat voyage dan plan sekaligus |
| GET | `/voyages/{id}/plans` | Daftar stowage plan |
| POST | `/voyages/{id}/plans` | Buat plan bila belum ada |
| GET | `/plans/{id}/positions` | Membaca posisi dari database |
| PUT | `/plans/{id}/positions` | Menyimpan seluruh posisi + snapshot |
| GET | `/plans/{plan}/containers?application_code=PPC` atau `LPC` | Master kontainer plan aktif |
| POST | `/plans/{plan}/containers?application_code=PPC` atau `LPC` | Tambah kontainer manual |
| PUT | `/plans/{plan}/containers/{id}?application_code=PPC` atau `LPC` | Ubah kontainer dalam plan |
| POST | `/plans/{plan}/containers/import?application_code=PPC` atau `LPC` | Import kontainer untuk plan |
| DELETE | `/plans/{plan}/containers/reset?application_code=PPC` atau `LPC` | Kosongkan kontainer dan posisi plan |

## Import Excel Loading List

1. Isi **Pelabuhan Awal** dan **Pelabuhan Tujuan** di Main Menu terlebih dahulu. File Excel tidak memuat kolom pelabuhan, sehingga nilai tersebut diambil dari form saat import.
2. Klik **Import Excel** dan pilih file `.xlsx`/`.xls`.
3. Aplikasi memakai sheet bernama `LL`. Jika tidak ada, sheet pertama yang memiliki header `NO CONTAINER` yang dipakai.
4. Header yang dikenali: `NO CONTAINER`, `TONASE`/`WEIGHT`/`BERAT`, `DESCRIPTION`, `SEAL`, `20'`/`20 FT`, `21 FT`, `40'`/`40 HC`/`40 FT`, `SIZE`/`FEET`, dan `REMARKS`.
5. Nomor kontainer dinormalisasi ke format ISO (`4 huruf + 7 angka`). Baris bukan kontainer dan baris tanpa ukuran dihitung dan dilaporkan, bukan menggagalkan seluruh import.
6. Setelah konfirmasi preview, data dikirim ke endpoint import plan aktif. Nomor duplikat dalam plan yang sama dilewati; nomor yang sama tetap dapat digunakan pada plan lain.
7. Selama file dibaca, divalidasi, dikirim, dan daftar dimuat ulang, layar menampilkan overlay progress dengan status bertahap agar proses import tidak terlihat menggantung.
8. Daftar kontainer dimuat ulang otomatis dari Laravel setelah import.

## Perilaku aplikasi

- Saat dibuka, bridge memuat kontainer bersamaan dengan rantai voyage → plan → posisi. Kegagalan salah satu endpoint tidak menghalangi layout membaca posisi yang sudah tersimpan.
- Skeleton awal ditampilkan minimal ~4 detik sejak skeleton muncul. API yang selesai lebih cepat tidak memotong durasi; data tetap dimuat di latar belakang dan langsung menggambar ulang Bay/Dock saat tersedia.
- Posisi disinkronkan otomatis setiap 5 detik dan segera setelah tab kembali aktif.
- Halaman riwayat mengambil konteks kapal dari tombol PPC/LPC pada halaman awal. Kode aplikasi harus cocok dengan `ships.code` di database; form Plan Baru membuat voyage dan stowage plan dalam satu transaksi. Filter tanggal menggunakan tanggal stowage voyage.
- Kode pelabuhan SUB dan WGP tersedia sebagai saran pada form Plan Baru.
- Setiap penyimpanan posisi membuat snapshot baru di tabel `stowage_snapshots`.
- Karena layout PPC berbeda dari LPC, bridge memetakan **AFTER HATCH (`AH`) → bay `99`** dan **Tier tampilan `84/82` → tier API `10/8`**, lalu mengembalikannya saat data dibaca. Gunakan voyage/plan terpisah untuk PPC dan LPC agar tidak bertabrakan.
- **Reset konten Bay saja** mengosongkan posisi plan aktif. **Kosongkan semua data + DB** menghapus kontainer dan posisi pada plan aktif saja; plan lain tidak berubah.

## Cetak

- Preview memakai konten Bay apa adanya. Bay 13 dan AFTER HATCH tidak diberi pemisah COVER atau baris tambahan.
- Ukuran cell cetak seragam untuk semua Bay: `24mm` (Portrait) dan `12mm` (Landscape). Bay 13/AFTER HATCH tidak lagi gepeng meski hanya punya satu baris.
- Cell cetak hanya menampilkan nomor cell, tonase, dan nomor kontainer.
- Empat Bay per halaman A4, dua halaman untuk delapan Bay. Orientasi Portrait/Landscape bisa dipilih dari sidebar; `@page` dan margin 8mm dikunci oleh aplikasi.
- Aktifkan Background graphics dan matikan Header and Footer pada dialog cetak browser.

Tidak ada file CSS. Seluruh tampilan memakai utility Tailwind CDN; `index.html` hanya menyimpan aturan `@page` dan warna cetak yang tidak bisa ditulis sebagai utility.
