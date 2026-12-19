/**
 * Antarmuka peramban untuk peta konsep epistemik.
 * Seluruh logika ada di src/inti; berkas ini hanya menghubungkannya dengan DOM.
 * Tidak ada permintaan jaringan: kurikulum sendiri dibaca dari berkas lokal.
 */
import kurikulumContoh from "../data/contoh-pecahan.json";
import siswaContoh from "../data/contoh-siswa.json";
import { GalatAsesmen, SesiAsesmen } from "../src/inti/asesmen.ts";
import { tanggalDariNomor } from "../src/inti/fsrs.ts";
import {
  bacaKurikulum,
  GalatKurikulum,
  indeksKonsep,
  type Kurikulum,
} from "../src/inti/kurikulum.ts";
import { bacaSiswa, type DataSiswa, GalatSiswa, type Peta, susunPeta } from "../src/inti/peta.ts";
import { bangunRuang, GalatRuang } from "../src/inti/ruang.ts";
import { gambarPeta } from "../src/inti/svg.ts";

const BATAS_BERKAS = 1024 * 1024;

const el = <T extends HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (e === null) {
    throw new Error(`Elemen #${id} tidak ditemukan.`);
  }
  return e as T;
};

const ui = {
  modeContoh: el<HTMLButtonElement>("mode-contoh"),
  modeAsesmen: el<HTMLButtonElement>("mode-asesmen"),
  panelContoh: el("panel-contoh"),
  panelAsesmen: el("panel-asesmen"),
  tanggal: el<HTMLInputElement>("tanggal"),
  awal: el("asesmen-awal"),
  soal: el("asesmen-soal"),
  selesai: el("asesmen-selesai"),
  mulai: el<HTMLButtonElement>("mulai"),
  ulangi: el<HTMLButtonElement>("ulangi"),
  ya: el<HTMLButtonElement>("jawab-ya"),
  tidak: el<HTMLButtonElement>("jawab-tidak"),
  nomor: el("nomor-soal"),
  nama: el("nama-konsep"),
  teksSoal: el("teks-soal"),
  batang: el("batang-yakin"),
  teksYakin: el("teks-yakin"),
  ringkasan: el("ringkasan-asesmen"),
  berkas: el<HTMLInputElement>("berkas"),
  namaKurikulum: el("nama-kurikulum"),
  galat: el("galat"),
  wadah: el("wadah-peta"),
  unduh: el<HTMLButtonElement>("unduh"),
  rencana: el<HTMLOListElement>("daftar-rencana"),
};

interface Keadaan {
  kurikulum: Kurikulum;
  siswaContoh: DataSiswa | null;
  mode: "contoh" | "asesmen";
  hasilAsesmen: DataSiswa | null;
  sesi: SesiAsesmen | null;
  svg: string;
}

const kurikulumAwal = bacaKurikulum(kurikulumContoh);
const st: Keadaan = {
  kurikulum: kurikulumAwal,
  siswaContoh: bacaSiswa(siswaContoh, kurikulumAwal),
  mode: "contoh",
  hasilAsesmen: null,
  sesi: null,
  svg: "",
};

const hariIni = (): string => tanggalDariNomor(Math.floor(Date.now() / 86_400_000));
const persen = (x: number): string => `${Math.round(x * 100)}%`;

function tampilkanGalat(pesan: string | null): void {
  ui.galat.hidden = pesan === null;
  ui.galat.textContent = pesan ?? "";
}

/** Memasang SVG lewat DOMParser agar markup tidak pernah ditafsirkan sebagai HTML. */
function pasangSvg(svg: string): void {
  const dok = new DOMParser().parseFromString(svg, "image/svg+xml");
  const akar = dok.documentElement;
  if (akar.nodeName !== "svg") {
    throw new Error("Renderer menghasilkan SVG yang tidak sah.");
  }
  ui.wadah.replaceChildren(document.importNode(akar, true));
}

function tampilkanRencana(peta: Peta): void {
  const nama = indeksKonsep(st.kurikulum);
  const butir = peta.rencana.map((l) => {
    const li = document.createElement("li");
    const judul = document.createElement("strong");
    judul.className = `aksi-${l.aksi}`;
    judul.textContent = `${l.aksi === "ulang" ? "Ulangi" : "Pelajari"} ${nama.get(l.id)?.nama ?? l.id}`;
    const alasan = document.createElement("span");
    alasan.textContent = l.alasan;
    li.append(judul, alasan);
    return li;
  });
  if (butir.length === 0) {
    const li = document.createElement("li");
    li.textContent = "Semua konsep dikuasai dan belum ada yang jatuh tempo.";
    butir.push(li);
  }
  ui.rencana.replaceChildren(...butir);
}

function gambar(): void {
  const siswa =
    st.mode === "contoh" ? st.siswaContoh : (st.hasilAsesmen ?? { keadaan: [], riwayat: {} });
  const tanggal = st.mode === "contoh" && ui.tanggal.value !== "" ? ui.tanggal.value : hariIni();
  try {
    const peta = susunPeta(st.kurikulum, siswa ?? { keadaan: [], riwayat: {} }, tanggal);
    st.svg = gambarPeta(st.kurikulum, peta);
    pasangSvg(st.svg);
    tampilkanRencana(peta);
    tampilkanGalat(null);
  } catch (e) {
    tampilkanGalat(pesanGalat(e));
  }
}

function pesanGalat(e: unknown): string {
  if (
    e instanceof GalatKurikulum ||
    e instanceof GalatSiswa ||
    e instanceof GalatRuang ||
    e instanceof GalatAsesmen
  ) {
    return e.message;
  }
  if (e instanceof SyntaxError) {
    return "Berkas bukan JSON yang sah.";
  }
  return "Terjadi kesalahan yang tidak terduga saat menyusun peta.";
}

function pilihMode(mode: Keadaan["mode"]): void {
  st.mode = mode;
  ui.modeContoh.setAttribute("aria-pressed", String(mode === "contoh"));
  ui.modeAsesmen.setAttribute("aria-pressed", String(mode === "asesmen"));
  ui.panelContoh.hidden = mode !== "contoh";
  ui.panelAsesmen.hidden = mode !== "asesmen";
  gambar();
}

function tampilkanSoal(): void {
  const sesi = st.sesi;
  if (sesi === null) {
    return;
  }
  const q = sesi.butirBerikut();
  if (q === null) {
    selesaikan(sesi);
    return;
  }
  const c = indeksKonsep(st.kurikulum).get(q);
  ui.nomor.textContent = `Soal ke-${sesi.hasil().langkah.length + 1}`;
  ui.nama.textContent = c?.nama ?? q;
  ui.teksSoal.textContent = c?.soal ?? "Apakah konsep ini sudah dikuasai?";
  ui.batang.style.width = persen(sesi.keyakinan);
  ui.teksYakin.textContent = `Keyakinan terhadap keadaan paling mungkin: ${persen(sesi.keyakinan)}.`;
  ui.ya.focus();
}

function selesaikan(sesi: SesiAsesmen): void {
  const h = sesi.hasil();
  st.hasilAsesmen = { keadaan: h.keadaan, riwayat: {} };
  st.sesi = null;
  ui.soal.hidden = true;
  ui.selesai.hidden = false;
  ui.ringkasan.textContent =
    `Selesai setelah ${h.langkah.length} soal. Keadaan paling mungkin memuat ` +
    `${h.keadaan.length} dari ${st.kurikulum.konsep.length} konsep, dengan keyakinan ` +
    `${persen(h.keyakinan)}. Konsep yang baru dinilai belum punya riwayat tinjauan, ` +
    "jadi peta belum menandai yang perlu diulang.";
  gambar();
  ui.ulangi.focus();
}

function mulaiAsesmen(): void {
  try {
    st.sesi = new SesiAsesmen(bangunRuang(st.kurikulum));
  } catch (e) {
    tampilkanGalat(pesanGalat(e));
    return;
  }
  st.hasilAsesmen = null;
  ui.awal.hidden = true;
  ui.selesai.hidden = true;
  ui.soal.hidden = false;
  gambar();
  tampilkanSoal();
}

function jawab(benar: boolean): void {
  if (st.sesi === null) {
    return;
  }
  st.sesi.jawab(benar);
  tampilkanSoal();
}

async function muatBerkas(): Promise<void> {
  const f = ui.berkas.files?.[0];
  if (f === undefined) {
    return;
  }
  if (f.size > BATAS_BERKAS) {
    tampilkanGalat("Berkas lebih besar dari 1 MiB.");
    return;
  }
  try {
    const k = bacaKurikulum(JSON.parse(await f.text()));
    bangunRuang(k);
    st.kurikulum = k;
    st.siswaContoh = null;
    st.hasilAsesmen = null;
    st.sesi = null;
    ui.awal.hidden = false;
    ui.soal.hidden = true;
    ui.selesai.hidden = true;
    ui.namaKurikulum.textContent = `Memakai “${k.judul}”, ${k.konsep.length} konsep. Siswa contoh tidak berlaku untuk kurikulum ini.`;
    pilihMode("asesmen");
  } catch (e) {
    tampilkanGalat(pesanGalat(e));
  }
}

function unduhSvg(): void {
  const url = URL.createObjectURL(new Blob([st.svg], { type: "image/svg+xml" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "peta-konsep.svg";
  a.click();
  URL.revokeObjectURL(url);
}

ui.modeContoh.addEventListener("click", () => {
  if (st.siswaContoh === null) {
    tampilkanGalat("Siswa contoh hanya tersedia untuk kurikulum pecahan bawaan.");
    return;
  }
  pilihMode("contoh");
});
ui.modeAsesmen.addEventListener("click", () => pilihMode("asesmen"));
ui.tanggal.addEventListener("input", gambar);
ui.mulai.addEventListener("click", mulaiAsesmen);
ui.ulangi.addEventListener("click", mulaiAsesmen);
ui.ya.addEventListener("click", () => jawab(true));
ui.tidak.addEventListener("click", () => jawab(false));
ui.berkas.addEventListener("change", () => {
  void muatBerkas();
});
ui.unduh.addEventListener("click", unduhSvg);

gambar();
