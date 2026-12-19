/**
 * Evaluasi akurasi asesmen adaptif pada kurikulum contoh dengan siswa simulasi BLIM.
 *
 * Keadaan sebenarnya diambil seragam dari seluruh keadaan pengetahuan; jawaban diberi derau
 * ceroboh dan tebak 10%. Benih tetap, sehingga angka di README dapat diulang persis:
 *   bun run alat/evaluasi.ts
 */

import { readFileSync } from "node:fs";
import { pembangkitAcak } from "../src/inti/acak.ts";
import {
  BLIM_BAWAAN,
  jalankanAsesmen,
  type ParameterBlim,
  siswaSimulasi,
} from "../src/inti/asesmen.ts";
import { bacaKurikulum, type Kurikulum } from "../src/inti/kurikulum.ts";
import { bangunRuang, dariMasker, enumerasiKeadaan } from "../src/inti/ruang.ts";

export interface HasilEvaluasi {
  readonly percobaan: number;
  readonly tepat: number;
  readonly rerataSoal: number;
  readonly rerataSalahKonsep: number;
  /** Pembanding tanpa model: tiap konsep ditanya sekali dan jawaban diterima apa adanya. */
  readonly tepatTanpaModel: number;
}

export function evaluasi(
  k: Kurikulum,
  percobaan: number,
  benih: number,
  derau: ParameterBlim = BLIM_BAWAAN,
): HasilEvaluasi {
  const r = bangunRuang(k);
  const semua = enumerasiKeadaan(r);
  const acak = pembangkitAcak(benih);
  let tepat = 0;
  let soal = 0;
  let salah = 0;
  let tepatMentah = 0;
  for (let i = 0; i < percobaan; i++) {
    const benar = new Set(dariMasker(r, semua[Math.floor(acak() * semua.length)] ?? 0n));
    const jawab = siswaSimulasi(benar, derau, acak);
    tepatMentah += r.urutan.every((q) => jawab(q) === benar.has(q)) ? 1 : 0;
    const h = jalankanAsesmen(r, siswaSimulasi(benar, derau, acak), {
      parameter: { ceroboh: Math.max(derau.ceroboh, 0.01), tebak: Math.max(derau.tebak, 0.01) },
    });
    const tebakan = new Set(h.keadaan);
    const beda = r.urutan.filter((q) => benar.has(q) !== tebakan.has(q)).length;
    tepat += beda === 0 ? 1 : 0;
    salah += beda;
    soal += h.langkah.length;
  }
  return {
    percobaan,
    tepat,
    rerataSoal: soal / percobaan,
    rerataSalahKonsep: salah / percobaan,
    tepatTanpaModel: tepatMentah,
  };
}

if (import.meta.main) {
  const k = bacaKurikulum(JSON.parse(readFileSync("data/contoh-pecahan.json", "utf8")));
  const pct = (x: number, n: number) => `${((100 * x) / n).toFixed(1)}%`;
  for (const [label, derau] of [
    ["derau 10%", BLIM_BAWAAN],
    ["tanpa derau", { ceroboh: 0, tebak: 0 }],
  ] as const) {
    const h = evaluasi(k, 1000, 20261218, derau);
    process.stdout.write(
      `${h.percobaan} siswa simulasi, ${k.konsep.length} konsep, ${label}:\n` +
        `  keadaan tepat seluruhnya    ${pct(h.tepat, h.percobaan)} (tanpa model ${pct(h.tepatTanpaModel, h.percobaan)})\n` +
        `  rerata konsep salah tebak   ${h.rerataSalahKonsep.toFixed(2)} dari ${k.konsep.length}\n` +
        `  rerata soal diajukan        ${h.rerataSoal.toFixed(1)}\n`,
    );
  }
}
