# peta-konsep-epistemik

[![CI](https://github.com/badaruddin-arete/peta-konsep-epistemik/actions/workflows/ci.yml/badge.svg)](https://github.com/badaruddin-arete/peta-konsep-epistemik/actions/workflows/ci.yml)
[![Pages](https://github.com/badaruddin-arete/peta-konsep-epistemik/actions/workflows/pages.yml/badge.svg)](https://github.com/badaruddin-arete/peta-konsep-epistemik/actions/workflows/pages.yml)
[![codecov](https://codecov.io/gh/badaruddin-arete/peta-konsep-epistemik/graph/badge.svg)](https://codecov.io/gh/badaruddin-arete/peta-konsep-epistemik)
[![Kode: Apache-2.0](https://img.shields.io/badge/kode-Apache--2.0-blue.svg)](LICENSE)
[![Konten: CC BY 4.0](https://img.shields.io/badge/konten-CC%20BY%204.0-lightgrey.svg)](LICENSE-CONTENT)
[![TypeScript + Bun](https://img.shields.io/badge/TypeScript-Bun%201.4-3178C6.svg?logo=typescript&logoColor=white)](package.json)
[![Notion: pelacak riset](https://img.shields.io/badge/Notion-pelacak%20riset-000000?logo=notion&logoColor=white)](https://salt-pisces-192.notion.site/43a95901f671819c8694e3a7ab505331)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25408707.svg)](https://doi.org/10.5281/zenodo.25408707)

Peta penguasaan konsep untuk guru dan siswa: konsep mana yang sudah dikuasai, mana yang mulai terlupa, dan apa yang sebaiknya dipelajari berikutnya. Dibangun di atas Knowledge Space Theory dan model memori FSRS-5, berjalan sepenuhnya di perangkat pengguna.

![Peta penguasaan kurikulum contoh pecahan kelas 4–6 untuk satu siswa sintetis](docs/contoh-peta.svg)

> [!NOTE]
> Peta ini adalah **alat bantu perencanaan belajar, bukan nilai rapor**. Hasil asesmen adaptif adalah dugaan terbaik model beserta tingkat keyakinannya, dan bisa keliru bila siswa ceroboh atau menebak. Kurikulum dan data siswa di repositori ini sepenuhnya sintetis.

## Cara kerja

`pke` membaca dua berkas JSON: kurikulum berisi konsep beserta prasyaratnya, dan data siswa berisi konsep yang dikuasai beserta riwayat tinjauannya. Dari keduanya, `pke` mengerjakan tiga hal:

1. **Menurunkan ruang pengetahuan.** Relasi prasyarat diubah menjadi seluruh keadaan pengetahuan yang masuk akal. Pada kurikulum contoh, 14 konsep menghasilkan 155 keadaan, jauh lebih sedikit daripada 16.384 kombinasi bebas.
2. **Menebak keadaan siswa dengan asesmen adaptif.** Setiap jawaban memperbarui peluang semua keadaan sekaligus, dan soal berikutnya dipilih yang paling memangkas ketidakpastian. Model memperhitungkan kemungkinan siswa ceroboh atau menebak.
3. **Menjadwalkan ulang dengan FSRS-5.** Untuk konsep yang sudah dikuasai, riwayat tinjauan diputar ulang untuk menghitung retensi hari ini dan tanggal tinjauan berikutnya.

Hasilnya berupa peta prasyarat SVG berlapis dengan empat status (dikuasai, perlu diulang, siap dipelajari, terkunci) dan rencana belajar berurutan yang mendahulukan fondasi yang mulai rapuh.

| Komponen             | Isi                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `src/inti/`          | Inti murni tanpa I/O: kurikulum, ruang pengetahuan, asesmen BLIM, FSRS-5, peta status, tata letak berlapis, renderer SVG |
| `src/adapter/cli.ts` | Antarmuka baris perintah `pke`                                                                                           |
| `situs/`             | Situs statis untuk GitHub Pages: peta interaktif dan asesmen di peramban, tanpa jaringan                                 |
| `data/`              | Kurikulum sintetis pecahan kelas 4–6 (14 konsep) dan satu siswa sintetis                                                 |
| `alat/`              | Pembangun situs dan skrip evaluasi akurasi asesmen                                                                       |
| `tes/`               | 141 uji unit, uji properti fast-check, dan uji kesesuaian dengan vektor acuan FSRS                                       |

## Masalah

Kurikulum matematika tersusun bertingkat: siswa yang belum menguasai pecahan senilai akan kesulitan menjumlahkan pecahan berpenyebut beda, sekalipun materi itu diajarkan tepat waktu. Penilaian yang hanya menghasilkan satu angka tidak menunjukkan di anak tangga mana siswa tersandung. Di sisi lain, konsep yang pernah dikuasai lambat laun terlupa, sehingga daftar "sudah tuntas" di buku nilai makin lama makin tidak akurat.

Knowledge Space Theory (Doignon & Falmagne, 1985) memberi bahasa yang tepat untuk masalah pertama: pengetahuan siswa adalah satu _keadaan_ di dalam struktur prasyarat, dan materi berikutnya yang masuk akal adalah _pinggir luar_ keadaan itu. Literatur praktik berjarak (Cepeda dkk., 2006) dan model memori modern (Ye dkk., 2022; Su dkk., 2023) menjawab masalah kedua: kapan sebuah konsep perlu ditinjau lagi. `peta-konsep-epistemik` menggabungkan keduanya dalam satu peta untuk guru dan siswa.

## Mulai cepat

Membutuhkan [Bun](https://bun.sh) 1.3 atau lebih baru.

```bash
git clone https://github.com/badaruddin-arete/peta-konsep-epistemik.git
cd peta-konsep-epistemik
bun install
bun run pke peta data/contoh-pecahan.json data/contoh-siswa.json --tanggal 2026-12-21 --svg peta.svg
```

Keluaran pada data contoh:

```text
Peta penguasaan: Pecahan, kelas 4–6  2026-12-21
  Dikuasai 4 · Perlu diulang 2 · Siap dipelajari 5 · Terkunci 3

Rencana belajar
   1. ULANG     Pecahan senilai                  Retensi 77%, dan konsep ini prasyarat materi yang siap dipelajari.
   2. ULANG     Pecahan pada garis bilangan      Retensi 89%, dan konsep ini prasyarat materi yang siap dipelajari.
   3. PELAJARI  Pecahan campuran                 Semua prasyarat dikuasai; konsep ujung tanpa materi lanjutan.
   4. PELAJARI  Menyederhanakan pecahan          Siap dipelajari setelah mengulang Pecahan senilai.
   5. PELAJARI  Jumlah pecahan berpenyebut beda  Siap dipelajari setelah mengulang Pecahan senilai.
   6. PELAJARI  Pecahan desimal                  Siap dipelajari setelah mengulang Pecahan senilai, Pecahan pada garis bilangan.
   7. PELAJARI  Membandingkan pecahan            Siap dipelajari setelah mengulang Pecahan senilai, Pecahan pada garis bilangan.

Peta SVG ditulis ke peta.svg.
```

Siswa sintetis ini menguasai enam konsep, tetapi dua di antaranya sudah melewati tanggal tinjauan. Keduanya menjadi fondasi bagi empat materi yang siap dipelajari, sehingga rencana mendahulukan peninjauan. Pecahan campuran tidak bergantung pada fondasi yang rapuh, jadi boleh dikerjakan lebih dulu. Peta di bagian atas halaman ini adalah berkas SVG dari perintah yang sama.

Perintah lain:

```bash
# Memeriksa kurikulum: siklus, prasyarat yang hilang, jumlah keadaan pengetahuan
bun run pke periksa data/contoh-pecahan.json

# Asesmen adaptif interaktif di terminal; jawaban disimpan sebagai data siswa baru
bun run pke asesmen data/contoh-pecahan.json --simpan siswa-baru.json

# Asesmen dengan siswa simulasi berbenih, untuk mencoba model tanpa mengetik jawaban
bun run pke asesmen data/contoh-pecahan.json --simulasi data/contoh-siswa.json --benih 1
```

Versi peramban dengan asesmen interaktif terbit di [GitHub Pages](https://badaruddin-arete.github.io/peta-konsep-epistemik/). Kurikulum sendiri dapat dimuat dari berkas lokal dan tidak pernah dikirim ke mana pun. Format JSON kurikulum dan data siswa ada di [docs/METODOLOGI.md](docs/METODOLOGI.md#format-berkas).

## Arsitektur

```mermaid
flowchart LR
    K["kurikulum.json<br/>konsep + prasyarat"] --> V["Validasi<br/>siklus, batas ukuran"]
    V --> R["Ruang pengetahuan<br/>keadaan tertutup ke bawah"]
    R --> A["Asesmen BLIM<br/>Bayes + belah dua"]
    A --> S["siswa.json<br/>keadaan + riwayat"]
    S --> F["FSRS-5<br/>retensi, jatuh tempo"]
    R --> P["Peta status<br/>dan rencana belajar"]
    F --> P
    P --> L["Tata letak berlapis<br/>Sugiyama"]
    L --> O["SVG aksesibel<br/>CLI dan situs"]
```

Inti perhitungan (`src/inti/`) tidak menyentuh berkas, jaringan, waktu sistem, atau DOM. Tanggal selalu diberikan dari luar, dan bilangan acak berasal dari pembangkit berbenih, sehingga setiap hasil dapat diulang persis sama. CLI dan situs hanya menghubungkan inti yang sama dengan terminal dan peramban. Alur data lengkap ada di [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md); rumus dan aturan keputusan ada di [docs/METODOLOGI.md](docs/METODOLOGI.md).

### Dokumentasi riset dan catatan desain

| Dokumen                                                                                        | Isi                                                                                       |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [docs/METODOLOGI.md](docs/METODOLOGI.md)                                                       | Ruang pengetahuan, asesmen BLIM, FSRS-5, aturan status dan rencana belajar, format berkas |
| [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md)                                                       | Alur data, urutan asesmen, struktur modul, keputusan rancangan                            |
| [data/README.md](data/README.md)                                                               | Asal dan isi data sintetis                                                                |
| [Halaman pelacak Notion](https://salt-pisces-192.notion.site/43a95901f671819c8694e3a7ab505331) | Konteks masalah, matriks literatur, arsitektur, keamanan, dan hasil pengujian             |

## Landasan ilmiah

| Rujukan                                                                                                   | Temuan yang dipakai                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Doignon & Falmagne (1985), [10.1016/S0020-7373(85)80031-6](https://doi.org/10.1016/S0020-7373(85)80031-6) | Ruang pengetahuan dan hubungannya dengan relasi prasyarat; keadaan sebagai himpunan yang tertutup terhadap prasyarat                                     |
| Falmagne dkk. (1990), [10.1037/0033-295X.97.2.201](https://doi.org/10.1037/0033-295X.97.2.201)            | Model probabilistik dengan galat ceroboh dan tebakan, serta prosedur asesmen adaptif                                                                     |
| Cepeda dkk. (2006), [10.1037/0033-2909.132.3.354](https://doi.org/10.1037/0033-2909.132.3.354)            | Sintesis kuantitatif praktik berjarak: jeda antartinjauan yang tepat memperkuat retensi jangka panjang                                                   |
| Ye, Su & Cao (2022), [10.1145/3534678.3539081](https://doi.org/10.1145/3534678.3539081)                   | Model memori Markov yang dilatih pada log tinjauan berskala besar, dan penjadwalan sebagai masalah jalur terpendek stokastik; cikal bakal algoritme FSRS |
| Su dkk. (2023), [10.1109/TKDE.2023.3251721](https://doi.org/10.1109/TKDE.2023.3251721)                    | Penjadwalan tinjauan dengan menangkap dinamika memori dari data tinjauan berskala besar                                                                  |

Rumus dan 19 bobot bawaan FSRS-5 mengikuti spesifikasi terbuka proyek open-spaced-repetition. FSRS-5 sendiri tidak terbit sebagai artikel jurnal, sehingga dicantumkan sebagai rujukan teknis tanpa DOI. Implementasi di sini ditulis ulang dari rumusnya dan diuji terhadap vektor acuan ts-fsrs 4.7.1.

## Pengujian

```bash
bun run lint
bun run types
bun test --coverage
bun alat/evaluasi.ts
```

| Pemeriksaan                                       | Hasil                                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Uji unit, uji properti, dan uji vektor acuan FSRS | 141 lulus                                                                          |
| Cakupan fungsi / baris (seluruh `src/`)           | 99,3% / 98,2%                                                                      |
| Biome (`biome ci`) dan TypeScript `strict`        | bersih                                                                             |
| Asesmen tanpa derau, 1.000 siswa simulasi         | keadaan tepat 100%, rerata 7,5 soal dari 14                                        |
| Asesmen dengan derau 10%, 1.000 siswa simulasi    | keadaan tepat 46,2% (membaca jawaban apa adanya: 22,7%), rerata 0,94 konsep keliru |

Uji properti fast-check membangkitkan kurikulum acak dan memeriksa invarian teori: setiap keadaan hasil enumerasi tertutup terhadap prasyarat, ruang tertutup terhadap gabungan dan irisan, setiap konsep di pinggir luar dapat ditambahkan tanpa melanggar prasyarat, asesmen tanpa galat selalu menemukan keadaan sebenarnya, distribusi peluang tetap ternormalisasi, retensi FSRS menurun terhadap waktu, dan renderer menggambar setiap konsep tepat sekali dengan nama apa pun. Uji mutasi pada fungsi kunci (aturan Bayes, ambang jatuh tempo, bobot FSRS, urutan rencana, _escaping_ SVG, dan CSP situs) memastikan uji benar-benar gagal ketika logika dirusak. CI menjalankan seluruh pemeriksaan di Ubuntu, Windows, dan macOS dengan gerbang cakupan 85%.

Angka derau 10% menunjukkan batas model: pada 14 konsep, satu jawaban per konsep belum cukup untuk memastikan keadaan bila siswa sering ceroboh. Model tetap menggandakan ketepatan dibanding membaca jawaban apa adanya, tetapi rata-rata satu konsep masih salah tebak. Karena itu keyakinan model selalu ditampilkan bersama hasilnya.

## Keamanan dan privasi

Tidak ada permintaan jaringan, _cookie_, atau penyimpanan peramban. Kurikulum dan data siswa dibaca dari berkas lokal dan diproses di perangkat. Situs memakai _Content Security Policy_ yang menolak skrip dari luar, seluruh teks dari berkas pengguna di-_escape_ sebelum masuk SVG, peta dipasang melalui `DOMParser` sebagai dokumen SVG, dan teks lain disisipkan melalui `textContent`. Ukuran masukan dibatasi (120 konsep, 50.000 keadaan, 1 MiB per berkas di situs) agar berkas yang dibuat-buat tidak membekukan peramban. Model ancaman lengkap ada di [SECURITY.md](SECURITY.md).

Data siswa tidak membutuhkan nama atau identitas apa pun. Riwayat belajar siswa sungguhan adalah data pribadi anak dan tidak boleh di-_commit_ ke repositori publik.

## Batasan Teknis v1.0 & Peta Jalan v1.1

**Batasan v1.0**

- Parameter ceroboh dan tebak (masing-masing 0,1) adalah asumsi bawaan, belum dikalibrasi dari data jawaban siswa sungguhan.
- Setiap konsep diuji oleh satu soal; asesmen belum bisa mengajukan soal kedua untuk konsep yang jawabannya meragukan.
- Ruang pengetahuan dienumerasi penuh, sehingga kurikulum dengan banyak konsep yang saling bebas dapat melampaui batas 50.000 keadaan.
- Bobot FSRS-5 memakai nilai bawaan; optimasi bobot per siswa belum tersedia.
- Tata letak meminimalkan persilangan hanya antara lapis yang bersebelahan, sehingga sisi yang melompati beberapa lapis dapat tetap bersilangan.

**Peta jalan v1.1**

- Kalibrasi parameter ceroboh dan tebak per butir dari data jawaban dengan algoritme EM.
- Bank soal dengan beberapa butir per konsep.
- Pembangunan ruang secara bertahap untuk kurikulum besar, tanpa enumerasi penuh.
- Ekspor peta ke PDF satu halaman untuk dibagikan kepada orang tua.

## Sitasi

DOI Zenodo untuk seluruh versi: [10.5281/zenodo.25408707](https://doi.org/10.5281/zenodo.25408707). DOI arsip versi 1.0.0: [10.5281/zenodo.25408708](https://doi.org/10.5281/zenodo.25408708). Tombol **Cite this repository** di GitHub memakai metadata yang sama.

Metadata sitasi tersedia di [CITATION.cff](CITATION.cff) dan [codemeta.json](codemeta.json). Penulis: M. Badaruddin ([ORCID 0009-0003-4546-5522](https://orcid.org/0009-0003-4546-5522)).

## Lisensi

Repositori ini memakai lisensi ganda.

| Bagian                                                                                                                              | Lisensi               | Berkas                                        |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------- |
| Kode sumber (`src/`, `situs/app.ts`, `situs/gaya.css`, `alat/`, `tes/`), konfigurasi proyek, alur kerja `.github/`, metadata sitasi | Apache-2.0            | [LICENSE](LICENSE), [NOTICE](NOTICE)          |
| Dokumentasi (`README.md`, `docs/`), kurikulum dan data sintetis (`data/`), diagram, peta contoh, dan teks penjelasan di situs       | CC BY 4.0             | [LICENSE-CONTENT](LICENSE-CONTENT)            |
| Perkakas pengembangan (Bun, TypeScript, Biome, fast-check)                                                                          | Lisensi masing-masing | Tidak didistribusikan ulang di repositori ini |

Copyright 2026 M. Badaruddin.
