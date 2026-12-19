/**
 * Domain pengetahuan: himpunan konsep Q beserta relasi prasyarat.
 *
 * Dalam Knowledge Space Theory (Doignon & Falmagne, 1985), relasi prasyarat yang refleksif
 * dan transitif disebut relasi duga (surmise relation): bila konsep b mensyaratkan a, maka
 * siswa yang menguasai b diduga juga menguasai a. Modul ini memvalidasi masukan kurikulum
 * dan menyiapkan urutan topologis serta reduksi transitif (diagram Hasse) untuk modul lain.
 */

export interface Konsep {
  readonly id: string;
  readonly nama: string;
  readonly prasyarat: readonly string[];
  readonly soal?: string;
}

export interface Kurikulum {
  readonly judul: string;
  readonly konsep: readonly Konsep[];
}

export class GalatKurikulum extends Error {
  override readonly name = "GalatKurikulum";
}

export const BATAS_KONSEP = 120;
const POLA_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const PANJANG_NAMA_MAKS = 120;
const PANJANG_SOAL_MAKS = 600;

const objek = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

function teks(nilai: unknown, lokasi: string, maks: number): string {
  if (typeof nilai !== "string" || nilai.trim() === "") {
    throw new GalatKurikulum(`${lokasi} wajib berupa teks tidak kosong.`);
  }
  if (nilai.length > maks) {
    throw new GalatKurikulum(`${lokasi} melebihi ${maks} karakter.`);
  }
  return nilai.trim();
}

function bacaKonsep(mentah: unknown, i: number): Konsep {
  const lokasi = `konsep[${i}]`;
  if (!objek(mentah)) {
    throw new GalatKurikulum(`${lokasi} harus berupa objek.`);
  }
  const id = mentah["id"];
  if (typeof id !== "string" || !POLA_ID.test(id)) {
    throw new GalatKurikulum(
      `${lokasi}.id harus huruf kecil, angka, atau tanda hubung (maks. 48 karakter).`,
    );
  }
  const prasyarat = mentah["prasyarat"] ?? [];
  if (!Array.isArray(prasyarat) || prasyarat.some((p) => typeof p !== "string")) {
    throw new GalatKurikulum(`${lokasi}.prasyarat harus berupa daftar id konsep.`);
  }
  const konsep: Konsep = {
    id,
    nama: teks(mentah["nama"], `${lokasi}.nama`, PANJANG_NAMA_MAKS),
    prasyarat: [...(prasyarat as string[])],
  };
  if (mentah["soal"] === undefined) {
    return konsep;
  }
  return { ...konsep, soal: teks(mentah["soal"], `${lokasi}.soal`, PANJANG_SOAL_MAKS) };
}

function periksaIdUnik(konsep: readonly Konsep[]): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const k of konsep) {
    if (ids.has(k.id)) {
      throw new GalatKurikulum(`id konsep ganda: "${k.id}".`);
    }
    ids.add(k.id);
  }
  return ids;
}

function periksaPrasyarat(k: Konsep, ids: ReadonlySet<string>): void {
  if (new Set(k.prasyarat).size !== k.prasyarat.length) {
    throw new GalatKurikulum(`Prasyarat ganda pada konsep "${k.id}".`);
  }
  for (const p of k.prasyarat) {
    if (p === k.id) {
      throw new GalatKurikulum(`Konsep "${k.id}" tidak boleh menjadi prasyarat dirinya sendiri.`);
    }
    if (!ids.has(p)) {
      throw new GalatKurikulum(`Konsep "${k.id}" merujuk prasyarat yang tidak ada: "${p}".`);
    }
  }
}

/** Memvalidasi data mentah (misalnya hasil JSON.parse) menjadi kurikulum yang sah. */
export function bacaKurikulum(data: unknown): Kurikulum {
  if (!objek(data)) {
    throw new GalatKurikulum("Kurikulum harus berupa objek JSON.");
  }
  const judul = teks(data["judul"], "judul", PANJANG_NAMA_MAKS);
  const daftar = data["konsep"];
  if (!Array.isArray(daftar) || daftar.length === 0) {
    throw new GalatKurikulum("konsep wajib berupa daftar yang tidak kosong.");
  }
  if (daftar.length > BATAS_KONSEP) {
    throw new GalatKurikulum(`Jumlah konsep melebihi batas ${BATAS_KONSEP}.`);
  }
  const konsep = daftar.map(bacaKonsep);
  const ids = periksaIdUnik(konsep);
  for (const k of konsep) {
    periksaPrasyarat(k, ids);
  }
  const hasil: Kurikulum = { judul, konsep };
  urutanTopologis(hasil);
  return hasil;
}

/** Peta id → konsep. */
export function indeksKonsep(k: Kurikulum): ReadonlyMap<string, Konsep> {
  return new Map(k.konsep.map((c) => [c.id, c]));
}

/**
 * Urutan topologis (Kahn) yang stabil terhadap urutan deklarasi.
 * Melempar GalatKurikulum berisi jalur siklus bila relasi prasyarat memuat siklus.
 */
export function urutanTopologis(k: Kurikulum): string[] {
  const sisa = new Map(k.konsep.map((c) => [c.id, c.prasyarat.length]));
  const pengikut = new Map<string, string[]>(k.konsep.map((c) => [c.id, []]));
  for (const c of k.konsep) {
    for (const p of c.prasyarat) {
      pengikut.get(p)?.push(c.id);
    }
  }
  const hasil: string[] = [];
  const siap = k.konsep.filter((c) => c.prasyarat.length === 0).map((c) => c.id);
  const urutanAsal = new Map(k.konsep.map((c, i) => [c.id, i]));
  while (siap.length > 0) {
    siap.sort((a, b) => (urutanAsal.get(a) ?? 0) - (urutanAsal.get(b) ?? 0));
    const id = siap.shift() as string;
    hasil.push(id);
    for (const n of pengikut.get(id) ?? []) {
      const tersisa = (sisa.get(n) ?? 0) - 1;
      sisa.set(n, tersisa);
      if (tersisa === 0) {
        siap.push(n);
      }
    }
  }
  if (hasil.length !== k.konsep.length) {
    throw new GalatKurikulum(`Relasi prasyarat memuat siklus: ${cariSiklus(k).join(" → ")}.`);
  }
  return hasil;
}

function cariSiklus(k: Kurikulum): string[] {
  const indeks = indeksKonsep(k);
  const warna = new Map<string, 0 | 1 | 2>();
  const tumpukan: string[] = [];
  const kunjungi = (id: string): string[] | null => {
    warna.set(id, 1);
    tumpukan.push(id);
    for (const p of indeks.get(id)?.prasyarat ?? []) {
      if (warna.get(p) === 1) {
        return [...tumpukan.slice(tumpukan.indexOf(p)), p];
      }
      if (warna.get(p) === undefined) {
        const s = kunjungi(p);
        if (s !== null) {
          return s;
        }
      }
    }
    tumpukan.pop();
    warna.set(id, 2);
    return null;
  };
  for (const c of k.konsep) {
    if (warna.get(c.id) === undefined) {
      const s = kunjungi(c.id);
      if (s !== null) {
        return s.reverse();
      }
    }
  }
  return [];
}

/** Semua prasyarat langsung maupun tak langsung dari konsep id. */
export function leluhur(k: Kurikulum, id: string): Set<string> {
  const indeks = indeksKonsep(k);
  const hasil = new Set<string>();
  const antre = [...(indeks.get(id)?.prasyarat ?? [])];
  while (antre.length > 0) {
    const p = antre.pop() as string;
    if (!hasil.has(p)) {
      hasil.add(p);
      antre.push(...(indeks.get(p)?.prasyarat ?? []));
    }
  }
  return hasil;
}

/** Banyak konsep yang (langsung atau tak langsung) mensyaratkan id. */
export function banyakPenerus(k: Kurikulum, id: string): number {
  return k.konsep.filter((c) => c.id !== id && leluhur(k, c.id).has(id)).length;
}

/**
 * Reduksi transitif: membuang sisi a → c bila sudah tersirat oleh a → b → c.
 * Hasilnya adalah sisi diagram Hasse dari relasi duga, dalam bentuk [prasyarat, konsep].
 */
export function sisiHasse(k: Kurikulum): Array<readonly [string, string]> {
  const sisi: Array<readonly [string, string]> = [];
  for (const c of k.konsep) {
    const tidakLangsung = new Set<string>();
    for (const p of c.prasyarat) {
      for (const l of leluhur(k, p)) {
        tidakLangsung.add(l);
      }
    }
    for (const p of c.prasyarat) {
      if (!tidakLangsung.has(p)) {
        sisi.push([p, c.id]);
      }
    }
  }
  return sisi;
}
