/**
 * FSRS-5 (Free Spaced Repetition Scheduler, versi 5), implementasi mandiri tanpa dependensi.
 *
 * Model memori tiga komponen: kesulitan D ∈ [1, 10], stabilitas S (hari, interval saat
 * peluang ingat turun ke 90%), dan peluang ingat R(t, S) = (1 + F·t/S)^C dengan C = −0,5
 * dan F = 19/81. Rumus dan 19 bobot bawaan mengikuti proyek open-spaced-repetition;
 * kesesuaian angka diuji terhadap vektor emas dari ts-fsrs 4.7.1 (tes/data/fsrs-emas.json).
 * Pembulatan delapan desimal di setiap langkah sengaja ditiru agar hasilnya identik.
 */

/** Nilai tinjauan: 1 = lupa, 2 = sulit, 3 = baik, 4 = mudah. */
export type Nilai = 1 | 2 | 3 | 4;

export interface KondisiMemori {
  readonly stabilitas: number;
  readonly kesulitan: number;
}

export const BOBOT_FSRS5: readonly number[] = Object.freeze([
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925,
  1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
]);

const PELURUHAN = -0.5;
const FAKTOR = 19 / 81;
const S_MIN = 0.01;
const S_MAKS = 36_500;
const RETENSI_BAWAAN = 0.9;
const INTERVAL_MAKS_BAWAAN = 36_500;

const w = (i: number): number => BOBOT_FSRS5[i] ?? Number.NaN;
const bulat8 = (x: number): number => Number(x.toFixed(8));
const jepit = (x: number, bawah: number, atas: number): number =>
  Math.min(Math.max(x, bawah), atas);

function pastikanNilai(g: number): asserts g is Nilai {
  if (!Number.isInteger(g) || g < 1 || g > 4) {
    throw new RangeError(`Nilai tinjauan harus bilangan bulat 1–4, diterima ${g}.`);
  }
}

function pastikanHari(t: number): void {
  if (!Number.isFinite(t) || t < 0) {
    throw new RangeError(`Selang hari harus bilangan hingga ≥ 0, diterima ${t}.`);
  }
}

function pastikanMemori(m: KondisiMemori): void {
  if (!(m.stabilitas >= S_MIN) || !Number.isFinite(m.stabilitas)) {
    throw new RangeError(`Stabilitas tidak sah: ${m.stabilitas}.`);
  }
  if (!(m.kesulitan >= 1 && m.kesulitan <= 10)) {
    throw new RangeError(`Kesulitan harus di [1, 10], diterima ${m.kesulitan}.`);
  }
}

/** Peluang ingat setelah t hari pada stabilitas S. */
export function retensi(t: number, s: number): number {
  pastikanHari(t);
  if (!(s > 0) || !Number.isFinite(s)) {
    throw new RangeError(`Stabilitas harus positif dan hingga, diterima ${s}.`);
  }
  return bulat8((1 + (FAKTOR * t) / s) ** PELURUHAN);
}

const kesulitanAwalMentah = (g: Nilai): number => w(4) - Math.exp((g - 1) * w(5)) + 1;
const batasiKesulitan = (d: number): number => jepit(bulat8(d), 1, 10);

/** Kondisi memori setelah tinjauan pertama dengan nilai g. */
export function kondisiAwal(g: Nilai): KondisiMemori {
  pastikanNilai(g);
  return {
    stabilitas: Math.max(w(g - 1), 0.1),
    kesulitan: batasiKesulitan(kesulitanAwalMentah(g)),
  };
}

function kesulitanBerikut(d: number, g: Nilai): number {
  const delta = -w(6) * (g - 3);
  const redaman = bulat8((delta * (10 - d)) / 9);
  const sasaran = batasiKesulitan(kesulitanAwalMentah(4));
  const balik = bulat8(w(7) * sasaran + (1 - w(7)) * (d + redaman));
  return batasiKesulitan(balik);
}

function stabilitasIngat(d: number, s: number, r: number, g: Nilai): number {
  const hukumanSulit = g === 2 ? w(15) : 1;
  const bonusMudah = g === 4 ? w(16) : 1;
  const naik =
    Math.exp(w(8)) *
    (11 - d) *
    s ** -w(9) *
    (Math.exp((1 - r) * w(10)) - 1) *
    hukumanSulit *
    bonusMudah;
  return bulat8(jepit(s * (1 + naik), S_MIN, S_MAKS));
}

function stabilitasLupa(d: number, s: number, r: number): number {
  const nilai = w(11) * d ** -w(12) * ((s + 1) ** w(13) - 1) * Math.exp((1 - r) * w(14));
  return bulat8(jepit(nilai, S_MIN, S_MAKS));
}

function stabilitasJangkaPendek(s: number, g: Nilai): number {
  return bulat8(jepit(s * Math.exp(w(17) * (g - 3 + w(18))), S_MIN, S_MAKS));
}

/**
 * Kondisi memori setelah tinjauan bernilai g, t hari sesudah tinjauan sebelumnya.
 * Tinjauan pada hari yang sama (t = 0) memakai rumus stabilitas jangka pendek FSRS-5.
 */
export function kondisiBerikut(m: KondisiMemori, t: number, g: Nilai): KondisiMemori {
  pastikanMemori(m);
  pastikanHari(t);
  pastikanNilai(g);
  const { stabilitas: s, kesulitan: d } = m;
  const r = retensi(t, s);
  let sBaru: number;
  if (t === 0) {
    sBaru = stabilitasJangkaPendek(s, g);
  } else if (g === 1) {
    const batasAtas = stabilitasLupa(d, s, r);
    sBaru = jepit(bulat8(s / Math.exp(w(17) * w(18))), S_MIN, batasAtas);
  } else {
    sBaru = stabilitasIngat(d, s, r, g);
  }
  return { stabilitas: sBaru, kesulitan: kesulitanBerikut(d, g) };
}

/** Faktor pengali S → interval untuk retensi target tertentu. */
export function pengubahInterval(retensiTarget: number = RETENSI_BAWAAN): number {
  if (!(retensiTarget > 0 && retensiTarget < 1)) {
    throw new RangeError(`Retensi target harus di (0, 1), diterima ${retensiTarget}.`);
  }
  return bulat8((retensiTarget ** (1 / PELURUHAN) - 1) / FAKTOR);
}

/** Interval tinjauan berikutnya (hari bulat) untuk stabilitas S. */
export function intervalBerikut(
  s: number,
  retensiTarget: number = RETENSI_BAWAAN,
  intervalMaks: number = INTERVAL_MAKS_BAWAAN,
): number {
  if (!(s > 0) || !Number.isFinite(s)) {
    throw new RangeError(`Stabilitas harus positif dan hingga, diterima ${s}.`);
  }
  const mentah = Math.round(s * pengubahInterval(retensiTarget));
  return Math.min(Math.max(1, mentah), intervalMaks);
}

export interface Tinjauan {
  /** Tanggal kalender ISO 8601 (YYYY-MM-DD). */
  readonly tanggal: string;
  readonly nilai: Nilai;
}

export interface HasilTinjauUlang {
  readonly memori: KondisiMemori;
  readonly terakhir: string;
  readonly intervalHari: number;
  readonly jatuhTempo: string;
}

const POLA_TANGGAL = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_HARI = 86_400_000;

/** Tanggal ISO → nomor hari sejak epoch (UTC), dengan validasi kalender ketat. */
export function nomorHari(tanggal: string): number {
  const cocok = POLA_TANGGAL.exec(tanggal);
  if (cocok === null) {
    throw new RangeError(`Tanggal harus berformat YYYY-MM-DD, diterima "${tanggal}".`);
  }
  const [, th, bl, hr] = cocok;
  const ms = Date.UTC(Number(th), Number(bl) - 1, Number(hr));
  const d = new Date(ms);
  if (d.getUTCMonth() !== Number(bl) - 1 || d.getUTCDate() !== Number(hr)) {
    throw new RangeError(`Tanggal tidak ada di kalender: "${tanggal}".`);
  }
  return ms / MS_PER_HARI;
}

/** Nomor hari → tanggal ISO. */
export function tanggalDariNomor(n: number): string {
  return new Date(n * MS_PER_HARI).toISOString().slice(0, 10);
}

/** Memutar ulang riwayat tinjauan satu konsep dan menghitung jatuh tempo berikutnya. */
export function tinjauUlang(
  riwayat: readonly Tinjauan[],
  retensiTarget: number = RETENSI_BAWAAN,
): HasilTinjauUlang {
  const [pertama, ...sisa] = riwayat;
  if (pertama === undefined) {
    throw new RangeError("Riwayat tinjauan tidak boleh kosong.");
  }
  let hariLalu = nomorHari(pertama.tanggal);
  let memori = kondisiAwal(pertama.nilai);
  for (const t of sisa) {
    const hari = nomorHari(t.tanggal);
    if (hari < hariLalu) {
      throw new RangeError(
        `Riwayat harus urut tanggal; ${t.tanggal} lebih awal dari tinjauan sebelumnya.`,
      );
    }
    memori = kondisiBerikut(memori, hari - hariLalu, t.nilai);
    hariLalu = hari;
  }
  const intervalHari = intervalBerikut(memori.stabilitas, retensiTarget);
  return {
    memori,
    terakhir: tanggalDariNomor(hariLalu),
    intervalHari,
    jatuhTempo: tanggalDariNomor(hariLalu + intervalHari),
  };
}
