# CAPSA JAWA — Private Multiplayer Card Club ♠

Website kartu privat untuk **2–4 teman**, dengan 13 kartu per orang, validasi giliran/kombinasi oleh server, kode room 6 karakter, link undangan, chat, kemenangan per ronde, dan UI responsif untuk HP/laptop. **Tidak ada uang, taruhan, chip, atau transaksi**.

## Jalankan di komputer

Butuh **Node.js 18+** dan internet untuk pertama kali menginstal dependency.

```bash
npm install
npm start
```

Buka `http://localhost:3000`. Untuk tes 2 pemain di satu komputer, gunakan dua jendela browser atau dua browser terpisah. Pada jaringan lokal, pemain lain bisa pakai `http://IP-KOMPUTER:3000` jika firewall mengizinkan.

## Supaya teman bisa ikut lewat internet

Website **perlu di-deploy pada hosting yang mendukung server Node.js + WebSocket**, bukan hanya static hosting.

1. Upload folder project ini ke sebuah repository GitHub.
2. Di Render, Railway, Fly.io, atau penyedia hosting Node.js lainnya, buat **Web Service** dari repository tersebut.
3. Jalankan build `npm install` dan start `npm start`. Node.js minimal versi 18.
4. Buka URL HTTPS yang diberikan hosting, klik **Buat Room Baru**, kemudian **Bagikan Link Room**.
5. Teman-teman buka link dengan browser HP/laptop, masukkan nama dan kode room bila diperlukan. Host klik **Mulai Main** setelah 2–4 orang hadir.

Catatan: status room/game disimpan **di memori server**, jadi akan hilang bila server restart atau hosting tidur. Untuk pemakaian produksi yang besar, tambahkan Redis/database untuk sesi dan adapter Socket.IO yang sesuai.

## Aturan yang diimplementasikan

Karena Poker Jawa/Capsa Jawa punya variasi daerah, versi awal ini memakai:

- 52 kartu tanpa joker, 13 kartu per pemain, 2–4 pemain. Dengan 2–3 pemain, kartu yang tidak dibagikan tetap di deck.
- Kartu 3♦ memimpin langkah pertama; dijamin berada dalam tangan salah satu pemain.
- Nilai 3 < 4 < ... < A < 2; lambang ♦ < ♣ < ♥ < ♠.
- **Single** (1 kartu), **Double** (2 kartu seangka), **Tris** (3 kartu seangka), **Color/Tris Murni** (3 berurutan sejenis, bisa mengalahkan tris), **Brother** (4 kartu = 2 pasang berurutan), **Big Brother** (6 kartu = 3 pasang berurutan).
- Paket **5 kartu**: Straight < Flush < Full House < Four of a Kind+1 < Straight Flush.
- Untuk mengalahkan kartu di meja wajib **jumlah kartu sama**, dengan kombinasi yang lebih kuat. Tidak bisa langsung menyisipkan kartu berbeda panjang.
- Jika pass, pemain tidak dapat ikut lagi sampai trik selesai. Bila semua lawan pass, meja dikosongkan dan pemain terakhir yang membanting membuka trik baru.
- Pemenang ronde adalah pemain pertama yang menghabiskan 13 kartu. Host bisa mengulang ronde; jumlah kemenangan disimpan selama room hidup.
- **Belum termasuk** bom lintas jenis, CERIA, aturan waris khusus, skor penalti, turn timer, bot AI, akun, dan sistem taruhan.

Ini adalah **versi dasar yang dapat dimainkan**, bukan klaim bahwa semua kelompok memakai aturan seragam.

## Testing

```bash
npm test
```

### Struktur

```text
server.js           Socket.IO room multiplayer, validasi aksi, pembagian kartu
public/index.html   Halaman website
public/styles.css   Desain responsif
public/app.js       Antarmuka, interaksi kartu, chat, room
public/rules.js     Evaluasi kombinasi kartu (client & server)
tests/              Uji logika kartu
```
