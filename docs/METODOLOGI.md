# Metodologi: ruang pengetahuan, asesmen adaptif, dan FSRS-5

Dokumen ini menjelaskan model di balik `peta-konsep-epistemik`: bagaimana relasi prasyarat menjadi ruang pengetahuan, bagaimana asesmen adaptif menebak keadaan siswa, bagaimana FSRS-5 menghitung kapan konsep perlu ditinjau, dan bagaimana keempatnya digabung menjadi status konsep dan rencana belajar.

## Alur keputusan

```mermaid
flowchart TD
    Q["Konsep q di kurikulum"] --> D{"q termasuk keadaan<br/>yang dikuasai siswa?"}
    D -- ya --> J{"Tanggal peta ≥ jatuh<br/>tempo FSRS-5 untuk q?"}
    J -- ya --> U["Perlu diulang"]
    J -- tidak --> K["Dikuasai"]
    D -- tidak --> P{"Semua prasyarat langsung<br/>q sudah dikuasai?"}
    P -- ya --> S["Siap dipelajari<br/>(pinggir luar)"]
    P -- tidak --> T["Terkunci"]
    U --> R["Rencana: ulang dulu,<br/>fondasi materi siap didahulukan"]
    S --> R2["Rencana: pelajari, yang tidak<br/>bergantung fondasi rapuh didahulukan"]
```

## 1. Ruang pengetahuan

Misalkan Q adalah himpunan konsep dalam kurikulum. _Keadaan pengetahuan_ seorang siswa adalah himpunan K ⊆ Q berisi konsep yang ia kuasai. Tidak semua himpunan bagian masuk akal: siswa yang menguasai penjumlahan pecahan berpenyebut beda tanpa menguasai pecahan senilai tidak sesuai dengan struktur materi.

Doignon dan Falmagne (1985) menunjukkan bahwa sebuah relasi prasyarat (relasi duga, _surmise relation_) yang refleksif dan transitif menentukan tepat satu ruang pengetahuan _kuasi-ordinal_: keluarga semua himpunan yang tertutup ke bawah terhadap prasyarat. Artinya, K adalah keadaan yang sah bila dan hanya bila setiap konsep di K membawa seluruh prasyaratnya. Keluarga ini memuat ∅ dan Q, serta tertutup terhadap gabungan dan irisan.

Dua himpunan yang dipakai berulang kali:

- **Pinggir luar** K: konsep di luar K yang semua prasyarat langsungnya sudah di K. Inilah materi yang siap dipelajari.
- **Pinggir dalam** K: konsep di K yang tidak menjadi prasyarat konsep lain di K. Melepas satu konsep pinggir dalam tetap menghasilkan keadaan yang sah.

Implementasi menyimpan setiap keadaan sebagai _bitmask_ `bigint` dan mengenumerasi ruang dengan menambahkan konsep satu per satu menurut urutan topologis: konsep ke-i boleh ditambahkan ke sebuah keadaan bila masker prasyaratnya sudah tercakup. Prosedur ini menghasilkan setiap keadaan tepat sekali tanpa memeriksa seluruh 2ⁿ himpunan bagian. Enumerasi dihentikan dengan pesan galat bila melampaui 50.000 keadaan.

Diagram peta menampilkan **diagram Hasse**: hanya prasyarat langsung yang tidak dapat disimpulkan dari prasyarat lain (reduksi transitif). Pada kurikulum contoh, 14 konsep dengan 17 sisi Hasse menghasilkan 155 keadaan.

## 2. Asesmen adaptif BLIM

Asesmen memakai _Basic Local Independence Model_ (Falmagne dkk., 1990). Setiap konsep q diuji oleh satu soal. Bila q ∈ K, siswa menjawab benar dengan peluang 1 − β, dengan β peluang ceroboh. Bila q ∉ K, siswa menjawab benar dengan peluang η, yaitu peluang menebak. Nilai bawaan β = η = 0,1.

1. Distribusi awal seragam atas semua keadaan dalam ruang.
2. Untuk setiap soal yang belum diajukan, hitung peluang jawaban benar menurut distribusi saat ini: P(benar | q) = M(q)·(1 − β) + (1 − M(q))·η, dengan M(q) jumlah peluang keadaan yang memuat q.
3. Pilih soal dengan P(benar | q) paling dekat ke 0,5 (aturan belah dua). Jawaban atas soal semacam itu memangkas ketidakpastian paling banyak.
4. Setelah jawaban diterima, kalikan peluang setiap keadaan dengan kemungkinan jawaban itu, lalu normalkan (aturan Bayes).
5. Berhenti bila keadaan paling mungkin mencapai keyakinan 0,9 (opsi `--ambang`) atau semua soal sudah diajukan (opsi `--maks`).

Hasil asesmen adalah keadaan dengan peluang terbesar, peluang itu sendiri sebagai keyakinan, peluang penguasaan per konsep, dan entropi sisa dalam bit. Karena model memperhitungkan galat, satu jawaban salah tidak langsung menghapus konsep beserta seluruh penerusnya; jawaban itu ditimbang bersama jawaban atas konsep yang berkaitan.

### Evaluasi pada 1.000 siswa simulasi

`bun alat/evaluasi.ts` menjalankan 1.000 siswa simulasi dengan benih tetap 20261218 pada kurikulum contoh. Keadaan sebenarnya dipilih acak dari ruang, lalu jawaban dibangkitkan menurut BLIM.

| Skenario                                         | Keadaan tepat seluruhnya | Rerata konsep keliru | Rerata soal |
| ------------------------------------------------ | ------------------------ | -------------------- | ----------- |
| Tanpa derau (β = η = 0)                          | 100%                     | 0,00 dari 14         | 7,5         |
| Derau 10% (β = η = 0,1)                          | 46,2%                    | 0,94 dari 14         | 14,0        |
| Pembanding: jawaban dibaca apa adanya, derau 10% | 22,7%                    |                      | 14          |

Tanpa derau, struktur prasyarat memungkinkan asesmen berhenti setelah rata-rata 7,5 soal dari 14. Dengan derau 10%, keyakinan jarang mencapai 0,9 sehingga semua soal diajukan, dan model menggandakan ketepatan dibanding membaca jawaban apa adanya. Satu soal per konsep adalah batas utama; bank soal dengan beberapa butir per konsep ada di peta jalan v1.1.

## 3. Model memori FSRS-5

Untuk setiap konsep yang dikuasai, riwayat tinjauan (tanggal dan nilai 1–4) diputar ulang dengan model FSRS-5. Nilai tinjauan: 1 lupa, 2 sulit, 3 baik, 4 mudah. Model menyimpan dua besaran:

- **Stabilitas S**: jumlah hari sampai peluang mengingat turun ke 90%, dijepit di [0,01; 36.500].
- **Kesulitan D**: bilangan di [1, 10].

Peluang mengingat setelah t hari adalah

R(t, S) = (1 + F · t / S)<sup>C</sup>, dengan C = −0,5 dan F = 19/81,

sehingga R(S, S) = 0,9. Tinjauan pertama menetapkan S dari bobot w₀…w₃ dan D dari w₄, w₅. Setiap tinjauan berikutnya memperbarui S dengan salah satu dari tiga rumus: stabilitas setelah berhasil mengingat (bergantung pada D, S, dan R saat ditinjau, dengan hukuman untuk nilai 2 dan bonus untuk nilai 4), stabilitas setelah lupa, atau stabilitas jangka pendek bila ditinjau pada hari yang sama. D naik untuk nilai rendah dan turun untuk nilai tinggi, dengan perubahan yang makin kecil saat D mendekati 10. Setelah itu, pada setiap tinjauan, D ditarik sedikit ke arah kesulitan awal untuk nilai "mudah" (bobot w₇) agar tidak terjebak di batas atas.

Interval tinjauan berikutnya adalah I = S · (R<sub>target</sub><sup>1/C</sup> − 1) / F, dibulatkan dan paling sedikit satu hari. Dengan retensi target 0,9, interval sama dengan S. Konsep berstatus **perlu diulang** bila tanggal peta sudah mencapai atau melewati jatuh tempo itu.

Rumus dan 19 bobot bawaan mengikuti spesifikasi FSRS-5 dari proyek open-spaced-repetition, yang berakar pada model memori dan penjadwalan Ye, Su & Cao (2022) serta Su dkk. (2023). Implementasi ini ditulis ulang tanpa dependensi dan meniru pembulatan delapan desimal di setiap langkah, sehingga hasilnya identik dengan vektor acuan ts-fsrs 4.7.1 di `tes/data/fsrs-emas.json`. Pentingnya jeda tinjauan yang tepat untuk retensi jangka panjang didukung sintesis 317 eksperimen oleh Cepeda dkk. (2006).

## 4. Status konsep dan rencana belajar

Setiap konsep mendapat satu dari empat status, seperti pada diagram di awal dokumen:

| Status          | Syarat                                                |
| --------------- | ----------------------------------------------------- |
| Dikuasai        | Termasuk keadaan siswa dan belum jatuh tempo tinjauan |
| Perlu diulang   | Termasuk keadaan siswa dan sudah jatuh tempo tinjauan |
| Siap dipelajari | Di pinggir luar keadaan siswa                         |
| Terkunci        | Masih ada prasyarat langsung yang belum dikuasai      |

Konsep siap yang punya prasyarat berstatus perlu diulang dicatat sebagai bergantung pada **fondasi rapuh**. Rencana belajar disusun dalam dua kelompok:

1. **Ulang** semua konsep yang perlu diulang. Yang menjadi fondasi rapuh bagi materi siap didahulukan, lalu yang retensinya paling rendah.
2. **Pelajari** semua konsep yang siap. Yang tidak bergantung pada fondasi rapuh didahulukan, lalu yang membuka paling banyak konsep lanjutan, lalu menurut urutan topologis.

Pengurutan ini deterministik: data yang sama selalu menghasilkan rencana yang sama.

## Format berkas

### Berkas kurikulum

```json
{
  "judul": "Pecahan, kelas 4–6",
  "konsep": [
    {
      "id": "makna-pecahan",
      "nama": "Makna pecahan",
      "soal": "Sebuah roti dipotong 8 bagian sama besar dan 3 bagian dimakan. Pecahan berapa yang tersisa?"
    },
    {
      "id": "jumlah-sama",
      "nama": "Jumlah pecahan berpenyebut sama",
      "prasyarat": ["makna-pecahan"],
      "soal": "Hitung 2/7 + 3/7."
    }
  ]
}
```

| Kolom                | Aturan                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `judul`              | Teks tidak kosong, paling banyak 120 karakter                                                    |
| `konsep`             | Daftar tidak kosong, paling banyak 120 konsep                                                    |
| `konsep[].id`        | Huruf kecil, angka, atau tanda hubung; diawali huruf atau angka; paling banyak 48 karakter; unik |
| `konsep[].nama`      | Teks tidak kosong, paling banyak 120 karakter                                                    |
| `konsep[].prasyarat` | Opsional; daftar id konsep lain tanpa duplikat dan tanpa siklus                                  |
| `konsep[].soal`      | Opsional; teks soal untuk asesmen, paling banyak 600 karakter                                    |

Siklus prasyarat ditolak dengan jalurnya, misalnya `a → b → a`.

### Berkas data siswa

```json
{
  "keadaan": ["makna-pecahan", "jumlah-sama"],
  "riwayat": {
    "makna-pecahan": [
      { "tanggal": "2026-11-04", "nilai": 3 },
      { "tanggal": "2026-11-11", "nilai": 4 }
    ]
  }
}
```

| Kolom                   | Aturan                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `keadaan`               | Daftar id konsep yang dikuasai; harus keadaan yang sah (setiap prasyarat ikut dikuasai) |
| `riwayat`               | Opsional; objek id konsep → daftar tinjauan tidak kosong                                |
| `riwayat[id][].tanggal` | `YYYY-MM-DD`, urut dari yang terlama, tidak boleh setelah tanggal peta                  |
| `riwayat[id][].nilai`   | 1, 2, 3, atau 4                                                                         |

Konsep yang dikuasai tanpa riwayat dianggap dikuasai dan tidak dijadwalkan ulang. Riwayat untuk konsep di luar keadaan diabaikan dengan peringatan. Data siswa tidak memuat nama atau identitas.

## Rujukan

- Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. _Psychological Bulletin, 132_(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354
- Doignon, J.-P., & Falmagne, J.-C. (1985). Spaces for the assessment of knowledge. _International Journal of Man-Machine Studies, 23_(2), 175–196. https://doi.org/10.1016/S0020-7373(85)80031-6
- Falmagne, J.-C., Koppen, M., Villano, M., Doignon, J.-P., & Johannesen, L. (1990). Introduction to knowledge spaces: How to build, test, and search them. _Psychological Review, 97_(2), 201–224. https://doi.org/10.1037/0033-295X.97.2.201
- Su, J., Ye, J., Nie, L., Cao, Y., & Chen, Y. (2023). Optimizing spaced repetition schedule by capturing the dynamics of memory. _IEEE Transactions on Knowledge and Data Engineering, 35_(10), 10085–10097. https://doi.org/10.1109/TKDE.2023.3251721
- Ye, J., Su, J., & Cao, Y. (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. In _Proceedings of the 28th ACM SIGKDD Conference on Knowledge Discovery and Data Mining_ (pp. 4381–4390). https://doi.org/10.1145/3534678.3539081
- Rujukan teknis tanpa DOI: spesifikasi algoritme FSRS-5, proyek open-spaced-repetition.
