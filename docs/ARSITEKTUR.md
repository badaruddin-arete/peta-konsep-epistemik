# Arsitektur: inti murni dan dua adaptor

`peta-konsep-epistemik` memisahkan perhitungan dari masukan dan keluaran. Modul di `src/inti/` hanya berisi fungsi murni atas objek TypeScript biasa: tanpa berkas, jaringan, DOM, waktu sistem, atau `Math.random`. Tanggal peta selalu dikirim dari luar, dan asesmen simulasi memakai pembangkit acak berbenih, sehingga keluaran yang sama dapat diulang di mesin mana pun. CLI (`src/adapter/cli.ts`) dan situs (`situs/app.ts`) adalah dua adaptor tipis di atas inti yang sama.

## Alur data

```mermaid
flowchart LR
    subgraph masuk["Masukan"]
        KJ["kurikulum.json"]
        SJ["siswa.json"]
        JW["jawaban soal<br/>(terminal atau peramban)"]
    end
    subgraph inti["src/inti (murni)"]
        KU["kurikulum<br/>validasi, topologi, Hasse"]
        RU["ruang<br/>keadaan sebagai bitmask"]
        AS["asesmen<br/>BLIM + Bayes"]
        FS["fsrs<br/>FSRS-5"]
        PE["peta<br/>status + rencana"]
        TL["tata-letak<br/>lapis + barisentrik"]
        SV["svg<br/>renderer aksesibel"]
    end
    subgraph adaptor["Adaptor"]
        CLI["CLI pke"]
        WEB["situs statis<br/>GitHub Pages"]
    end
    KJ --> KU --> RU
    RU --> AS
    JW --> AS
    AS -->|keadaan| PE
    SJ --> PE
    FS --> PE
    RU --> PE
    PE --> TL --> SV
    SV --> CLI
    SV --> WEB
    CLI --> OUT1["teks terminal, JSON,<br/>berkas SVG, siswa.json"]
    WEB --> OUT2["peta interaktif,<br/>unduhan SVG dan JSON"]
```

## Urutan asesmen adaptif

```mermaid
sequenceDiagram
    autonumber
    actor S as Siswa
    participant A as Adaptor (CLI atau situs)
    participant R as ruang
    participant B as SesiAsesmen
    participant P as peta
    A->>R: bangunRuang(kurikulum)
    R-->>A: urutan topologis + masker prasyarat
    A->>B: new SesiAsesmen(ruang, ambang 0,9)
    B->>R: enumerasiKeadaan (maks. 50.000)
    loop selama keyakinan < ambang dan soal tersisa
        A->>B: butirBerikut()
        B-->>A: konsep dengan P(benar) terdekat ke 0,5
        A->>S: tampilkan soal
        S-->>A: benar atau salah
        A->>B: jawab(benar)
        B->>B: kalikan kemungkinan, normalkan
    end
    A->>B: hasil()
    B-->>A: keadaan terkuat, keyakinan, marginal, entropi
    A->>P: susunPeta(kurikulum, siswa, tanggal)
    P-->>A: status, jatuh tempo, rencana belajar
```

## Struktur modul

| Berkas                   | Tanggung jawab                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| `src/inti/kurikulum.ts`  | Validasi JSON kurikulum, urutan topologis dengan pelaporan siklus, leluhur, sisi Hasse     |
| `src/inti/ruang.ts`      | Ruang kuasi-ordinal: masker prasyarat, enumerasi keadaan, pinggir luar dan dalam           |
| `src/inti/asesmen.ts`    | `SesiAsesmen` (BLIM, aturan belah dua, Bayes), siswa simulasi                              |
| `src/inti/acak.ts`       | Pembangkit acak berbenih untuk simulasi dan evaluasi                                       |
| `src/inti/fsrs.ts`       | FSRS-5: kondisi awal, kondisi berikut, retensi, interval, pemutaran ulang riwayat          |
| `src/inti/peta.ts`       | Validasi data siswa, status konsep, fondasi rapuh, rencana belajar                         |
| `src/inti/tata-letak.ts` | Lapis berdasarkan jalur prasyarat terpanjang, urutan barisentrik dengan sapuan bolak-balik |
| `src/inti/svg.ts`        | Peta SVG dengan judul, deskripsi, legenda, dan label yang di-_escape_                      |
| `src/adapter/cli.ts`     | Perintah `periksa`, `asesmen`, `peta`; pesan galat berbahasa Indonesia dan kode keluar     |
| `situs/`                 | `index.html`, `gaya.css`, dan `app.ts` yang dibundel Bun menjadi `situs-dist/`             |
| `alat/bangun-situs.ts`   | Pembangun situs statis                                                                     |
| `alat/evaluasi.ts`       | Evaluasi akurasi asesmen dengan 1.000 siswa simulasi                                       |

## Keluaran CLI dan kode keluar

| Kode | Arti                                                                                   |
| ---- | -------------------------------------------------------------------------------------- |
| 0    | Berhasil                                                                               |
| 1    | Data tidak sah: kurikulum, data siswa, ruang terlalu besar, atau berkas tidak terbaca  |
| 2    | Pemakaian salah: perintah atau opsi tidak dikenal, nilai opsi hilang, argumen berlebih |

Pesan galat menyebut lokasi masalah, misalnya `konsep[3].prasyarat` atau `riwayat["pecahan-senilai"][1].nilai`, sehingga guru yang menyusun berkas dengan tangan tahu baris mana yang perlu diperbaiki.

## Keputusan rancangan

- **TypeScript dan Bun tanpa dependensi produksi.** Seluruh model, termasuk FSRS-5, ditulis sendiri agar situs dapat dibundel menjadi satu berkas JavaScript tanpa kode pihak ketiga, dan agar setiap rumus dapat diperiksa langsung di repositori.
- **Keadaan sebagai `bigint`.** Gabungan, irisan, dan uji keanggotaan menjadi operasi bit tunggal. Batas 120 konsep jauh di atas kebutuhan satu domain materi, sedangkan batas 50.000 keadaan menjaga asesmen tetap responsif di peramban.
- **Enumerasi penuh, bukan pengambilan sampel.** Untuk kurikulum satu domain, ruangnya kecil, dan enumerasi penuh membuat posterior Bayes eksak. Kurikulum yang lebih besar dipecah per domain.
- **Satu soal per konsep.** Menyederhanakan format kurikulum untuk guru. Akibatnya pada akurasi asesmen berderau diukur di README dan METODOLOGI.
- **Tata letak sendiri.** Pustaka tata letak graf umum tidak memahami status konsep dan menghasilkan SVG yang berat. Tata letak berlapis kiri ke kanan membuat arah prasyarat terbaca seperti urutan belajar.
- **SVG yang dapat dibaca mesin dan manusia.** Setiap peta punya `<title>` dan `<desc>`, setiap simpul punya label teks, dan status dibedakan dengan isi, garis tepi, dan pola garis, tidak hanya warna.
- **`useLiteralKeys` dimatikan di Biome.** Opsi TypeScript `noPropertyAccessFromIndexSignature` mewajibkan `data["kunci"]` untuk objek JSON yang belum divalidasi; aturan Biome itu meminta sebaliknya. Akses kurung siku dipilih karena menandai dengan jelas bahwa data belum tervalidasi.
- **Situs tanpa jaringan.** Kurikulum contoh dibundel ke dalam skrip. Berkas pengguna dibaca dengan `File.text()` dan tidak pernah dikirim. CSP hanya mengizinkan skrip dari situs itu sendiri dan memblokir semua koneksi jaringan.
