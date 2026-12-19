/**
 * Ruang pengetahuan kuasi-ordinal (Doignon & Falmagne, 1985; Falmagne dkk., 1990).
 *
 * Keadaan pengetahuan K ⊆ Q adalah himpunan konsep yang dikuasai siswa. Bila relasi duga
 * diturunkan dari prasyarat, keadaan yang sah tepat himpunan yang tertutup ke bawah: setiap
 * konsep di K membawa seluruh prasyaratnya. Keluarga ini tertutup terhadap gabungan dan
 * irisan, dan setiap keadaan selain Q punya pinggir luar tak kosong (sifat ruang belajar).
 */

import { indeksKonsep, type Kurikulum, urutanTopologis } from "./kurikulum.ts";

export class GalatRuang extends Error {
  override readonly name = "GalatRuang";
}

export const BATAS_KEADAAN_BAWAAN = 50_000;

/** Representasi ringkas: konsep ke-i (urutan topologis) ↔ bit ke-i dari bigint. */
export interface Ruang {
  readonly kurikulum: Kurikulum;
  readonly urutan: readonly string[];
  readonly posisi: ReadonlyMap<string, number>;
  /** Untuk konsep ke-i: masker bit prasyarat langsungnya. */
  readonly maskerPrasyarat: readonly bigint[];
}

export function bangunRuang(k: Kurikulum): Ruang {
  const urutan = urutanTopologis(k);
  const posisi = new Map(urutan.map((id, i) => [id, i]));
  const indeks = indeksKonsep(k);
  const maskerPrasyarat = urutan.map((id) =>
    (indeks.get(id)?.prasyarat ?? []).reduce((m, p) => m | (1n << BigInt(posisi.get(p) ?? 0)), 0n),
  );
  return { kurikulum: k, urutan, posisi, maskerPrasyarat };
}

const bit = (i: number): bigint => 1n << BigInt(i);

/** Himpunan id → masker; melempar galat bila ada id yang tidak dikenal. */
export function keMasker(r: Ruang, ids: Iterable<string>): bigint {
  let m = 0n;
  for (const id of ids) {
    const i = r.posisi.get(id);
    if (i === undefined) {
      throw new GalatRuang(`Konsep tidak dikenal: "${id}".`);
    }
    m |= bit(i);
  }
  return m;
}

/** Masker → daftar id dalam urutan topologis. */
export function dariMasker(r: Ruang, m: bigint): string[] {
  return r.urutan.filter((_, i) => (m & bit(i)) !== 0n);
}

/** Benar bila masker tertutup ke bawah terhadap relasi prasyarat. */
export function adalahKeadaan(r: Ruang, m: bigint): boolean {
  return r.maskerPrasyarat.every((p, i) => (m & bit(i)) === 0n || (m & p) === p);
}

/** Pinggir luar: konsep di luar K yang seluruh prasyaratnya sudah di K (siap dipelajari). */
export function pinggirLuar(r: Ruang, m: bigint): string[] {
  return r.urutan.filter((_, i) => {
    const p = r.maskerPrasyarat[i] ?? 0n;
    return (m & bit(i)) === 0n && (m & p) === p;
  });
}

/** Pinggir dalam: konsep di K yang bukan prasyarat konsep lain di K (dikuasai paling akhir). */
export function pinggirDalam(r: Ruang, m: bigint): string[] {
  return r.urutan.filter((_, i) => {
    if ((m & bit(i)) === 0n) {
      return false;
    }
    return r.maskerPrasyarat.every((p, j) => j === i || (m & bit(j)) === 0n || (p & bit(i)) === 0n);
  });
}

/**
 * Menyebutkan seluruh keadaan pengetahuan. Setiap himpunan tertutup ke bawah dibangun tepat
 * sekali dengan memutuskan konsep satu per satu dalam urutan topologis.
 */
export function enumerasiKeadaan(r: Ruang, batas: number = BATAS_KEADAAN_BAWAAN): bigint[] {
  const n = r.urutan.length;
  let lapisan: bigint[] = [0n];
  for (let i = 0; i < n; i++) {
    const p = r.maskerPrasyarat[i] ?? 0n;
    const berikut: bigint[] = [];
    for (const m of lapisan) {
      berikut.push(m);
      if ((m & p) === p) {
        berikut.push(m | bit(i));
      }
    }
    if (berikut.length > batas) {
      throw new GalatRuang(
        `Ruang pengetahuan melebihi ${batas} keadaan; pecah kurikulum menjadi beberapa domain.`,
      );
    }
    lapisan = berikut;
  }
  return lapisan;
}

/** Banyak anggota masker. */
export function ukuran(m: bigint): number {
  let n = 0;
  let x = m;
  while (x > 0n) {
    x &= x - 1n;
    n++;
  }
  return n;
}
