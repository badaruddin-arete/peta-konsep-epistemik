/**
 * Asesmen adaptif di atas ruang pengetahuan dengan Basic Local Independence Model (BLIM).
 *
 * Setiap konsep q diuji oleh satu butir. Bila q ∈ K, siswa menjawab benar dengan peluang
 * 1 − β (β = peluang ceroboh); bila q ∉ K, dengan peluang η (η = peluang menebak).
 * Distribusi peluang atas seluruh keadaan diperbarui dengan aturan Bayes setelah tiap
 * jawaban, dan butir berikutnya dipilih dengan aturan belah-dua (half-split): butir yang
 * peluang dijawab benarnya paling dekat ke 0,5, sehingga tiap jawaban memangkas
 * ketidakpastian sebanyak mungkin (Falmagne dkk., 1990).
 */

import {
  BATAS_KEADAAN_BAWAAN,
  dariMasker,
  enumerasiKeadaan,
  keMasker,
  type Ruang,
} from "./ruang.ts";

export class GalatAsesmen extends Error {
  override readonly name = "GalatAsesmen";
}

export interface ParameterBlim {
  /** β: peluang menjawab salah padahal konsep dikuasai. */
  readonly ceroboh: number;
  /** η: peluang menjawab benar padahal konsep belum dikuasai. */
  readonly tebak: number;
}

export const BLIM_BAWAAN: ParameterBlim = Object.freeze({ ceroboh: 0.1, tebak: 0.1 });

export interface OpsiAsesmen {
  readonly parameter?: ParameterBlim;
  /** Asesmen berhenti bila satu keadaan mencapai peluang ini. */
  readonly ambang?: number;
  readonly maksButir?: number;
  readonly batasKeadaan?: number;
}

export interface LangkahAsesmen {
  readonly konsep: string;
  readonly benar: boolean;
  /** Peluang jawaban benar menurut model sebelum siswa menjawab. */
  readonly peluangBenar: number;
  /** Peluang keadaan terkuat setelah jawaban diperhitungkan. */
  readonly keyakinan: number;
}

export interface HasilAsesmen {
  readonly keadaan: readonly string[];
  readonly keyakinan: number;
  readonly langkah: readonly LangkahAsesmen[];
  /** Peluang marginal tiap konsep dikuasai. */
  readonly marginal: ReadonlyMap<string, number>;
  readonly entropiBit: number;
}

function periksaParameter(p: ParameterBlim): void {
  for (const [nama, nilai] of [
    ["ceroboh", p.ceroboh],
    ["tebak", p.tebak],
  ] as const) {
    if (!(nilai >= 0 && nilai < 0.5)) {
      throw new GalatAsesmen(`Parameter ${nama} harus di [0; 0,5), diterima ${nilai}.`);
    }
  }
}

/** Sesi asesmen bertahap; cocok untuk antarmuka interaktif yang menunggu jawaban siswa. */
export class SesiAsesmen {
  readonly #r: Ruang;
  readonly #p: ParameterBlim;
  readonly #ambang: number;
  readonly #maks: number;
  readonly #keadaan: readonly bigint[];
  #peluang: Float64Array;
  readonly #ditanya = new Set<string>();
  readonly #langkah: LangkahAsesmen[] = [];

  constructor(r: Ruang, opsi: OpsiAsesmen = {}) {
    this.#r = r;
    this.#p = opsi.parameter ?? BLIM_BAWAAN;
    periksaParameter(this.#p);
    this.#ambang = opsi.ambang ?? 0.9;
    if (!(this.#ambang > 0 && this.#ambang <= 1)) {
      throw new GalatAsesmen(`Ambang keyakinan harus di (0; 1], diterima ${this.#ambang}.`);
    }
    this.#maks = opsi.maksButir ?? r.urutan.length;
    if (!Number.isInteger(this.#maks) || this.#maks < 0) {
      throw new GalatAsesmen(`maksButir harus bilangan bulat ≥ 0, diterima ${this.#maks}.`);
    }
    this.#keadaan = enumerasiKeadaan(r, opsi.batasKeadaan ?? BATAS_KEADAAN_BAWAAN);
    this.#peluang = new Float64Array(this.#keadaan.length).fill(1 / this.#keadaan.length);
  }

  /** Peluang jawaban benar untuk konsep q menurut distribusi saat ini. */
  peluangBenar(q: string): number {
    const b = keMasker(this.#r, [q]);
    let kuasai = 0;
    this.#keadaan.forEach((m, i) => {
      if ((m & b) !== 0n) {
        kuasai += this.#peluang[i] ?? 0;
      }
    });
    return kuasai * (1 - this.#p.ceroboh) + (1 - kuasai) * this.#p.tebak;
  }

  #terkuat(): { indeks: number; peluang: number } {
    let indeks = 0;
    let peluang = -1;
    this.#peluang.forEach((p, i) => {
      if (p > peluang) {
        indeks = i;
        peluang = p;
      }
    });
    return { indeks, peluang };
  }

  get keyakinan(): number {
    return this.#terkuat().peluang;
  }

  get selesai(): boolean {
    return this.butirBerikut() === null;
  }

  /** Butir berikutnya menurut aturan belah-dua, atau null bila asesmen selesai. */
  butirBerikut(): string | null {
    if (this.#ditanya.size >= this.#maks || this.keyakinan >= this.#ambang) {
      return null;
    }
    let terbaik: string | null = null;
    let jarak = Number.POSITIVE_INFINITY;
    for (const q of this.#r.urutan) {
      if (this.#ditanya.has(q)) {
        continue;
      }
      const d = Math.abs(this.peluangBenar(q) - 0.5);
      if (d < jarak - 1e-12) {
        terbaik = q;
        jarak = d;
      }
    }
    return terbaik;
  }

  /** Mencatat jawaban untuk butir yang sedang diajukan. */
  jawab(benar: boolean): void {
    const q = this.butirBerikut();
    if (q === null) {
      throw new GalatAsesmen("Asesmen sudah selesai; tidak ada butir yang menunggu jawaban.");
    }
    const peluangBenar = this.peluangBenar(q);
    const b = keMasker(this.#r, [q]);
    const baru = new Float64Array(this.#peluang.length);
    let total = 0;
    this.#keadaan.forEach((m, i) => {
      const kuasai = (m & b) !== 0n;
      const pBenar = kuasai ? 1 - this.#p.ceroboh : this.#p.tebak;
      const v = (this.#peluang[i] ?? 0) * (benar ? pBenar : 1 - pBenar);
      baru[i] = v;
      total += v;
    });
    if (total <= 0) {
      throw new GalatAsesmen(
        "Pola jawaban mustahil di bawah model tanpa galat; naikkan parameter ceroboh atau tebak.",
      );
    }
    this.#peluang = baru.map((v) => v / total);
    this.#ditanya.add(q);
    this.#langkah.push({ konsep: q, benar, peluangBenar, keyakinan: this.keyakinan });
  }

  hasil(): HasilAsesmen {
    const { indeks, peluang } = this.#terkuat();
    const marginal = new Map<string, number>();
    this.#r.urutan.forEach((q, j) => {
      const b = 1n << BigInt(j);
      let s = 0;
      this.#keadaan.forEach((m, i) => {
        if ((m & b) !== 0n) {
          s += this.#peluang[i] ?? 0;
        }
      });
      marginal.set(q, s);
    });
    let entropiBit = 0;
    for (const p of this.#peluang) {
      if (p > 0) {
        entropiBit -= p * Math.log2(p);
      }
    }
    return {
      keadaan: dariMasker(this.#r, this.#keadaan[indeks] ?? 0n),
      keyakinan: peluang,
      langkah: [...this.#langkah],
      marginal,
      entropiBit,
    };
  }
}

/** Menjalankan asesmen hingga selesai dengan fungsi penjawab (siswa nyata atau simulasi). */
export function jalankanAsesmen(
  r: Ruang,
  penjawab: (konsep: string) => boolean,
  opsi: OpsiAsesmen = {},
): HasilAsesmen {
  const sesi = new SesiAsesmen(r, opsi);
  for (let q = sesi.butirBerikut(); q !== null; q = sesi.butirBerikut()) {
    sesi.jawab(penjawab(q));
  }
  return sesi.hasil();
}

/** Siswa simulasi yang menjawab menurut BLIM dari keadaan sebenarnya. */
export function siswaSimulasi(
  keadaanSebenarnya: ReadonlySet<string>,
  parameter: ParameterBlim,
  acak: () => number,
): (konsep: string) => boolean {
  return (q) => (keadaanSebenarnya.has(q) ? acak() >= parameter.ceroboh : acak() < parameter.tebak);
}
