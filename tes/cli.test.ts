import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { GalatBerkas, type IO, jalankan, pesanOpsi } from "../src/adapter/cli.ts";

const KURIKULUM = readFileSync("data/contoh-pecahan.json", "utf8");
const SISWA = readFileSync("data/contoh-siswa.json", "utf8");

interface IOPalsu extends IO {
  readonly keluaran: string[];
  readonly galatan: string[];
  readonly berkas: Map<string, string>;
}

function ioPalsu(jawaban: (string | null)[] = [], warna = false): IOPalsu {
  const berkas = new Map<string, string>([
    ["k.json", KURIKULUM],
    ["s.json", SISWA],
    ["rusak.json", "{ bukan json"],
    [
      "siklus.json",
      JSON.stringify({ judul: "S", konsep: [{ id: "a", nama: "A", prasyarat: ["a"] }] }),
    ],
  ]);
  const keluaran: string[] = [];
  const galatan: string[] = [];
  const antre = [...jawaban];
  return {
    keluaran,
    galatan,
    berkas,
    warna,
    keluar: (t) => void keluaran.push(t),
    galat: (t) => void galatan.push(t),
    bacaBerkas: (j) => {
      const isi = berkas.get(j);
      return isi === undefined
        ? Promise.reject(new GalatBerkas(`Berkas tidak dapat dibaca: ${j}`))
        : Promise.resolve(isi);
    },
    tulisBerkas: (j, isi) => {
      berkas.set(j, isi);
      return Promise.resolve();
    },
    tanya: () => Promise.resolve(antre.length > 0 ? (antre.shift() ?? null) : null),
    hariIni: () => "2026-12-21",
  };
}

const teks = (io: IOPalsu) => io.keluaran.join("");

describe("pemakaian dasar", () => {
  test("--versi dan --bantuan keluar dengan kode 0", async () => {
    const io = ioPalsu();
    expect(await jalankan(["--versi"], io)).toBe(0);
    expect(teks(io)).toBe("1.0.0\n");
    const io2 = ioPalsu();
    expect(await jalankan(["-h"], io2)).toBe(0);
    expect(teks(io2)).toContain("pke periksa <kurikulum.json>");
  });

  test("tanpa perintah: bantuan ditampilkan dengan kode 2", async () => {
    const io = ioPalsu();
    expect(await jalankan([], io)).toBe(2);
    expect(teks(io)).toContain("Pemakaian:");
  });

  test("perintah, opsi, atau jumlah berkas yang salah → kode 2 dengan petunjuk", async () => {
    for (const argv of [
      ["hapus"],
      ["peta", "k.json", "--warna"],
      ["peta", "k.json"],
      ["asesmen", "k.json", "--maks", "1.5"],
    ]) {
      const io = ioPalsu();
      expect(await jalankan(argv, io)).toBe(2);
      expect(io.galatan.join("")).toContain('Jalankan "pke --bantuan"');
    }
  });
});

describe("pesan galat opsi", () => {
  test("opsi tak dikenal dan opsi tanpa nilai dilaporkan dalam bahasa Indonesia", async () => {
    const io = ioPalsu();
    expect(await jalankan(["peta", "k.json", "s.json", "--siswa", "x"], io)).toBe(2);
    expect(io.galatan.join("")).toStartWith('Opsi tidak dikenal: "--siswa".');
    const io2 = ioPalsu();
    expect(await jalankan(["peta", "k.json", "s.json", "--tanggal"], io2)).toBe(2);
    expect(io2.galatan.join("")).toStartWith('Opsi "--tanggal" membutuhkan nilai.');
  });

  test("kode galat lain tetap mendapat pesan umum", () => {
    const galat = Object.assign(new TypeError("Unexpected argument 'z'"), {
      code: "ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL",
    });
    expect(pesanOpsi(galat)).toBe('Argumen berlebih: "z".');
    expect(pesanOpsi(Object.assign(new TypeError("x"), { code: "LAIN" }))).toBe(
      "Argumen perintah tidak sah.",
    );
  });
});

describe("periksa", () => {
  test("melaporkan ringkasan kurikulum contoh", async () => {
    const io = ioPalsu();
    expect(await jalankan(["periksa", "k.json"], io)).toBe(0);
    const t = teks(io);
    expect(t).toContain("Kurikulum sah: Pecahan, kelas 4–6");
    expect(t).toMatch(/Konsep\s+14\n/);
    expect(t).toMatch(/Sisi Hasse\s+17\n/);
    expect(t).toMatch(/Keadaan pengetahuan\s+155\n/);
  });

  test("kurikulum bersiklus, JSON rusak, dan berkas hilang → kode 1", async () => {
    for (const [berkas, pesan] of [
      ["siklus.json", "Galat:"],
      ["rusak.json", "bukan JSON yang sah"],
      ["tidak-ada.json", "tidak dapat dibaca"],
    ] as const) {
      const io = ioPalsu();
      expect(await jalankan(["periksa", berkas], io)).toBe(1);
      expect(io.galatan.join("")).toContain(pesan);
    }
  });

  test("kurikulum dengan ruang terlalu besar tetap sah, asesmen dinyatakan tidak tersedia", async () => {
    const io = ioPalsu();
    const lebar = Array.from({ length: 17 }, (_, i) => ({ id: `k${i}`, nama: `K${i}` }));
    io.berkas.set("lebar.json", JSON.stringify({ judul: "Lebar", konsep: lebar }));
    expect(await jalankan(["periksa", "lebar.json"], io)).toBe(0);
    expect(teks(io)).toContain("asesmen adaptif tidak tersedia");
    expect(teks(io)).toContain("17 konsep tanpa soal");
  });
});

describe("peta", () => {
  test("rencana belajar mendahulukan pengulangan prasyarat yang retensinya turun", async () => {
    const io = ioPalsu();
    expect(await jalankan(["peta", "k.json", "s.json", "--rinci"], io)).toBe(0);
    const t = teks(io);
    expect(t).toContain("Peta penguasaan: Pecahan, kelas 4–6  2026-12-21");
    expect(t).toContain("Dikuasai 4 · Perlu diulang 2 · Siap dipelajari 5 · Terkunci 3");
    expect(t).toMatch(/ 1\. ULANG\s+Pecahan senilai\s+Retensi 77%/);
    expect(t).toMatch(/ 2\. ULANG\s+Pecahan pada garis bilangan\s+Retensi 89%/);
    expect(t).toMatch(/Perlu diulang\s+Pecahan senilai\s+retensi 77%, tinjau 2026-12-05/);
    expect(t).not.toContain("\x1b[");
  });

  test("--svg menulis berkas SVG; --json mengeluarkan data terstruktur", async () => {
    const io = ioPalsu();
    expect(
      await jalankan(
        ["peta", "k.json", "s.json", "--svg", "p.svg", "--json", "--tanggal", "2026-12-18"],
        io,
      ),
    ).toBe(0);
    expect(io.berkas.get("p.svg")).toStartWith("<svg");
    const data = JSON.parse(teks(io)) as { tanggal: string; ringkasan: Record<string, number> };
    expect(data.tanggal).toBe("2026-12-18");
    expect(data.ringkasan["perlu-diulang"]).toBe(2);
  });

  test("warna ANSI hanya dipakai bila diminta IO", async () => {
    const io = ioPalsu([], true);
    await jalankan(["peta", "k.json", "s.json", "--svg", "p.svg"], io);
    expect(teks(io)).toContain("\x1b[33m");
    expect(teks(io)).toContain("Peta SVG ditulis ke p.svg.");
  });

  test("tanggal tidak sah dan keadaan yang melanggar prasyarat → kode 1", async () => {
    const io = ioPalsu();
    expect(await jalankan(["peta", "k.json", "s.json", "--tanggal", "2026-02-30"], io)).toBe(1);
    io.berkas.set("x.json", JSON.stringify({ keadaan: ["persen"] }));
    expect(await jalankan(["peta", "k.json", "x.json"], io)).toBe(1);
    expect(io.galatan.join("")).toContain("persen ← desimal");
  });

  test("peringatan riwayat yang diabaikan dikirim ke kanal galat", async () => {
    const io = ioPalsu();
    io.berkas.set(
      "w.json",
      JSON.stringify({ keadaan: [], riwayat: { persen: [{ tanggal: "2026-12-01", nilai: 3 }] } }),
    );
    expect(await jalankan(["peta", "k.json", "w.json"], io)).toBe(0);
    expect(io.galatan.join("")).toContain('Peringatan: Riwayat "persen" diabaikan');
    expect(teks(io)).toMatch(/ 1\. PELAJARI\s+Operasi bilangan cacah/);
  });
});

describe("asesmen", () => {
  test("interaktif: jawaban tak dikenal diminta ulang, hasil dapat disimpan", async () => {
    const io = ioPalsu(["mungkin", ...Array.from({ length: 14 }, () => "y")]);
    expect(await jalankan(["asesmen", "k.json", "--simpan", "hasil.json"], io)).toBe(0);
    const t = teks(io);
    expect(t).toContain("Ketik y untuk benar atau t untuk salah.");
    expect(t).toContain("Hasil asesmen");
    const simpan = JSON.parse(io.berkas.get("hasil.json") ?? "{}") as { keadaan: string[] };
    expect(simpan.keadaan).toHaveLength(14);
    expect(t).toContain("(semua dikuasai)");
  });

  test("interaktif: semua salah menghasilkan keadaan kosong", async () => {
    const io = ioPalsu(Array.from({ length: 14 }, () => "t"));
    expect(await jalankan(["asesmen", "k.json", "--maks", "14"], io)).toBe(0);
    expect(teks(io)).toContain("(belum ada)");
    expect(teks(io)).toMatch(/Siap dipelajari\s+Operasi bilangan cacah\n/);
  });

  test("masukan berakhir di tengah asesmen → kode 1 tanpa menyimpan apa pun", async () => {
    const io = ioPalsu(["y"]);
    expect(await jalankan(["asesmen", "k.json", "--simpan", "hasil.json"], io)).toBe(1);
    expect(io.berkas.has("hasil.json")).toBe(false);
    expect(io.galatan.join("")).toContain("Asesmen dihentikan sebelum selesai");
  });

  test("simulasi dengan benih tetap dapat diulang persis", async () => {
    const a = ioPalsu();
    const b = ioPalsu();
    expect(await jalankan(["asesmen", "k.json", "--simulasi", "s.json", "--benih", "3"], a)).toBe(
      0,
    );
    await jalankan(["asesmen", "k.json", "--simulasi", "s.json", "--benih", "3"], b);
    expect(teks(a)).toBe(teks(b));
    expect(teks(a)).toContain("Mode simulasi: siswa dari s.json, benih 3.");
    expect(teks(a)).toMatch(/Cocok dengan keadaan sebenarnya: (ya|tidak)/);
  });

  test("parameter asesmen yang tidak sah → kode 1", async () => {
    const io = ioPalsu();
    expect(await jalankan(["asesmen", "k.json", "--ambang", "1.5"], io)).toBe(1);
    expect(io.galatan.join("")).toContain("Ambang keyakinan");
  });
});
