/**
 * Renderer SVG untuk peta penguasaan.
 *
 * Status tidak dikodekan dengan warna saja: tiap simpul juga membawa label teks dan gaya
 * garis tepi yang berbeda, sehingga peta tetap terbaca saat dicetak hitam-putih atau oleh
 * pembaca dengan buta warna. Keluaran deterministik dan berdiri sendiri (tanpa skrip,
 * tanpa sumber eksternal), aman disematkan di halaman mana pun.
 */

import type { Kurikulum } from "./kurikulum.ts";
import type { Peta, Status, StatusKonsep } from "./peta.ts";
import { aturTataLetak, UKURAN_BAWAAN } from "./tata-letak.ts";

interface GayaStatus {
  readonly label: string;
  readonly isi: string;
  readonly tepi: string;
  readonly tebal: number;
  readonly putus: string | null;
  readonly teks: string;
  readonly teksKecil: string;
}

/** Palet dan label status; dipakai juga oleh legenda dan antarmuka web. */
export const GAYA_STATUS: Readonly<Record<Status, GayaStatus>> = Object.freeze({
  dikuasai: {
    label: "Dikuasai",
    isi: "#12514E",
    tepi: "#12514E",
    tebal: 1.5,
    putus: null,
    teks: "#F4FBFA",
    teksKecil: "#B9DEDA",
  },
  "perlu-diulang": {
    label: "Perlu diulang",
    isi: "#FFF4DC",
    tepi: "#B26A00",
    tebal: 2,
    putus: null,
    teks: "#3D2700",
    teksKecil: "#8A5200",
  },
  siap: {
    label: "Siap dipelajari",
    isi: "#FFFFFF",
    tepi: "#1D4ED8",
    tebal: 2,
    putus: null,
    teks: "#14202E",
    teksKecil: "#1D4ED8",
  },
  terkunci: {
    label: "Terkunci",
    isi: "#F1F3F5",
    tepi: "#AEB6BF",
    tebal: 1.25,
    putus: "5 4",
    teks: "#5D6873",
    teksKecil: "#7A848E",
  },
});

const KERTAS = "#FAFAF7";
const TINTA = "#14202E";
const TINTA_2 = "#4A5868";
const GARIS = "#A3ADB8";
const BIRU = "#1D4ED8";
const ABU = "#C5CCD3";
const HURUF = "Inter, 'Segoe UI', system-ui, -apple-system, sans-serif";
const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const KEPALA = 104;
const KAKI = 64;
const MAKS_NAMA = 25;

/** Meloloskan teks agar aman di dalam elemen dan atribut XML. */
export function lolosXml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Membungkus nama ke paling banyak `baris` baris berisi paling banyak `lebar` huruf.
 * Kata yang terlalu panjang dipangkas; sisa teks di baris terakhir diberi elipsis.
 */
export function bungkus(s: string, lebar: number, baris = 2): string[] {
  const kata = s
    .trim()
    .split(/\s+/)
    .filter((x) => x.length > 0);
  const hasil: string[] = [];
  let kini = "";
  for (const [i, k] of kata.entries()) {
    const calon = kini === "" ? k : `${kini} ${k}`;
    if ([...calon].length <= lebar) {
      kini = calon;
      continue;
    }
    if (kini !== "") {
      hasil.push(kini);
    }
    kini = k;
    if (hasil.length === baris - 1) {
      return [...hasil, pangkas(kata.slice(i).join(" "), lebar)];
    }
  }
  return kini === "" ? hasil : [...hasil, pangkas(kini, lebar)];
}

/** Memangkas teks panjang dengan elipsis tanpa memotong pasangan surrogate. */
export function pangkas(s: string, maks: number): string {
  const huruf = [...s.trim().replace(/\s+/g, " ")];
  return huruf.length <= maks
    ? huruf.join("")
    : `${huruf
        .slice(0, maks - 1)
        .join("")
        .trimEnd()}…`;
}

/** "2026-12-21" → "21 Desember 2026"; "2026-12-21" → "21 Des" bila ringkas. */
export function tanggalPanjang(iso: string, ringkas = false): string {
  const [t, b, h] = iso.split("-").map(Number);
  const bulan = BULAN[(b ?? 1) - 1] ?? "";
  return ringkas ? `${h} ${bulan.slice(0, 3)}` : `${h} ${bulan} ${t}`;
}

const angka = (n: number): string => String(Math.round(n * 10) / 10);

const penanda = (id: string, warna: string): string =>
  `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 1L9 5L0 9z" fill="${warna}"/></marker>`;

function keterangan(c: StatusKonsep): string {
  switch (c.status) {
    case "dikuasai":
      return c.jatuhTempo === null ? "dikuasai" : `tinjau ${tanggalPanjang(c.jatuhTempo, true)}`;
    case "perlu-diulang":
      return `retensi ${Math.round((c.retensi ?? 0) * 100)}%`;
    case "siap":
      if (c.fondasiRapuh.length > 0) {
        return "siap setelah fondasi diulang";
      }
      return c.penerus > 0 ? `siap, membuka ${c.penerus} konsep` : "siap, konsep ujung";
    default:
      return "terkunci";
  }
}

function namaKonsep(peta: Peta, id: string): string {
  return peta.konsep.find((c) => c.id === id)?.nama ?? id;
}

function deskripsi(peta: Peta): string {
  const r = peta.ringkasan;
  const langkah = peta.rencana[0];
  const awal =
    langkah === undefined
      ? "Tidak ada langkah tersisa."
      : `Langkah pertama: ${langkah.aksi} ${namaKonsep(peta, langkah.id)}.`;
  return (
    `Peta ${peta.konsep.length} konsep pada ${peta.tanggal}: ${r.dikuasai} dikuasai, ` +
    `${r["perlu-diulang"]} perlu diulang, ${r.siap} siap dipelajari, ${r.terkunci} terkunci. ${awal}`
  );
}

/** Menggambar peta penguasaan sebagai dokumen SVG mandiri. */
export function gambarPeta(k: Kurikulum, peta: Peta): string {
  const tl = aturTataLetak(k);
  const { lebarSimpul: w, tinggiSimpul: h } = UKURAN_BAWAAN;
  const lebar = Math.max(tl.lebar, 760);
  const tinggi = KEPALA + tl.tinggi + KAKI;
  const status = new Map(peta.konsep.map((c) => [c.id, c]));
  const urutanRencana = new Map(peta.rencana.map((l, i) => [l.id, i + 1]));
  const geserX = (lebar - tl.lebar) / 2;
  const posisi = (id: string): { x: number; y: number } => {
    const s = tl.simpul.get(id);
    return { x: (s?.x ?? 0) + geserX, y: (s?.y ?? 0) + KEPALA };
  };

  const sisi = tl.sisi.map(([a, b]) => {
    const p = posisi(a);
    const q = posisi(b);
    const x1 = p.x + w;
    const y1 = p.y + h / 2;
    const x2 = q.x - 2;
    const y2 = q.y + h / 2;
    const c = (x2 - x1) / 2;
    const tujuan = status.get(b)?.status;
    const kelas =
      tujuan === "siap" ? "sisi sisi-siap" : tujuan === "terkunci" ? "sisi sisi-kunci" : "sisi";
    return `<path class="${kelas}" d="M${angka(x1)} ${angka(y1)}C${angka(x1 + c)} ${angka(y1)} ${angka(x2 - c)} ${angka(y2)} ${angka(x2)} ${angka(y2)}"/>`;
  });

  const simpul = peta.konsep.map((c) => {
    const g = GAYA_STATUS[c.status];
    const { x, y } = posisi(c.id);
    const nomor = urutanRencana.get(c.id);
    const lencana =
      nomor === undefined
        ? ""
        : `<g class="lencana"><circle cx="${angka(x + w - 4)}" cy="${angka(y + 4)}" r="11" fill="${TINTA}" stroke="${KERTAS}" stroke-width="2"/><text x="${angka(x + w - 4)}" y="${angka(y + 8)}" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">${nomor}</text></g>`;
    const putus = g.putus === null ? "" : ` stroke-dasharray="${g.putus}"`;
    const nama = bungkus(c.nama, MAKS_NAMA);
    const atas = nama.length > 1 ? 22 : 30;
    const batang =
      c.status === "perlu-diulang"
        ? `<rect x="${angka(x + 14)}" y="${angka(y + h - 8)}" width="${angka(w - 28)}" height="3" rx="1.5" fill="#F2D9A6"/><rect x="${angka(x + 14)}" y="${angka(y + h - 8)}" width="${angka((w - 28) * (c.retensi ?? 0))}" height="3" rx="1.5" fill="${g.tepi}"/>`
        : "";
    return [
      `<g class="simpul" data-id="${lolosXml(c.id)}" data-status="${c.status}">`,
      `<title>${lolosXml(`${c.nama} (${g.label})`)}</title>`,
      `<rect x="${angka(x)}" y="${angka(y)}" width="${w}" height="${h}" rx="10" fill="${g.isi}" stroke="${g.tepi}" stroke-width="${g.tebal}"${putus}/>`,
      nama
        .map(
          (b, i) =>
            `<text x="${angka(x + 14)}" y="${angka(y + atas + i * 17)}" font-size="14" font-weight="600" fill="${g.teks}">${lolosXml(b)}</text>`,
        )
        .join(""),
      `<text x="${angka(x + 14)}" y="${angka(y + atas + nama.length * 17 + 2)}" font-size="11.5" style="font-variant-numeric:tabular-nums" fill="${g.teksKecil}">${lolosXml(keterangan(c))}</text>`,
      batang,
      lencana,
      "</g>",
    ].join("");
  });

  const legenda = (Object.keys(GAYA_STATUS) as Status[]).map((s, i) => {
    const g = GAYA_STATUS[s];
    const x = 32 + i * 168;
    const y = tinggi - 38;
    const putus = g.putus === null ? "" : ` stroke-dasharray="${g.putus}"`;
    return `<g><rect x="${x}" y="${y}" width="22" height="14" rx="4" fill="${g.isi}" stroke="${g.tepi}" stroke-width="${g.tebal}"${putus}/><text x="${x + 30}" y="${y + 11.5}" font-size="12" fill="${TINTA_2}">${g.label} (${peta.ringkasan[s]})</text></g>`;
  });

  const judul = `Peta penguasaan: ${peta.judul}`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${angka(lebar)} ${angka(tinggi)}" width="${angka(lebar)}" height="${angka(tinggi)}" role="img" aria-labelledby="pke-judul pke-desk" font-family="${HURUF}">`,
    `<title id="pke-judul">${lolosXml(judul)}</title>`,
    `<desc id="pke-desk">${lolosXml(deskripsi(peta))}</desc>`,
    `<defs>${penanda("pke-panah", GARIS)}${penanda("pke-panah-siap", BIRU)}${penanda("pke-panah-kunci", ABU)}</defs>`,
    `<style>.sisi{fill:none;stroke:${GARIS};stroke-width:1.4;marker-end:url(#pke-panah)}.sisi-siap{stroke:${BIRU};stroke-width:1.6;marker-end:url(#pke-panah-siap)}.sisi-kunci{stroke:${ABU};stroke-dasharray:4 4;marker-end:url(#pke-panah-kunci)}</style>`,
    `<rect width="100%" height="100%" fill="${KERTAS}"/>`,
    `<text x="32" y="44" font-size="20" font-weight="700" fill="${TINTA}">${lolosXml(pangkas(judul, 72))}</text>`,
    `<text x="32" y="68" font-size="13" fill="${TINTA_2}">${lolosXml(`Keadaan pada ${tanggalPanjang(peta.tanggal)}, ${peta.konsep.length} konsep. Angka dalam lingkaran menunjukkan urutan rencana belajar.`)}</text>`,
    `<line x1="32" y1="84" x2="${angka(lebar - 32)}" y2="84" stroke="#E3E6EA"/>`,
    `<g class="sisi-semua">${sisi.join("")}</g>`,
    `<g class="simpul-semua">${simpul.join("")}</g>`,
    `<g class="legenda">${legenda.join("")}</g>`,
    "</svg>",
  ].join("\n");
}
