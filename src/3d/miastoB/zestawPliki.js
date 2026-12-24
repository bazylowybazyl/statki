// MIASTO ROZRYWKI: wczytanie zestawu modeli `assets/terra-nova/miasto-b/` (robi go `scripts/miastoB-gry.mjs`, tam opis bajtów). Bez three.
//
// Wszystkie modele i poziomy leżą w JEDNYM buforze wierzchołków i jednym buforze indeksów: rysunki pośrednie wybierają z nich zakresy
// (`zestaw.js`), więc liczba modeli nie zmienia liczby rysunków three.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// AGENT: adres jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje katalog do wydania.
const adres = (nazwa) => new URL(`../../../assets/terra-nova/miasto-b/${nazwa}`, import.meta.url);
export const WERSJA_ZESTAWU = 2, STRIDE = 16, STRIDE_EKRANU = 32;

async function plik(nazwa, pobierz) {
  const r = await pobierz(adres(nazwa));
  if (!r.ok) throw new Error(`miasto B: ${nazwa} ${r.status}`);
  return r;
}

/**
 * → { opis, modele: [{ id, …, poziomy: [{ od, ile, baza, pudlo }], szklo?: [...], ekrany? }], wierzcholki: Uint8Array, indeksy: Uint32Array, wierzcholkiS, indeksyS, braki }.
 * `od`, `ile` — zakres indeksów, `baza` — pierwszy wierzchołek. Część, której plik się nie wczytał, wypada z całym rozstawieniem.
 */
export async function wczytajPlikiZestawu(pobierz = fetch) {
  const opis = await (await plik('miasto-b.json', pobierz)).json(), braki = [];
  if (opis.wersja !== WERSJA_ZESTAWU) throw new Error(`miasto B: zestaw w wersji ${opis.wersja}, gra czyta ${WERSJA_ZESTAWU}; puść scripts/blender/tor21/miasto-b/eksport.py`);
  await MeshoptDecoder.ready;
  const pliki = new Map(); await Promise.all(Object.entries(opis.czesci).map(async ([cz, c]) => { try { pliki.set(cz, new Uint8Array(await (await plik(c.plik, pobierz)).arrayBuffer())); } catch (e) { braki.push(`${cz}: ${e.message}`); } }));
  const uzyte = new Set(Object.values(opis.rozstaw).flatMap((r) => Object.keys(r))), lista = Object.entries(opis.modele).filter(([id, m]) => uzyte.has(id) && pliki.has(m.czesc));
  // rozmiary, potem rozpakowanie wprost na miejsce
  const S = { v: 0, i: 0, vS: 0, iS: 0 }, siatki = new Map();
  const miejsce = (g, sz, klucz) => { const k = `${klucz}:${g.v[0]}`; let q = siatki.get(k); if (!q) { siatki.set(k, q = { g, sz, klucz, od: sz ? S.iS : S.i, ile: g.i[2], baza: sz ? S.vS : S.v, wierzcholki: g.v[2], pudlo: g.pudlo }); if (sz) { S.vS += g.v[2]; S.iS += g.i[2]; } else { S.v += g.v[2]; S.i += g.i[2]; } } return q; };
  const modele = lista.map(([id, m]) => ({ ...m, id, poziomy: m.poziomy.map((g) => miejsce(g, false, m.czesc)), szklo: m.szklo?.map((g) => miejsce(g, true, m.czesc)) ?? null }));
  const v = new Uint8Array(S.v * STRIDE), i = new Uint32Array(S.i), vS = new Uint8Array(S.vS * STRIDE), iS = new Uint32Array(S.iS);
  let nr = 0; for (const q of siatki.values()) {
    const z = pliki.get(q.klucz), [av, bv, nv] = q.g.v, [ai, bi, ni] = q.g.i, cel = q.sz ? vS : v, ind = q.sz ? iS : i;
    MeshoptDecoder.decodeVertexBuffer(cel.subarray(q.baza * STRIDE, (q.baza + nv) * STRIDE), nv, STRIDE, z.subarray(av, av + bv));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ind.buffer, q.od * 4, ni * 4), ni, 4, z.subarray(ai, ai + bi));
    if (++nr % 40 === 0) await new Promise((ok) => setTimeout(ok));      // kurtyna ładowania ma się ruszać
  }
  for (const m of modele) if (m.ekrany) m.ekrany = m.ekrany.map((e) => { const [a, b, n] = e.v, d = new Uint8Array(n * STRIDE_EKRANU); MeshoptDecoder.decodeVertexBuffer(d, n, STRIDE_EKRANU, pliki.get(m.czesc).subarray(a, a + b)); return { nazwa: e.nazwa, u: e.u, n, dane: new Float32Array(d.buffer) }; });
  // wszystkie miejsca jednego modelu razem, niezależnie od tego, która część go stawia
  const miejsca = new Map(); for (const r of Object.values(opis.rozstaw)) for (const [id, t] of Object.entries(r)) { const q = miejsca.get(id); if (q) q.push(...t); else miejsca.set(id, t.slice()); }
  for (const id of miejsca.keys()) if (!modele.some((m) => m.id === id)) braki.push(`brak modelu ${id}`);
  return { opis, modele, miejsca, wierzcholki: v, indeksy: i, wierzcholkiS: vS, indeksyS: iS, braki };
}
