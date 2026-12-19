/** Pembangkit bilangan acak semu mulberry32 yang dapat diulang dari benih 32-bit. */
export function pembangkitAcak(benih: number): () => number {
  if (!Number.isInteger(benih)) {
    throw new RangeError(`Benih harus bilangan bulat, diterima ${benih}.`);
  }
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
