/**
 * Tata letak berlapis untuk diagram Hasse relasi prasyarat (gaya Sugiyama).
 *
 * Lapis sebuah konsep adalah panjang jalur prasyarat terpanjang yang berakhir di konsep itu,
 * sehingga semua sisi mengarah dari kiri ke kanan. Urutan dalam lapis disusun dengan
 * heuristik barisentrik yang disapu bolak-balik; susunan dengan persilangan sisi paling
 * sedikit yang pernah ditemukan dipertahankan, jadi hasilnya tidak pernah lebih buruk dari
 * urutan awal. Seluruh proses deterministik.
 */

import { indeksKonsep, type Kurikulum, sisiHasse, urutanTopologis } from "./kurikulum.ts";

export interface Simpul {
  readonly id: string;
  readonly lapis: number;
  readonly urut: number;
  readonly x: number;
  readonly y: number;
}

export interface UkuranTataLetak {
  readonly lebarSimpul: number;
  readonly tinggiSimpul: number;
  readonly jarakLapis: number;
  readonly jarakBaris: number;
  readonly tepi: number;
}

export const UKURAN_BAWAAN: UkuranTataLetak = Object.freeze({
  lebarSimpul: 224,
  tinggiSimpul: 72,
  jarakLapis: 76,
  jarakBaris: 18,
  tepi: 32,
});

export interface TataLetak {
  readonly simpul: ReadonlyMap<string, Simpul>;
  readonly lapisan: readonly (readonly string[])[];
  readonly sisi: readonly (readonly [string, string])[];
  readonly lebar: number;
  readonly tinggi: number;
  readonly ukuran: UkuranTataLetak;
  readonly persilangan: number;
}

const SAPUAN = 12;

/** Banyak persilangan antara sisi yang menghubungkan lapis bertetangga. */
export function hitungPersilangan(
  lapisan: readonly (readonly string[])[],
  sisi: readonly (readonly [string, string])[],
): number {
  const lapisDari = new Map<string, number>();
  const posisi = new Map<string, number>();
  lapisan.forEach((l, i) => {
    l.forEach((id, j) => {
      lapisDari.set(id, i);
      posisi.set(id, j);
    });
  });
  let total = 0;
  for (let i = 0; i + 1 < lapisan.length; i++) {
    const antar = sisi
      .filter(([a, b]) => lapisDari.get(a) === i && lapisDari.get(b) === i + 1)
      .map(([a, b]) => [posisi.get(a) ?? 0, posisi.get(b) ?? 0] as const);
    for (let p = 0; p < antar.length; p++) {
      for (let q = p + 1; q < antar.length; q++) {
        const [a1, b1] = antar[p] ?? [0, 0];
        const [a2, b2] = antar[q] ?? [0, 0];
        if ((a1 - a2) * (b1 - b2) < 0) {
          total++;
        }
      }
    }
  }
  return total;
}

function susunUlang(
  lapis: readonly string[],
  tetangga: ReadonlyMap<string, readonly string[]>,
  posisiAcuan: ReadonlyMap<string, number>,
): string[] {
  const kunci = lapis.map((id, i) => {
    const pos = (tetangga.get(id) ?? [])
      .map((t) => posisiAcuan.get(t))
      .filter((p): p is number => p !== undefined);
    const bari = pos.length > 0 ? pos.reduce((a, b) => a + b, 0) / pos.length : i;
    return { id, bari, i };
  });
  kunci.sort((a, b) => a.bari - b.bari || a.i - b.i);
  return kunci.map((x) => x.id);
}

const petaPosisi = (lapisan: readonly (readonly string[])[]): Map<string, number> =>
  new Map(lapisan.flatMap((l) => l.map((id, j) => [id, j] as const)));

/**
 * Penyempurnaan transposisi: menukar dua simpul bertetangga dalam satu lapis selama
 * penukaran itu benar-benar mengurangi persilangan. Tidak pernah memperburuk hasil.
 */
function tukarBertetangga(
  lapisan: readonly (readonly string[])[],
  sisi: readonly (readonly [string, string])[],
): string[][] {
  const hasil = lapisan.map((l) => [...l]);
  let skor = hitungPersilangan(hasil, sisi);
  let membaik = true;
  for (let putaran = 0; membaik && putaran < SAPUAN; putaran++) {
    membaik = false;
    for (const l of hasil) {
      for (let j = 0; j + 1 < l.length; j++) {
        const a = l[j] as string;
        const b = l[j + 1] as string;
        l[j] = b;
        l[j + 1] = a;
        const baru = hitungPersilangan(hasil, sisi);
        if (baru < skor) {
          skor = baru;
          membaik = true;
        } else {
          l[j] = a;
          l[j + 1] = b;
        }
      }
    }
  }
  return hasil;
}

/**
 * Sapuan barisentris bolak-balik (Sugiyama): tiap lapis diurutkan ulang menurut rerata
 * posisi tetangga di lapis sebelah. Urutan dengan persilangan paling sedikit dipertahankan.
 */
function sapuanBarisentris(
  awal: readonly (readonly string[])[],
  sisi: readonly (readonly [string, string])[],
): string[][] {
  const pendahulu = new Map<string, string[]>();
  const penerus = new Map<string, string[]>();
  for (const [a, b] of sisi) {
    pendahulu.set(b, [...(pendahulu.get(b) ?? []), a]);
    penerus.set(a, [...(penerus.get(a) ?? []), b]);
  }
  const n = awal.length;
  let lapisan = awal.map((l) => [...l]);
  let terbaik = awal.map((l) => [...l]);
  let skor = hitungPersilangan(terbaik, sisi);
  for (let s = 0; s < SAPUAN && skor > 0; s++) {
    const turun = s % 2 === 0;
    const tetangga = turun ? pendahulu : penerus;
    for (let t = 1; t < n; t++) {
      const i = turun ? t : n - 1 - t;
      const posisi = petaPosisi(lapisan);
      lapisan = lapisan.map((l, j) => (j === i ? susunUlang(l, tetangga, posisi) : l));
    }
    const baru = hitungPersilangan(lapisan, sisi);
    if (baru < skor) {
      skor = baru;
      terbaik = lapisan.map((l) => [...l]);
    }
  }
  return terbaik;
}

/** Menghitung tata letak kiri-ke-kanan untuk seluruh konsep kurikulum. */
export function aturTataLetak(k: Kurikulum, ukuran: UkuranTataLetak = UKURAN_BAWAAN): TataLetak {
  const indeks = indeksKonsep(k);
  const lapisDari = new Map<string, number>();
  for (const id of urutanTopologis(k)) {
    const pr = indeks.get(id)?.prasyarat ?? [];
    lapisDari.set(id, pr.length === 0 ? 0 : 1 + Math.max(...pr.map((p) => lapisDari.get(p) ?? 0)));
  }
  const banyakLapis = Math.max(...lapisDari.values()) + 1;
  const lapisan: string[][] = Array.from({ length: banyakLapis }, () => []);
  for (const id of urutanTopologis(k)) {
    lapisan[lapisDari.get(id) ?? 0]?.push(id);
  }
  const sisi = sisiHasse(k);
  const terbaik = tukarBertetangga(sapuanBarisentris(lapisan, sisi), sisi);
  const skor = hitungPersilangan(terbaik, sisi);
  const { lebarSimpul, tinggiSimpul, jarakLapis, jarakBaris, tepi } = ukuran;
  const barisMaks = Math.max(...terbaik.map((l) => l.length));
  const tinggiIsi = barisMaks * tinggiSimpul + (barisMaks - 1) * jarakBaris;
  const simpul = new Map<string, Simpul>();
  terbaik.forEach((l, i) => {
    const tinggiLapis = l.length * tinggiSimpul + (l.length - 1) * jarakBaris;
    const geser = (tinggiIsi - tinggiLapis) / 2;
    l.forEach((id, j) => {
      simpul.set(id, {
        id,
        lapis: i,
        urut: j,
        x: tepi + i * (lebarSimpul + jarakLapis),
        y: tepi + geser + j * (tinggiSimpul + jarakBaris),
      });
    });
  });
  return {
    simpul,
    lapisan: terbaik,
    sisi,
    lebar: 2 * tepi + banyakLapis * lebarSimpul + (banyakLapis - 1) * jarakLapis,
    tinggi: 2 * tepi + tinggiIsi,
    ukuran,
    persilangan: skor,
  };
}
