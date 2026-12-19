/**
 * Peta penguasaan: menggabungkan keadaan pengetahuan (KST) dengan model memori (FSRS-5).
 *
 * Keadaan pengetahuan menjawab "apa yang sudah dikuasai"; FSRS menjawab "apa yang mulai
 * terlupa". Gabungannya memberi empat status per konsep dan satu rencana belajar:
 * ulangi dulu prasyarat yang retensinya turun, lalu pelajari konsep di pinggir luar yang
 * membuka paling banyak konsep lanjutan.
 */

import { type Nilai, nomorHari, retensi, type Tinjauan, tinjauUlang } from "./fsrs.ts";
import { banyakPenerus, indeksKonsep, type Kurikulum } from "./kurikulum.ts";
import { adalahKeadaan, bangunRuang, keMasker, pinggirLuar } from "./ruang.ts";

export type Status = "dikuasai" | "perlu-diulang" | "siap" | "terkunci";

export const URUTAN_STATUS: readonly Status[] = ["dikuasai", "perlu-diulang", "siap", "terkunci"];

export class GalatSiswa extends Error {
  override readonly name = "GalatSiswa";
}

export interface DataSiswa {
  readonly keadaan: readonly string[];
  readonly riwayat: Readonly<Record<string, readonly Tinjauan[]>>;
}

export interface StatusKonsep {
  readonly id: string;
  readonly nama: string;
  readonly status: Status;
  /** Peluang ingat pada tanggal peta; null bila belum ada riwayat tinjauan. */
  readonly retensi: number | null;
  readonly jatuhTempo: string | null;
  /** Prasyarat langsung yang perlu diulang sebelum konsep ini dipelajari. */
  readonly fondasiRapuh: readonly string[];
  readonly penerus: number;
}

export interface LangkahRencana {
  readonly aksi: "ulang" | "pelajari";
  readonly id: string;
  readonly alasan: string;
}

export interface Peta {
  readonly judul: string;
  readonly tanggal: string;
  readonly konsep: readonly StatusKonsep[];
  readonly rencana: readonly LangkahRencana[];
  readonly ringkasan: Readonly<Record<Status, number>>;
  readonly peringatan: readonly string[];
}

const objek = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

function bacaRiwayat(id: string, mentah: unknown): Tinjauan[] {
  if (!Array.isArray(mentah) || mentah.length === 0) {
    throw new GalatSiswa(`riwayat["${id}"] harus berupa daftar tinjauan yang tidak kosong.`);
  }
  return mentah.map((t, i) => {
    const lokasi = `riwayat["${id}"][${i}]`;
    if (!objek(t) || typeof t["tanggal"] !== "string") {
      throw new GalatSiswa(`${lokasi} harus memuat tanggal (YYYY-MM-DD) dan nilai (1–4).`);
    }
    const nilai = t["nilai"];
    if (nilai !== 1 && nilai !== 2 && nilai !== 3 && nilai !== 4) {
      throw new GalatSiswa(`${lokasi}.nilai harus 1, 2, 3, atau 4.`);
    }
    return { tanggal: t["tanggal"], nilai: nilai as Nilai };
  });
}

/** Memvalidasi data siswa terhadap kurikulum. Tidak ada data identitas yang dibutuhkan. */
export function bacaSiswa(data: unknown, k: Kurikulum): DataSiswa {
  if (!objek(data)) {
    throw new GalatSiswa("Data siswa harus berupa objek JSON.");
  }
  const indeks = indeksKonsep(k);
  const keadaan = data["keadaan"] ?? [];
  if (!Array.isArray(keadaan) || keadaan.some((x) => typeof x !== "string")) {
    throw new GalatSiswa("keadaan harus berupa daftar id konsep yang dikuasai.");
  }
  for (const id of keadaan as string[]) {
    if (!indeks.has(id)) {
      throw new GalatSiswa(`keadaan memuat konsep yang tidak ada di kurikulum: "${id}".`);
    }
  }
  const riwayatMentah = data["riwayat"] ?? {};
  if (!objek(riwayatMentah)) {
    throw new GalatSiswa("riwayat harus berupa objek: id konsep → daftar tinjauan.");
  }
  const riwayat: Record<string, readonly Tinjauan[]> = {};
  for (const [id, daftar] of Object.entries(riwayatMentah)) {
    if (!indeks.has(id)) {
      throw new GalatSiswa(`riwayat memuat konsep yang tidak ada di kurikulum: "${id}".`);
    }
    riwayat[id] = bacaRiwayat(id, daftar);
  }
  return { keadaan: [...new Set(keadaan as string[])], riwayat };
}

interface Memori {
  readonly retensi: number;
  readonly jatuhTempo: string;
  readonly perluDiulang: boolean;
}

function hitungMemori(riwayat: readonly Tinjauan[], hariIni: number, target: number): Memori {
  const h = tinjauUlang(riwayat, target);
  const terakhir = nomorHari(h.terakhir);
  if (terakhir > hariIni) {
    throw new GalatSiswa(`Tinjauan bertanggal ${h.terakhir} berada setelah tanggal peta.`);
  }
  return {
    retensi: retensi(hariIni - terakhir, h.memori.stabilitas),
    jatuhTempo: h.jatuhTempo,
    perluDiulang: hariIni >= nomorHari(h.jatuhTempo),
  };
}

/** Menyusun peta penguasaan seorang siswa pada tanggal tertentu. */
export function susunPeta(
  k: Kurikulum,
  siswa: DataSiswa,
  tanggal: string,
  retensiTarget = 0.9,
): Peta {
  const hariIni = nomorHari(tanggal);
  const r = bangunRuang(k);
  const indeks = indeksKonsep(k);
  const masker = keMasker(r, siswa.keadaan);
  if (!adalahKeadaan(r, masker)) {
    const dikuasai = new Set(siswa.keadaan);
    const pelanggaran = siswa.keadaan.flatMap((id) =>
      (indeks.get(id)?.prasyarat ?? []).filter((p) => !dikuasai.has(p)).map((p) => `${id} ← ${p}`),
    );
    throw new GalatSiswa(
      `keadaan bukan keadaan pengetahuan yang sah; prasyarat belum dikuasai: ${pelanggaran.join(", ")}.`,
    );
  }
  const dikuasai = new Set(siswa.keadaan);
  const siap = new Set(pinggirLuar(r, masker));
  const peringatan: string[] = [];
  const memori = new Map<string, Memori>();
  for (const [id, daftar] of Object.entries(siswa.riwayat)) {
    if (dikuasai.has(id)) {
      memori.set(id, hitungMemori(daftar, hariIni, retensiTarget));
    } else {
      peringatan.push(
        `Riwayat "${id}" diabaikan karena konsep itu tidak termasuk keadaan dikuasai.`,
      );
    }
  }
  const statusDasar = (id: string): Status => {
    if (dikuasai.has(id)) {
      return memori.get(id)?.perluDiulang === true ? "perlu-diulang" : "dikuasai";
    }
    return siap.has(id) ? "siap" : "terkunci";
  };
  const konsep: StatusKonsep[] = r.urutan.map((id) => {
    const c = indeks.get(id);
    const m = memori.get(id);
    const status = statusDasar(id);
    return {
      id,
      nama: c?.nama ?? id,
      status,
      retensi: m?.retensi ?? null,
      jatuhTempo: m?.jatuhTempo ?? null,
      fondasiRapuh:
        status === "siap"
          ? (c?.prasyarat ?? []).filter((p) => statusDasar(p) === "perlu-diulang")
          : [],
      penerus: banyakPenerus(k, id),
    };
  });
  const ringkasan = Object.fromEntries(
    URUTAN_STATUS.map((s) => [s, konsep.filter((c) => c.status === s).length]),
  ) as Record<Status, number>;
  return { judul: k.judul, tanggal, konsep, rencana: susunRencana(konsep), ringkasan, peringatan };
}

function susunRencana(konsep: readonly StatusKonsep[]): LangkahRencana[] {
  const fondasi = new Set(konsep.flatMap((c) => c.fondasiRapuh));
  const posisi = new Map(konsep.map((c, i) => [c.id, i]));
  const nama = new Map(konsep.map((c) => [c.id, c.nama]));
  const ulang = konsep
    .filter((c) => c.status === "perlu-diulang")
    .sort(
      (a, b) =>
        Number(fondasi.has(b.id)) - Number(fondasi.has(a.id)) ||
        (a.retensi ?? 0) - (b.retensi ?? 0) ||
        (posisi.get(a.id) ?? 0) - (posisi.get(b.id) ?? 0),
    )
    .map((c): LangkahRencana => {
      const persen = Math.round((c.retensi ?? 0) * 100);
      return {
        aksi: "ulang",
        id: c.id,
        alasan: fondasi.has(c.id)
          ? `Retensi ${persen}%, dan konsep ini prasyarat materi yang siap dipelajari.`
          : `Retensi ${persen}%, sudah melewati jadwal tinjauan.`,
      };
    });
  const pelajari = konsep
    .filter((c) => c.status === "siap")
    .sort(
      (a, b) =>
        a.fondasiRapuh.length - b.fondasiRapuh.length ||
        b.penerus - a.penerus ||
        (posisi.get(a.id) ?? 0) - (posisi.get(b.id) ?? 0),
    )
    .map(
      (c): LangkahRencana => ({
        aksi: "pelajari",
        id: c.id,
        alasan:
          c.fondasiRapuh.length > 0
            ? `Siap dipelajari setelah mengulang ${c.fondasiRapuh.map((p) => nama.get(p) ?? p).join(", ")}.`
            : c.penerus > 0
              ? `Semua prasyarat dikuasai; membuka ${c.penerus} konsep lanjutan.`
              : "Semua prasyarat dikuasai; konsep ujung tanpa materi lanjutan.",
      }),
    );
  return [...ulang, ...pelajari];
}
