# Cabo kartu remi, online 2 sampai 6 pemain

Game Cabo dengan kartu remi. Satu orang membuat ruang, membagikan link, lalu semua bermain dari HP atau laptop masing-masing. Kursi kosong bisa diisi bot.

## Memasang di Netlify

Yang dibutuhkan: akun Netlify dengan paket berbasis kredit (paket Free termasuk). Game ini memakai fitur Netlify Server. Akun lama dengan paket Legacy perlu pindah ke paket berbasis kredit dulu.

### Cara A: lewat GitHub, tanpa terminal

1. Ekstrak file zip ini.
2. Di github.com, buat repository baru, lalu pilih **uploading an existing file**.
3. Seret **semua isi** folder `cabo-online` ke halaman itu, termasuk folder `netlify`, `public`, dan `test`. Tekan **Commit changes**.
4. Di app.netlify.com, pilih **Add new project**, lalu **Import an existing project**, lalu GitHub, dan pilih repository tadi.
5. Biarkan pengaturannya apa adanya karena sudah tertulis di `netlify.toml`. Tekan **Deploy**.

### Cara B: lewat terminal

Butuh Node.js 24 atau lebih baru.

    cd cabo-online
    npm install
    npx netlify-cli@latest login
    npx netlify-cli@latest deploy --prod

### Memeriksa hasilnya

- Buka `https://NAMA-SITUSMU.netlify.app/api/health`. Kalau muncul `"ok":true`, servernya hidup.
- Kalau orang lain diminta login saat membuka situsmu, ubah visibilitas proyek menjadi publik di pengaturan Netlify.

## Mencoba di komputer sendiri

    npm install
    npm start

Buka http://localhost:3000 di dua jendela browser yang berbeda (satu biasa, satu penyamaran).

## Isi folder

| Berkas | Isi |
|---|---|
| `public/engine.js` | Semua aturan permainan, nilai kartu, dan bot |
| `public/app.js`, `style.css`, `index.html` | Tampilan |
| `netlify/server/index.mjs` | Server ruang dan sambungan pemain |
| `test/engine.mjs` | Uji aturan, dijalankan otomatis setiap deploy |

Mengubah aturan cukup di `public/engine.js`. Contoh: nilai kartu ada di fungsi `val`, kekuatan kartu di `pow`.

## Cara kerjanya

- Server memegang seluruh kartu. Nilai kartu tertutup tidak pernah dikirim ke browser pemain, jadi tidak bisa diintip.
- Ruang disimpan di Netlify Blobs selama 24 jam. Kalau server dimulai ulang, permainan berlanjut dari titik terakhir.
- Ruang yang diam 15 menit diputus supaya server bisa tidur dan tidak menghabiskan kredit. Pemain bisa menekan **Sambung lagi**. Lamanya bisa diubah lewat variabel lingkungan `IDLE_MINUTES`.
- Server berjalan di Frankfurt. Pilihan Netlify saat ini hanya Frankfurt (`fra`) dan Ohio (`cmh`); ubah di baris `config` pada `netlify/server/index.mjs`.
