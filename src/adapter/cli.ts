#!/usr/bin/env bun
/**
 * Antarmuka baris perintah `pke`.
 *
 * Seluruh efek samping (berkas, terminal, jam) masuk lewat objek IO sehingga perintah dapat
 * diuji tanpa proses terpisah. Kode keluar: 0 berhasil, 1 galat data, 2 galat pemakaian.
 */

import { readFile, stat, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { VERSI } from "../index.ts";
import { pembangkitAcak } from "../inti/acak.ts";
import {
  BLIM_BAWAAN,
  GalatAsesmen,
  type HasilAsesmen,
  SesiAsesmen,
  siswaSimulasi,
} from "../inti/asesmen.ts";
import { tanggalDariNomor } from "../inti/fsrs.ts";
import {
  bacaKurikulum,
  GalatKurikulum,
  indeksKonsep,
  type Konsep,
  type Kurikulum,
  sisiHasse,
} from "../inti/kurikulum.ts";
import { bacaSiswa, GalatSiswa, type Peta, type Status, susunPeta } from "../inti/peta.ts";
import {
  BATAS_KEADAAN_BAWAAN,
  bangunRuang,
  enumerasiKeadaan,
  GalatRuang,
  keMasker,
  pinggirLuar,
  type Ruang,
} from "../inti/ruang.ts";
import { GAYA_STATUS, gambarPeta } from "../inti/svg.ts";
import { aturTataLetak } from "../inti/tata-letak.ts";

export interface IO {
  keluar(teks: string): void;
  galat(teks: string): void;
  bacaBerkas(jalur: string): Promise<string>;
  tulisBerkas(jalur: string, isi: string): Promise<void>;
  /** Mengajukan pertanyaan dan menunggu satu baris; null bila masukan berakhir. */
  tanya(prompt: string): Promise<string | null>;
  hariIni(): string;
  readonly warna: boolean;
}

/** Galat pemakaian (argumen salah); dilaporkan dengan kode keluar 2. */
class GalatPemakaian extends Error {
  override readonly name = "GalatPemakaian";
}

/** Galat masukan berkas; dilaporkan dengan kode keluar 1. */
export class GalatBerkas extends Error {
  override readonly name = "GalatBerkas";
}

export const BATAS_BERKAS = 1024 * 1024;

const BANTUAN = `pke ${VERSI}: peta konsep epistemik

Pemakaian:
  pke periksa <kurikulum.json>
  pke asesmen <kurikulum.json> [--simulasi <siswa.json>] [--benih <n>]
              [--ambang <0..1>] [--maks <n>] [--simpan <siswa.json>]
  pke peta <kurikulum.json> <siswa.json> [--tanggal <YYYY-MM-DD>]
           [--svg <berkas.svg>] [--rinci] [--json]

Perintah:
  periksa   Memvalidasi kurikulum: siklus, prasyarat hilang, jumlah keadaan pengetahuan.
  asesmen   Asesmen adaptif: menebak keadaan pengetahuan dengan sesedikit mungkin soal.
            Tanpa --simulasi, soal diajukan di terminal dan dijawab y (benar) atau t (salah).
  peta      Menyusun peta penguasaan, jadwal tinjauan FSRS-5, dan rencana belajar.

Opsi umum:
  -h, --bantuan   Menampilkan bantuan ini.
  -v, --versi     Menampilkan versi.
`;

const KODE: Readonly<Record<Status, string>> = {
  dikuasai: "32",
  "perlu-diulang": "33",
  siap: "34",
  terkunci: "2",
};

function pewarna(io: IO) {
  const bungkus = (kode: string) => (s: string) => (io.warna ? `\x1b[${kode}m${s}\x1b[0m` : s);
  return {
    tebal: bungkus("1"),
    redup: bungkus("2"),
    status: (st: Status, s: string) => bungkus(KODE[st])(s),
  };
}

const lebarTeks = (s: string): number => [...s].length;
const isiKanan = (s: string, n: number): string => s + " ".repeat(Math.max(0, n - lebarTeks(s)));
const persen = (x: number): string => `${Math.round(x * 100)}%`;

async function bacaJson(io: IO, jalur: string): Promise<unknown> {
  const teks = await io.bacaBerkas(jalur);
  try {
    return JSON.parse(teks) as unknown;
  } catch {
    throw new GalatBerkas(`Berkas ${jalur} bukan JSON yang sah.`);
  }
}

function angkaOpsi(nilai: string | undefined, nama: string, bulat: boolean): number | undefined {
  if (nilai === undefined) {
    return undefined;
  }
  const n = Number(nilai);
  if (nilai.trim() === "" || !Number.isFinite(n) || (bulat && !Number.isInteger(n))) {
    throw new GalatPemakaian(`--${nama} harus berupa ${bulat ? "bilangan bulat" : "angka"}.`);
  }
  return n;
}

function wajib(posisi: readonly string[], jumlah: number, perintah: string): void {
  if (posisi.length !== jumlah) {
    throw new GalatPemakaian(
      `Perintah ${perintah} memerlukan ${jumlah} berkas, diterima ${posisi.length}.`,
    );
  }
}

async function periksa(io: IO, posisi: readonly string[]): Promise<number> {
  wajib(posisi, 1, "periksa");
  const k = bacaKurikulum(await bacaJson(io, posisi[0] as string));
  const w = pewarna(io);
  const tl = aturTataLetak(k);
  let keadaan: string;
  try {
    keadaan = String(enumerasiKeadaan(bangunRuang(k)).length);
  } catch (e) {
    if (!(e instanceof GalatRuang)) {
      throw e;
    }
    keadaan = `lebih dari ${BATAS_KEADAAN_BAWAAN} (asesmen adaptif tidak tersedia)`;
  }
  const tanpaSoal = k.konsep.filter((c) => c.soal === undefined).length;
  io.keluar(`${w.tebal("Kurikulum sah:")} ${k.judul}\n`);
  io.keluar(`  Konsep               ${k.konsep.length}\n`);
  io.keluar(`  Sisi Hasse           ${sisiHasse(k).length}\n`);
  io.keluar(`  Lapis prasyarat      ${tl.lapisan.length}\n`);
  io.keluar(`  Keadaan pengetahuan  ${keadaan}\n`);
  if (tanpaSoal > 0) {
    io.keluar(w.redup(`  ${tanpaSoal} konsep tanpa soal; asesmen akan menampilkan namanya.\n`));
  }
  return 0;
}

function bacaJawaban(teks: string): boolean | null {
  const t = teks.trim().toLowerCase();
  if (["y", "ya", "b", "benar"].includes(t)) {
    return true;
  }
  if (["t", "tidak", "s", "salah"].includes(t)) {
    return false;
  }
  return null;
}

type Penjawab = (q: string) => Promise<boolean | null>;

function penjawabInteraktif(io: IO, indeks: ReadonlyMap<string, Konsep>): Penjawab {
  const w = pewarna(io);
  return async (q) => {
    const c = indeks.get(q);
    io.keluar(
      `\n${w.tebal(c?.nama ?? q)}\n${c?.soal ?? "(tanpa soal; nilai penguasaan konsep ini)"}\n`,
    );
    for (;;) {
      const baris = await io.tanya("Jawaban benar? [y/t] ");
      if (baris === null) {
        return null;
      }
      const j = bacaJawaban(baris);
      if (j !== null) {
        return j;
      }
      io.keluar("Ketik y untuk benar atau t untuk salah.\n");
    }
  };
}

async function asesmen(
  io: IO,
  posisi: readonly string[],
  nilai: Readonly<Record<string, string | boolean | undefined>>,
): Promise<number> {
  wajib(posisi, 1, "asesmen");
  const k = bacaKurikulum(await bacaJson(io, posisi[0] as string));
  const indeks = indeksKonsep(k);
  const r = bangunRuang(k);
  const ambang = angkaOpsi(nilai["ambang"] as string | undefined, "ambang", false);
  const maks = angkaOpsi(nilai["maks"] as string | undefined, "maks", true);
  const benih = angkaOpsi(nilai["benih"] as string | undefined, "benih", true) ?? 1;
  const sesi = new SesiAsesmen(r, {
    ...(ambang === undefined ? {} : { ambang }),
    ...(maks === undefined ? {} : { maksButir: maks }),
  });
  const w = pewarna(io);
  const jalurSimulasi = nilai["simulasi"] as string | undefined;
  let sebenarnya: ReadonlySet<string> | null = null;
  let penjawab: Penjawab;
  if (jalurSimulasi !== undefined) {
    const siswa = bacaSiswa(await bacaJson(io, jalurSimulasi), k);
    const target = new Set(siswa.keadaan);
    sebenarnya = target;
    const sim = siswaSimulasi(target, BLIM_BAWAAN, pembangkitAcak(benih));
    penjawab = (q) => Promise.resolve(sim(q));
    io.keluar(w.redup(`Mode simulasi: siswa dari ${jalurSimulasi}, benih ${benih}.\n`));
  } else {
    penjawab = penjawabInteraktif(io, indeks);
  }
  for (let q = sesi.butirBerikut(); q !== null; q = sesi.butirBerikut()) {
    const j = await penjawab(q);
    if (j === null) {
      io.galat("Asesmen dihentikan sebelum selesai; tidak ada yang disimpan.\n");
      return 1;
    }
    sesi.jawab(j);
    if (sebenarnya !== null) {
      io.keluar(
        `  ${isiKanan(indeks.get(q)?.nama ?? q, 34)} ${j ? "benar" : "salah"}  keyakinan ${persen(sesi.keyakinan)}\n`,
      );
    }
  }
  cetakHasilAsesmen(io, r, indeks, sesi.hasil(), sebenarnya);
  const h = sesi.hasil();
  const simpan = nilai["simpan"] as string | undefined;
  if (simpan !== undefined) {
    await io.tulisBerkas(
      simpan,
      `${JSON.stringify({ keadaan: h.keadaan, riwayat: {} }, null, 2)}\n`,
    );
    io.keluar(`Keadaan disimpan ke ${simpan}.\n`);
  }
  return 0;
}

function cetakHasilAsesmen(
  io: IO,
  r: Ruang,
  indeks: ReadonlyMap<string, Konsep>,
  h: HasilAsesmen,
  sebenarnya: ReadonlySet<string> | null,
): void {
  const w = pewarna(io);
  const nama = (id: string) => indeks.get(id)?.nama ?? id;
  const siap = pinggirLuar(r, keMasker(r, h.keadaan));
  io.keluar(
    `\n${w.tebal("Hasil asesmen")}  ${h.langkah.length} soal, keyakinan ${persen(h.keyakinan)}, ` +
      `ketidakpastian sisa ${h.entropiBit.toFixed(2)} bit\n`,
  );
  io.keluar(
    `  ${w.status("dikuasai", "Dikuasai")}         ${h.keadaan.map(nama).join(", ") || "(belum ada)"}\n`,
  );
  io.keluar(
    `  ${w.status("siap", "Siap dipelajari")}  ${siap.map(nama).join(", ") || "(semua dikuasai)"}\n`,
  );
  if (sebenarnya !== null) {
    const cocok =
      h.keadaan.length === sebenarnya.size && h.keadaan.every((id) => sebenarnya?.has(id));
    io.keluar(`  Cocok dengan keadaan sebenarnya: ${cocok ? "ya" : "tidak"}\n`);
  }
}

function cetakPeta(io: IO, k: Kurikulum, p: Peta, rinci: boolean): void {
  const w = pewarna(io);
  const nama = new Map(k.konsep.map((c) => [c.id, c.nama]));
  const r = p.ringkasan;
  io.keluar(`${w.tebal(`Peta penguasaan: ${p.judul}`)}  ${w.redup(p.tanggal)}\n`);
  io.keluar(
    `  ${w.status("dikuasai", `Dikuasai ${r.dikuasai}`)} · ${w.status("perlu-diulang", `Perlu diulang ${r["perlu-diulang"]}`)} · ` +
      `${w.status("siap", `Siap dipelajari ${r.siap}`)} · ${w.status("terkunci", `Terkunci ${r.terkunci}`)}\n`,
  );
  io.keluar(`\n${w.tebal("Rencana belajar")}\n`);
  if (p.rencana.length === 0) {
    io.keluar("  Semua konsep dikuasai dan tidak ada yang jatuh tempo.\n");
  }
  p.rencana.forEach((l, i) => {
    const aksi =
      l.aksi === "ulang" ? w.status("perlu-diulang", "ULANG   ") : w.status("siap", "PELAJARI");
    io.keluar(
      `  ${String(i + 1).padStart(2)}. ${aksi}  ${isiKanan(nama.get(l.id) ?? l.id, 32)} ${w.redup(l.alasan)}\n`,
    );
  });
  if (rinci) {
    io.keluar(`\n${w.tebal("Semua konsep")}\n`);
    for (const c of p.konsep) {
      const info =
        c.retensi === null ? "" : `retensi ${persen(c.retensi)}, tinjau ${c.jatuhTempo ?? "-"}`;
      io.keluar(
        `  ${w.status(c.status, isiKanan(GAYA_STATUS[c.status].label, 16))} ${isiKanan(c.nama, 32)} ${w.redup(info)}\n`,
      );
    }
  }
  for (const pesan of p.peringatan) {
    io.galat(`Peringatan: ${pesan}\n`);
  }
}

async function peta(
  io: IO,
  posisi: readonly string[],
  nilai: Readonly<Record<string, string | boolean | undefined>>,
): Promise<number> {
  wajib(posisi, 2, "peta");
  const k = bacaKurikulum(await bacaJson(io, posisi[0] as string));
  const siswa = bacaSiswa(await bacaJson(io, posisi[1] as string), k);
  const tanggal = (nilai["tanggal"] as string | undefined) ?? io.hariIni();
  const p = susunPeta(k, siswa, tanggal);
  if (nilai["json"] === true) {
    io.keluar(`${JSON.stringify(p, null, 2)}\n`);
  } else {
    cetakPeta(io, k, p, nilai["rinci"] === true);
  }
  const jalurSvg = nilai["svg"] as string | undefined;
  if (jalurSvg !== undefined) {
    await io.tulisBerkas(jalurSvg, `${gambarPeta(k, p)}\n`);
    if (nilai["json"] !== true) {
      io.keluar(`\nPeta SVG ditulis ke ${jalurSvg}.\n`);
    }
  }
  return 0;
}

/** Menjalankan CLI dengan argumen tanpa nama program. Mengembalikan kode keluar. */
/** Menerjemahkan galat parseArgs bawaan Node/Bun ke pesan berbahasa Indonesia. */
export function pesanOpsi(e: TypeError & { code?: unknown }): string {
  const nama = /'([^']+)'/.exec(e.message)?.[1] ?? "";
  switch (e.code) {
    case "ERR_PARSE_ARGS_UNKNOWN_OPTION":
      return `Opsi tidak dikenal: "${nama}".`;
    case "ERR_PARSE_ARGS_INVALID_OPTION_VALUE":
      return `Opsi "${nama.split(" ")[0]}" membutuhkan nilai.`;
    case "ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL":
      return `Argumen berlebih: "${nama}".`;
    default:
      return "Argumen perintah tidak sah.";
  }
}

/** Kode keluar 2 untuk salah pakai, 1 untuk data yang tidak sah; galat lain diteruskan. */
function tanganiGalat(io: IO, e: unknown): number {
  if (e instanceof GalatPemakaian || (e instanceof TypeError && "code" in e)) {
    const pesan = e instanceof GalatPemakaian ? e.message : pesanOpsi(e);
    io.galat(`${pesan}\nJalankan "pke --bantuan" untuk melihat pemakaian.\n`);
    return 2;
  }
  if (
    e instanceof GalatKurikulum ||
    e instanceof GalatSiswa ||
    e instanceof GalatAsesmen ||
    e instanceof GalatRuang ||
    e instanceof GalatBerkas ||
    e instanceof RangeError
  ) {
    io.galat(`Galat: ${e.message}\n`);
    return 1;
  }
  throw e;
}

export async function jalankan(argv: readonly string[], io: IO): Promise<number> {
  try {
    const { values: nilai, positionals: posisi } = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        bantuan: { type: "boolean", short: "h" },
        versi: { type: "boolean", short: "v" },
        simulasi: { type: "string" },
        benih: { type: "string" },
        ambang: { type: "string" },
        maks: { type: "string" },
        simpan: { type: "string" },
        tanggal: { type: "string" },
        svg: { type: "string" },
        rinci: { type: "boolean" },
        json: { type: "boolean" },
      },
    });
    if (nilai.versi === true) {
      io.keluar(`${VERSI}\n`);
      return 0;
    }
    const [perintah, ...sisa] = posisi;
    if (nilai.bantuan === true || perintah === undefined) {
      io.keluar(BANTUAN);
      return perintah === undefined && nilai.bantuan !== true ? 2 : 0;
    }
    switch (perintah) {
      case "periksa":
        return await periksa(io, sisa);
      case "asesmen":
        return await asesmen(io, sisa, nilai);
      case "peta":
        return await peta(io, sisa, nilai);
      default:
        throw new GalatPemakaian(`Perintah tidak dikenal: "${perintah}".`);
    }
  } catch (e) {
    return tanganiGalat(io, e);
  }
}

/** IO nyata untuk proses Bun/Node. */
export function ioProses(): IO {
  let rl: ReturnType<typeof createInterface> | null = null;
  return {
    keluar: (t) => void process.stdout.write(t),
    galat: (t) => void process.stderr.write(t),
    async bacaBerkas(jalur) {
      let ukuran: number;
      try {
        ukuran = (await stat(jalur)).size;
      } catch {
        throw new GalatBerkas(`Berkas tidak dapat dibaca: ${jalur}`);
      }
      if (ukuran > BATAS_BERKAS) {
        throw new GalatBerkas(`Berkas ${jalur} melebihi batas 1 MiB.`);
      }
      return readFile(jalur, "utf8");
    },
    async tulisBerkas(jalur, isi) {
      try {
        await writeFile(jalur, isi, "utf8");
      } catch {
        throw new GalatBerkas(`Berkas tidak dapat ditulis: ${jalur}`);
      }
    },
    async tanya(prompt) {
      rl ??= createInterface({ input: process.stdin, output: process.stdout });
      try {
        return await rl.question(prompt);
      } catch {
        return null;
      }
    },
    hariIni: () => tanggalDariNomor(Math.floor(Date.now() / 86_400_000)),
    warna: process.stdout.isTTY === true && process.env["NO_COLOR"] === undefined,
  };
}

if (import.meta.main) {
  const io = ioProses();
  process.exitCode = await jalankan(Bun.argv.slice(2), io);
  process.stdin.unref?.();
}
