// PLIK GRUP (`.grp`): wynik `scripts/grupy-modeli.mjs` dla jednego modelu. Czysty JS.
//   'GRP1' | długość nagłówka | nagłówek JSON { zrodla: [{ nazwa, wierzcholki, poziomy, grupy: [od, ile], indeksy: [od, ile], dodatki: [od, ile, srednich] }] } | grupy f32 | dodatki f32 | indeksy u32
// Indeksy odnoszą się do wierzchołków źródła, więc pliku nie wolno użyć z inną wersją modelu: `wierzcholki` musi się zgadzać.
// Dodatki to wierzchołki bryły dalekiej (położenie 3, normalna 3, średnie): mają numery od `wierzcholki` w górę.

/** Liczb na grupę: kula 4, stożek 4, blad, rodzic, od (trójkąt w indeksach źródła), ile + 256 · ruch. */
export const LICZB_GRUPY = 12;
const MAGIA = 0x31505247;      // „GRP1” od najmłodszego bajtu

export function zapiszGrupy(zrodla) {
  const H = { zrodla: [] }; let ng = 0, ni = 0, nd = 0;
  for (const z of zrodla) { H.zrodla.push({ nazwa: z.nazwa, wierzcholki: z.wierzcholki, poziomy: z.poziomy, grupy: [ng, z.grupy.length], indeksy: [ni, z.indeks.length], dodatki: [nd, z.dodatki ? z.dodatki.pol.length / 3 : 0, z.dodatki ? z.dodatki.sr.length / (z.dodatki.pol.length / 3 || 1) : 0] }); nd += z.dodatki ? 2 * z.dodatki.pol.length + z.dodatki.sr.length : 0; ng += z.grupy.length; ni += z.indeks.length; }
  const j = new TextEncoder().encode(JSON.stringify(H)), od = 8 + (j.length + 3 & ~3), wy = new Uint8Array(od + 4 * (ng * LICZB_GRUPY + nd + ni)), dv = new DataView(wy.buffer);
  dv.setUint32(0, MAGIA, true); dv.setUint32(4, j.length, true); wy.set(j, 8);
  const G = new Float32Array(wy.buffer, od, ng * LICZB_GRUPY), D = new Float32Array(wy.buffer, od + 4 * ng * LICZB_GRUPY, nd), I = new Uint32Array(wy.buffer, od + 4 * (ng * LICZB_GRUPY + nd), ni);
  zrodla.forEach((z, k) => { const q = H.zrodla[k]; z.grupy.forEach((g, i) => G.set([...g.kula, ...g.stozek, g.blad, g.rodzic, g.od, g.ile + (g.ruch ? 256 : 0)], (q.grupy[0] + i) * LICZB_GRUPY)); I.set(z.indeks, q.indeksy[0]); if (z.dodatki) { D.set(z.dodatki.pol, q.dodatki[0]); D.set(z.dodatki.nor, q.dodatki[0] + z.dodatki.pol.length); D.set(z.dodatki.sr, q.dodatki[0] + 2 * z.dodatki.pol.length); } });
  return wy;
}

/** → [{ nazwa, wierzcholki, poziomy, grupy: Float32Array (po `LICZB_GRUPY`), indeks: Uint32Array, dodatki: { ile, pol, nor, sr, srednich } | null }] na wspólnym buforze. */
export function czytajGrupy(bufor) {
  const dv = new DataView(bufor); if (bufor.byteLength < 8 || dv.getUint32(0, true) !== MAGIA) throw new Error('to nie jest plik grup (GRP1)');
  const nj = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(bufor, 8, nj))), od = 8 + (nj + 3 & ~3), ng = H.zrodla.reduce((s, z) => s + z.grupy[1], 0), nd = H.zrodla.reduce((s, z) => s + (z.dodatki ? z.dodatki[1] * (6 + z.dodatki[2]) : 0), 0), oD = od + 4 * ng * LICZB_GRUPY;
  return H.zrodla.map((z) => {
    const [d, n, k] = z.dodatki ?? [0, 0, 0];
    return { nazwa: z.nazwa, wierzcholki: z.wierzcholki, poziomy: z.poziomy, grupy: new Float32Array(bufor, od + 4 * z.grupy[0] * LICZB_GRUPY, z.grupy[1] * LICZB_GRUPY), indeks: new Uint32Array(bufor, oD + 4 * (nd + z.indeksy[0]), z.indeksy[1]),
      dodatki: n ? { ile: n, pol: new Float32Array(bufor, oD + 4 * d, 3 * n), nor: new Float32Array(bufor, oD + 4 * (d + 3 * n), 3 * n), sr: new Float32Array(bufor, oD + 4 * (d + 6 * n), k * n), srednich: k } : null };
  });
}
