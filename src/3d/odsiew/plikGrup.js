// PLIK GRUP (`.grp`): wynik `scripts/grupy-modeli.mjs` dla jednego modelu. Czysty JS.
//   'GRP2' | długość nagłówka | nagłówek JSON { zrodla: [{ nazwa, wierzcholki, poziomy, grupy: [od, ile], indeksy: [bajt od, bajtów, ile], dodatki: [od, ile, srednich] }] } | grupy f32 | dodatki f32 | indeksy (meshopt, ok. 3,3 bajta na trójkąt)
// Indeksy odnoszą się do wierzchołków źródła, więc pliku nie wolno użyć z inną wersją modelu: `wierzcholki` musi się zgadzać.
// AGENT: kolejność rogów trójkąta MUSI zostać. Dane bez interpolacji (rola, klucz szyby, numer okna) karta bierze z pierwszego rogu, więc koder `encodeIndexBuffer`, który
// obraca rogi, zmieniał odbicia w co trzeciej szybie. `encodeIndexSequence` nie rusza niczego i waży tyle samo.
// Dodatki to wierzchołki bryły dalekiej (położenie 3, normalna 3, średnie): mają numery od `wierzcholki` w górę.

/** Liczb na grupę: kula 4, stożek 4, blad, rodzic, od (trójkąt w indeksach źródła), ile + 256 · ruch. */
export const LICZB_GRUPY = 12;
const MAGIA = 0x32505247;      // „GRP2” od najmłodszego bajtu

/** Odcisk położeń wierzchołków: ta sama liczba wierzchołków w innej kolejności to inny model. Próbka 512 wierzchołków, z dokładnością do milimetra. */
export function odciskModelu(pol) {
  const n = pol.length / 3, krok = Math.max(1, Math.floor(n / 512)); let h = 2166136261; for (let i = 0; i < n; i += krok) for (let k = 0; k < 3; k++) h = Math.imul(h ^ Math.round(pol[3 * i + k] * 1000), 16777619) >>> 0;
  return h;
}

/** `koder` — `MeshoptEncoder` (gotowy: po `await koder.ready`). */
export function zapiszGrupy(zrodla, koder) {
  const H = { zrodla: [] }, IDX = zrodla.map((z) => koder.encodeIndexSequence(new Uint8Array(z.indeks.buffer, z.indeks.byteOffset, z.indeks.byteLength), z.indeks.length, 4)); let ng = 0, nd = 0, ni = 0;
  zrodla.forEach((z, k) => {
    const D = z.dodatki, ile = D ? D.pol.length / 3 : 0;
    H.zrodla.push({ nazwa: z.nazwa, wierzcholki: z.wierzcholki, odcisk: z.odcisk ?? null, poziomy: z.poziomy, grupy: [ng, z.grupy.length], indeksy: [ni, IDX[k].length, z.indeks.length], dodatki: [nd, ile, ile ? D.sr.length / ile : 0], opisDalekiej: D?.opis ?? null });
    ng += z.grupy.length; nd += D ? 2 * D.pol.length + D.sr.length : 0; ni += IDX[k].length;
  });
  const j = new TextEncoder().encode(JSON.stringify(H)), od = 8 + (j.length + 3 & ~3), oD = od + 4 * ng * LICZB_GRUPY, oI = oD + 4 * nd, wy = new Uint8Array(oI + ni), dv = new DataView(wy.buffer);
  dv.setUint32(0, MAGIA, true); dv.setUint32(4, j.length, true); wy.set(j, 8);
  const G = new Float32Array(wy.buffer, od, ng * LICZB_GRUPY), D = new Float32Array(wy.buffer, oD, nd);
  zrodla.forEach((z, k) => {
    const q = H.zrodla[k]; z.grupy.forEach((g, i) => G.set([...g.kula, ...g.stozek, g.blad, g.rodzic, g.od, g.ile + (g.ruch ? 256 : 0)], (q.grupy[0] + i) * LICZB_GRUPY)); wy.set(IDX[k], oI + q.indeksy[0]);
    if (z.dodatki) { let o = q.dodatki[0]; for (const t of [z.dodatki.pol, z.dodatki.nor, z.dodatki.sr]) { D.set(t, o); o += t.length; } }
  });
  return wy;
}

/** → [{ nazwa, wierzcholki, poziomy, grupy: Float32Array (po `LICZB_GRUPY`), indeks: Uint32Array, dodatki: { ile, pol, nor, sr, srednich } | null }]. `dekoder` — gotowy `MeshoptDecoder`. */
export function czytajGrupy(bufor, dekoder) {
  const dv = new DataView(bufor); if (bufor.byteLength < 8 || dv.getUint32(0, true) !== MAGIA) throw new Error('to nie jest plik grup (GRP2)');
  const nj = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(bufor, 8, nj))), od = 8 + (nj + 3 & ~3), ng = H.zrodla.reduce((s, z) => s + z.grupy[1], 0), nd = H.zrodla.reduce((s, z) => s + z.dodatki[1] * (6 + z.dodatki[2]), 0), oD = od + 4 * ng * LICZB_GRUPY;
  return H.zrodla.map((z) => {
    const [d, n, k] = z.dodatki, indeks = new Uint32Array(z.indeksy[2]); dekoder.decodeIndexSequence(new Uint8Array(indeks.buffer), indeks.length, 4, new Uint8Array(bufor, oD + 4 * nd + z.indeksy[0], z.indeksy[1]));
    return { nazwa: z.nazwa, wierzcholki: z.wierzcholki, odcisk: z.odcisk ?? null, poziomy: z.poziomy, grupy: new Float32Array(bufor, od + 4 * z.grupy[0] * LICZB_GRUPY, z.grupy[1] * LICZB_GRUPY), indeks,
      dodatki: n ? { ile: n, pol: new Float32Array(bufor, oD + 4 * d, 3 * n), nor: new Float32Array(bufor, oD + 4 * (d + 3 * n), 3 * n), sr: new Float32Array(bufor, oD + 4 * (d + 6 * n), k * n), srednich: k, opis: z.opisDalekiej ?? null } : null };
  });
}
