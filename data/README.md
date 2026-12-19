# Data contoh

Dua berkas di folder ini adalah data sintetis untuk demonstrasi dan pengujian. Keduanya disusun penulis dan tidak diambil dari dokumen kurikulum resmi atau data siswa mana pun.

| Berkas                | Isi                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `contoh-pecahan.json` | Kurikulum 14 konsep pecahan untuk kelas 4–6 beserta relasi prasyaratnya. Ruang pengetahuan yang terbentuk berisi 155 keadaan. |
| `contoh-siswa.json`   | Satu siswa fiktif yang sudah menguasai enam konsep, dengan riwayat tinjauan sejak November 2026.                              |

Format kurikulum dijelaskan di [docs/METODOLOGI.md](../docs/METODOLOGI.md). Setiap konsep wajib memiliki `id` unik, `nama`, dan daftar `prasyarat` yang hanya merujuk ke `id` lain dalam berkas yang sama; siklus prasyarat ditolak.

Data di folder ini berlisensi [CC BY 4.0](../LICENSE-CONTENT).
