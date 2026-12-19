import { describe, expect, test } from "bun:test";
import * as fc from "fast-check";
import { bacaKurikulum } from "../src/inti/kurikulum.ts";
import { susunPeta } from "../src/inti/peta.ts";
import { bungkus, gambarPeta, lolosXml, pangkas, tanggalPanjang } from "../src/inti/svg.ts";
import { kecil, kurikulumArb } from "./bantu.ts";

/** Pemeriksa sederhana: setiap tag pembuka punya penutup yang cocok, dalam urutan benar. */
function tagSeimbang(svg: string): boolean {
  const tumpukan: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z][\w-]*)[^>]*?(\/?)>/g)) {
    const [, tutup, nama, swa] = m;
    if (swa === "/") {
      continue;
    }
    if (tutup === "/") {
      if (tumpukan.pop() !== nama) {
        return false;
      }
    } else {
      tumpukan.push(nama ?? "");
    }
  }
  return tumpukan.length === 0;
}

const riwayat = {
  a: [{ tanggal: "2026-01-01", nilai: 3 as const }],
};

describe("lolosXml dan pangkas", () => {
  test("kelima karakter khusus XML diloloskan", () => {
    expect(lolosXml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;",
    );
  });
  test("pangkas menghormati batas dan merapikan spasi", () => {
    expect(pangkas("  Pecahan   senilai ", 30)).toBe("Pecahan senilai");
    expect(pangkas("Penjumlahan pecahan berpenyebut beda", 12)).toBe("Penjumlahan…");
    expect([...pangkas("😀😀😀😀😀", 3)]).toHaveLength(3);
  });
});

describe("tanggalPanjang", () => {
  test("menulis tanggal ISO dengan nama bulan Indonesia", () => {
    expect(tanggalPanjang("2026-12-21")).toBe("21 Desember 2026");
    expect(tanggalPanjang("2027-01-04")).toBe("4 Januari 2027");
    expect(tanggalPanjang("2026-05-09", true)).toBe("9 Mei");
    expect(tanggalPanjang("2026-08-17", true)).toBe("17 Agu");
  });
});

describe("bungkus", () => {
  test("nama pendek tetap satu baris", () => {
    expect(bungkus("Pecahan senilai", 25)).toEqual(["Pecahan senilai"]);
  });
  test("nama panjang dipecah di batas kata", () => {
    expect(bungkus("Jumlah pecahan berpenyebut sama", 25)).toEqual([
      "Jumlah pecahan",
      "berpenyebut sama",
    ]);
  });
  test("sisa teks setelah baris terakhir dipangkas dengan elipsis", () => {
    expect(bungkus("satu dua tiga empat lima enam", 9)).toEqual(["satu dua", "tiga emp…"]);
  });
  test("kata tunggal yang terlalu panjang dipangkas", () => {
    expect(bungkus("Supercalifragilistik", 8)).toEqual(["Superca…"]);
  });
  test("teks kosong menghasilkan daftar kosong", () => {
    expect(bungkus("   ", 10)).toEqual([]);
  });
});

describe("gambarPeta", () => {
  const k = kecil();
  const peta = susunPeta(k, { keadaan: ["a"], riwayat }, "2026-01-02");
  const svg = gambarPeta(k, peta);

  test("dokumen SVG mandiri yang dapat diakses pembaca layar", () => {
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-labelledby="pke-judul pke-desk"');
    expect(svg).toContain('<title id="pke-judul">Peta penguasaan: Uji</title>');
    expect(svg).toContain("1 dikuasai, 0 perlu diulang, 2 siap dipelajari, 1 terkunci");
    expect(svg).toMatch(/Langkah pertama: pelajari [A-Z][^.<]*\./);
    expect(svg).not.toMatch(/Langkah pertama: \w+ [a-z0-9-]+\./);
    expect(tagSeimbang(svg)).toBe(true);
    expect(svg).not.toMatch(/<script|NaN|undefined|https?:\/\/(?!www\.w3\.org)/);
  });

  test("status ditandai dengan atribut, label teks, dan gaya garis, bukan warna saja", () => {
    expect(svg).toContain('data-id="a" data-status="dikuasai"');
    expect(svg).toContain('data-id="b" data-status="siap"');
    expect(svg).toContain('data-id="d" data-status="terkunci"');
    expect(svg).toContain("tinjau 4 Jan");
    expect(svg).toContain("siap, membuka 1 konsep");
    expect(svg).toMatch(/data-status="terkunci">.*stroke-dasharray="5 4"/);
  });

  test("lencana urutan rencana muncul pada konsep yang direncanakan saja", () => {
    expect(svg.match(/class="lencana"/g)).toHaveLength(peta.rencana.length);
  });

  test("konsep perlu-diulang menampilkan retensi dan batang retensi", () => {
    const p = susunPeta(k, { keadaan: ["a"], riwayat }, "2026-01-07");
    const s = gambarPeta(k, p);
    expect(s).toContain('data-status="perlu-diulang"');
    expect(s).toMatch(/retensi \d+%/);
  });

  test("nama konsep berbahaya diloloskan, bukan disisipkan mentah", () => {
    const jahat = bacaKurikulum({
      judul: "<script>alert(1)</script>",
      konsep: [{ id: "x", nama: `"><script>alert(1)</script>` }],
    });
    const s = gambarPeta(jahat, susunPeta(jahat, { keadaan: [], riwayat: {} }, "2026-01-01"));
    expect(s).not.toContain("<script>");
    expect(s).toContain("&lt;script&gt;");
    expect(tagSeimbang(s)).toBe(true);
  });

  test("keluaran deterministik", () => {
    expect(gambarPeta(k, peta)).toBe(svg);
  });
});

describe("sifat renderer (uji properti)", () => {
  test("setiap konsep tergambar tepat sekali dan dokumen selalu seimbang", () => {
    fc.assert(
      fc.property(kurikulumArb(10), (kur) => {
        const s = gambarPeta(kur, susunPeta(kur, { keadaan: [], riwayat: {} }, "2026-03-01"));
        return (
          tagSeimbang(s) &&
          !s.includes("NaN") &&
          kur.konsep.every((c) => s.split(`data-id="${c.id}"`).length === 2)
        );
      }),
    );
  });
});
