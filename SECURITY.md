# Kebijakan Keamanan

## Versi yang didukung

| Versi | Dukungan perbaikan keamanan |
| ----- | --------------------------- |
| 1.0.x | Ya                          |
| < 1.0 | Tidak                       |

## Sifat data

`peta-konsep-epistemik` membaca kurikulum dan riwayat belajar dari berkas JSON di komputer pengguna, lalu menulis peta SVG, keluaran JSON, atau berkas siswa hasil asesmen ke jalur yang dipilih pengguna. Situs di GitHub Pages menjalankan perhitungan yang sama di peramban. Program dan situs tidak mengirim data ke jaringan, tidak menyimpan kredensial, tidak memakai _cookie_ atau penyimpanan lokal, dan tidak membutuhkan akun.

Data di `data/` sepenuhnya sintetis. Riwayat belajar siswa yang nyata termasuk data pribadi anak. Data seperti itu tidak boleh dimasukkan ke repositori ini, ke _issue_, atau ke laporan keamanan.

## Model ancaman

| Ancaman                                              | Dampak                                                       | Perlindungan pada v1.0                                                                                                                                                                                                                          | Rencana                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Nama konsep atau judul kurikulum berisi tag XML/HTML | Skrip berjalan saat SVG dibuka (XSS)                         | Seluruh teks melewati `lolosXml` sebelum masuk ke SVG; uji properti fast-check memastikan teks acak tidak pernah menghasilkan tag baru. Situs memasang SVG lewat `DOMParser` tanpa `innerHTML` dan menulis rencana belajar dengan `textContent` | Tidak ada                                               |
| Skrip atau sumber daya pihak ketiga di situs         | Data belajar terbaca atau dikirim keluar                     | Kebijakan CSP `default-src 'none'; script-src 'self'`; tidak ada `fetch`, fon, atau analitik eksternal. `style-src` mengizinkan gaya _inline_ karena SVG memuat elemen `<style>` sendiri; gaya tidak dapat menjalankan kode                     | Hash gaya SVG agar `'unsafe-inline'` dapat dihapus      |
| Kurikulum sangat besar atau prasyarat sangat datar   | Enumerasi keadaan pengetahuan menghabiskan memori atau waktu | Kurikulum dibatasi 120 konsep, id 48 karakter, nama 120 karakter. Enumerasi berhenti dengan galat pada 50.000 keadaan. Situs menolak berkas di atas 1 MiB                                                                                       | Asesmen tanpa enumerasi penuh untuk kurikulum besar     |
| JSON rusak, id ganda, prasyarat hilang, atau siklus  | Peta atau jadwal keliru yang tampak meyakinkan               | Validasi skema sebelum perhitungan. Siklus dilaporkan beserta jalurnya, misalnya `a → b → a`                                                                                                                                                    | Tidak ada                                               |
| Riwayat tinjauan dengan tanggal atau nilai tak sah   | Stabilitas memori FSRS bernilai `NaN` atau tak hingga        | Tanggal wajib berformat `YYYY-MM-DD`, nilai tinjauan hanya 1–4, urutan tanggal diperiksa; stabilitas dijepit pada rentang yang terbatas                                                                                                         | Tidak ada                                               |
| Hasil asesmen dibaca sebagai nilai rapor             | Siswa dinilai dari tebakan model yang belum pasti            | CLI dan situs menampilkan tingkat keyakinan setiap hasil. README mencantumkan akurasi pada data simulasi dengan derau                                                                                                                           | Kalibrasi parameter ceroboh dan tebakan dari data nyata |

## Batasan Teknis v1.0 & Peta Jalan v1.1

1. Jalur berkas untuk `--svg` dan `--simpan` dipercaya sebagai pilihan pengguna; berkas yang sudah ada akan ditimpa.
2. Berkas siswa hasil `--simpan` dan SVG unduhan adalah berkas biasa. Siapa pun yang menerimanya dapat membaca seluruh isinya.
3. Parameter ceroboh dan tebakan (masing-masing 0,1) adalah asumsi, bukan hasil kalibrasi.

## Pemeliharaan dependensi

Proyek tidak memiliki dependensi waktu jalan. Dependabot (`.github/dependabot.yml`) memeriksa alat pengembangan Bun dan GitHub Actions setiap pekan. Seluruh _action_ di alur kerja dipasang pada _commit_ SHA, dan `bun.lock` mengunci versi alat yang diuji di CI.

## Di luar cakupan

Keamanan sistem operasi atau peramban pengguna, kebenaran kurikulum yang disusun pengguna, dan keputusan pembelajaran yang diambil berdasarkan peta.

## Melaporkan celah keamanan

Mohon jangan membuka _issue_ publik untuk celah keamanan. Laporkan secara privat melalui **Security → Report a vulnerability** (GitHub Private Vulnerability Reporting) pada repositori ini. Sertakan:

1. Versi atau _commit_ yang diuji.
2. Langkah reproduksi dengan data sintetis, bukan data siswa yang nyata.
3. Dampak yang diperkirakan.

Penyusun akan mengonfirmasi penerimaan laporan dan membahas jadwal perbaikan melalui kanal yang sama.
