// Modele maszyn z Blendera (`scripts/blender/zniwiarz/`, plik `zniwiarze.bin`) → jeden bufor paczek po 128 trójkątów. Wierzchołek to
// SLOW_W słów u32: x, y i16 · 1/128 m; z i16 · 1/128 m; normalna i8 × 3 ze starciem krawędzi; rodzaj, AO, część, ogniwo; uv i16 · 1/16 m.
export const PACZKA_T = 128, SLOW_W = 5, OGNIW = 4;
export const PLIK_MASZYN = 'assets/planety/solar/earth/zniwiarze.bin';

export async function wczytajMaszyny() {
  const p = await fetch(PLIK_MASZYN);
  if (!p.ok) throw new Error('Modele maszyn · ' + p.status);
  return rozlozMaszyny(await new Response(p.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export function rozlozMaszyny(bufor) {
  const n = new DataView(bufor).getUint32(0, true), opis = JSON.parse(new TextDecoder().decode(new Uint8Array(bufor, 4, n))), baza = 4 + n;
  let trojkaty = 0;
  for (const s of opis.siatki) trojkaty += Math.ceil(s.indeksy / 3 / PACZKA_T) * PACZKA_T;
  const wierzcholki = opis.siatki.reduce((a, s) => a + s.wierzcholki, 0), W = new Uint32Array(wierzcholki * SLOW_W), I = new Uint32Array(trojkaty * 3), siatki = {};
  const i16 = x => Math.max(-32768, Math.min(32767, Math.round(x))) & 0xffff;
  let ow = 0, oi = 0;
  for (const s of opis.siatki) {
    const poz = new Float32Array(bufor.slice(baza + s.poz, baza + s.poz + s.wierzcholki * 12)), uv = new Float32Array(bufor.slice(baza + s.uv, baza + s.uv + s.wierzcholki * 8));
    const norm = new Uint32Array(bufor.slice(baza + s.norm, baza + s.norm + s.wierzcholki * 4)), dane = new Uint32Array(bufor.slice(baza + s.dane, baza + s.dane + s.wierzcholki * 4));
    const idx = new Uint32Array(bufor.slice(baza + s.idx, baza + s.idx + s.indeksy * 4));
    for (let i = 0; i < s.wierzcholki; i++) {
      const o = (ow + i) * SLOW_W;
      W[o] = i16(poz[i * 3] * 128) | (i16(poz[i * 3 + 1] * 128) << 16); W[o + 1] = i16(poz[i * 3 + 2] * 128); W[o + 2] = norm[i]; W[o + 3] = dane[i];
      W[o + 4] = i16(uv[i * 2] * 16) | (i16(uv[i * 2 + 1] * 16) << 16);
    }
    const od = oi / 3 / PACZKA_T, ile = Math.ceil(s.indeksy / 3 / PACZKA_T);
    for (let i = 0; i < s.indeksy; i++) I[oi + i] = idx[i] + ow;
    I.fill(ow, oi + s.indeksy, oi + ile * PACZKA_T * 3);
    (siatki[s.nazwa] ??= { poziomy: [], min: s.min, max: s.max, skok: s.skokOgniwa ?? 3.2 }).poziomy[s.lod] = [od, ile];
    ow += s.wierzcholki; oi += ile * PACZKA_T * 3;
  }
  for (const s of Object.values(siatki)) for (let i = 0; i < 3; i++) s.poziomy[i] ??= s.poziomy.slice(0, i).findLast(Boolean) ?? s.poziomy.find(Boolean);
  // Część zajmuje w tabeli 2 · OGNIW wektorów: (środek, rodzaj ruchu), (oś, liczba ogniw).
  const RODZAJE = { ramie: 1, walec: 2, wirnik: 3, chwytak: 4 }, ile = Math.max(0, ...opis.czesci.map(c => c.id)) + 1, czesci = new Float32Array(ile * OGNIW * 8);
  for (const c of opis.czesci) c.ogniwa.slice(0, OGNIW).forEach((o, i) => {
    const k = (c.id * OGNIW + i) * 8;
    // Koła jezdne kręcą się z prędkością robota, a nie jak walce kruszarki.
    czesci.set(o.srodek, k); czesci[k + 3] = c.nazwa.startsWith('kolo') ? 5 : RODZAJE[c.rodzaj] ?? 0; czesci.set(o.os, k + 4); czesci[k + 7] = c.ogniwa.length;
  });
  return { wierzcholki: W, indeksy: I, siatki, czesci, opis };
}
