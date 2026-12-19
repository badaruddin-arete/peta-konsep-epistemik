/**
 * Membangun situs statis ke folder situs-dist: satu bundel JavaScript tanpa dependensi
 * luar, ditambah HTML dan CSS apa adanya. Dipakai oleh alur kerja Pages dan uji.
 */
import { copyFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

export async function bangunSitus(tujuan = "situs-dist"): Promise<string[]> {
  await rm(tujuan, { recursive: true, force: true });
  await mkdir(tujuan, { recursive: true });
  const hasil = await Bun.build({
    entrypoints: ["situs/app.ts"],
    outdir: tujuan,
    target: "browser",
    format: "esm",
    minify: true,
    naming: "app.js",
  });
  if (!hasil.success) {
    throw new AggregateError(hasil.logs, "Pembangunan situs gagal.");
  }
  for (const berkas of ["index.html", "gaya.css"]) {
    await copyFile(join("situs", berkas), join(tujuan, berkas));
  }
  return ["index.html", "gaya.css", "app.js"].map((b) => join(tujuan, b));
}

if (import.meta.main) {
  const berkas = await bangunSitus(process.argv[2]);
  process.stdout.write(`Situs dibangun: ${berkas.join(", ")}\n`);
}
