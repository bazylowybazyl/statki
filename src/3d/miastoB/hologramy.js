// PALMA NOVA: HOLOGRAMY Z REKLAMAMI ATRAKCJI, NEONY PÓŁŚWIATKA I EKRANY BUDOWLI. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Hologramy”.
//
//   const h = await wczytajHologramy({ uklad, slonce, ctx, W });   grupa.add(...h.siatki);   h.klatka(oko, czas, widok);
//
// Osiem hologramów i neony to jedna siatka i dwa rysunki (wnętrza brył, potem przody): każdy hologram jest rekordem `drawIndexedIndirect`, a lista
// rekordów idzie od najdalszego, więc bliższy zasłania dalszego. Ekrany budowli rysuje `ekranyMiasta.js`: trzeci rysunek, ten sam atlas napisów.
import * as THREE from 'three/webgpu';
import { utworzReklamy, wczytajKadry } from './ekranyMiasta.js';
import { HOLO, RODZAJ, zbudujHologramy } from './hologramyKsztalty.js';
import { materialHologramow, uniformyHologramow } from './hologramyMaterial.js';
import { zlozAtlasMiasta } from './hologramyNapisy.js';
import { utworzRuch } from './hologramyRuch.js';
import { szyldyZapadliska } from './neonyZapadliska.js';
import { zwolnijSiatke, zwolnijTeksture } from './zwolnijPamiec.js';
import { napisyMiasta } from '../../data/reklamyMiastaB.js';

const NAZWA = 'RingStocznia:B:hologramy:';
/**
 * Jasność obrazu (strojona na karcie): litery stoją tuż pod progiem poświaty gry, a linie i światełka nad nim. Powyżej `szczyt` światło rośnie trzy razy
 * wolniej: bez tego poświata zalewała tarczę i napisy bielą. Nocą hologram zostaje słabszy od linii budynków.
 */
export const WYGLAD_HOLO = { dzien: .64, noc: .58, szczyt: .95 };
/** Rodzaje rysowane raz, w przejściu przodów: napisy, światło i drobiny. */
const NR_TARCZY = HOLO.indexOf('fortuna'), PRZOD = new Set([RODZAJ.SNOP, RODZAJ.SOCZEWKA, RODZAJ.LUNA, RODZAJ.PYL, RODZAJ.KROPLA, RODZAJ.NAPIS]);

/**
 * Bryły światła do odbić w lagunie (umowa z „Wodą i światłem”): plan w metrach, `r` — pół szerokości, `barwa · moc` — średnia jasność nocą razem z napisem.
 * `moc` tarczy idzie za jej gaśnięciem przed okrętem.
 */
function odbiciaHologramow({ miejsca: M }) {
  const q = (id, m, dx, dg, r, h0, h1, barwa, moc) => ({ id, x: m.x + dx, g: m.g + dg, r, h0, h1, barwa, moc, pelna: moc });
  return [q('rejs', M.manta, 60, 40, 300, 800, 1190, [.42, .92, .88], .75), q('golfsztrom', M.szpilka, 60, -230, 290, 1215, 1440, [.80, .62, .50], .45), q('fortuna', M.kolo, 0, 0, 566, 75, 1370, [1, .66, .40], .70), q('zeton', M.wir, 0, 0, 220, 1040, 1660, [.72, .50, 1], .95),
    q('meduza', M.meduza, 0, 0, 180, 360, 1030, [.20, .85, .80], .55), q('ryba', M.park, 0, 0, 230, 700, 1690, [.30, .85, .88], .40), q('rozdanie', M.wachlarz, 0, 0, 270, 1640, 2090, [.45, .68, 1], .75)];
}
/** Tekstura pól odległości z mipmapami. */
export function teksturaNapisow(A, anizotropia = 4) {
  const t = new THREE.DataTexture(A.dane, A.W, A.H, THREE.RedFormat, THREE.UnsignedByteType); Object.assign(t, { name: 'Palma Nova napisy', minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: anizotropia, needsUpdate: true }); return t;
}
/** Dwie siatki na wspólnych wierzchołkach: przody z całą treścią i wnętrza brył w odwrotnej kolejności (arkusze widziane od tyłu układają się wtedy poprawnie). */
export function geometrieHologramow(G) {
  const n = G.kawalki.length, tyl = [], rekP = new Uint32Array(n * 5), rekT = new Uint32Array(n * 5), at = { position: [G.poz, 3], normal: [G.nor, 3], hoK: [G.kol, 4], hoD: [G.dane, 4], hoE: [G.opis, 4] }, atrybuty = Object.fromEntries(Object.entries(at).map(([k, [d, w]]) => [k, new THREE.BufferAttribute(d, w)]));
  G.kawalki.forEach((k, i) => { const od = tyl.length; for (let j = k.od + k.ile - 3; j >= k.od; j -= 3) if (!PRZOD.has(Math.round(G.dane[G.idx[j] * 4]))) tyl.push(G.idx[j], G.idx[j + 1], G.idx[j + 2]); rekP.set([k.ile, 1, k.od, 0, 0], i * 5); rekT.set([tyl.length - od, 1, od, 0, 0], i * 5); });
  const geo = (idx, rek) => { const g = new THREE.BufferGeometry(); for (const k of Object.keys(atrybuty)) g.setAttribute(k, atrybuty[k]); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setIndirect(new THREE.IndirectStorageBufferAttribute(rek, 5), [0]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g; };
  return { przod: geo(G.idx, rekP), tyl: geo(Uint32Array.from(tyl), rekT), kawalkiHolo: Int32Array.from(G.kawalki.map((k) => k.holo)), trojkaty: G.kawalki.map((k, i) => (k.ile + rekT[i * 5]) / 3) };
}

/** `atlas`, `kadry` — gotowe napisy i plansza obrazów (testy i narzędzia). */
export async function wczytajHologramy({ uklad, slonce, ctx = null, W, atlas = null, kadry = undefined }) {
  const oddech = () => new Promise((ok) => setTimeout(ok)), A = atlas ?? zlozAtlasMiasta(napisyMiasta()); await oddech();
  const zestaw = ctx?.miastoB?.czesci?.find((q) => q.id === 'zestaw')?.O ?? null, ruch = utworzRuch(uklad), R = ruch.wy, G = zbudujHologramy(A, zestaw ? szyldyZapadliska(zestaw) : []), g = geometrieHologramow(G); await oddech();
  const tex = teksturaNapisow(A, Math.min(8, ctx?.Core3D?.getMaxAnisotropy?.() ?? 4)), U = uniformyHologramow(), rozmiar = { W: A.W, H: A.H };
  const matP = materialHologramow({ W, U, atlas: tex, rozmiar }), matT = materialHologramow({ W, U, atlas: tex, rozmiar, strona: THREE.BackSide, wspolny: { positionNode: matP.positionNode, outputNode: matP.outputNode } });
  const siatka = (nazwa, geo, mat, kolejnosc) => { const m = new THREE.Mesh(geo, mat); m.name = NAZWA + nazwa; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = kolejnosc; return m; };
  const tyl = siatka('wnętrza', g.tyl, matT, 3), przod = siatka('bryły', g.przod, matP, 3.01), anizo = Math.min(8, ctx?.Core3D?.getMaxAnisotropy?.() ?? 4), reklamy = await utworzReklamy({ ekrany: ctx?.miastoB?.ekrany, atlas: A, tekstura: tex, W, slonce, obrazy: kadry === undefined ? await wczytajKadry(anizo) : kadry }), siatki = [tyl, przod, ...(reklamy ? [reklamy.siatka] : [])], kawalek = new Int32Array(16).fill(-1); g.kawalkiHolo.forEach((h, i) => { kawalek[h] = i; });
  const stan = { trojkaty: 0, rysunki: 0, instancje: 0, hologramy: 0, pamiec: 0 }; let zwolnione = false, przejete = false; const odbicia = odbiciaHologramow(R), odbTarcza = odbicia.find((q) => q.id === 'fortuna'), okret = { x: 0, y: 0, z: 0 }, S = uklad.srodekRingu;
  for (const a of Object.values(g.przod.attributes)) stan.pamiec += a.array.byteLength; stan.pamiec += (reklamy?.pamiec ?? 0) + g.przod.index.array.byteLength + g.tyl.index.array.byteLength + A.dane.byteLength;
  const wpisz = (cel, z) => { for (let i = 0; i < cel.length; i++) cel[i].set(z[i * 4], z[i * 4 + 1], z[i * 4 + 2], z[i * 4 + 3]); };
  /** Okręt gracza w ramie miasta: tarcza w Kole ustępuje jemu, nie kamerze. */
  function gdzieOkret() { const p = ctx?.okr3d?.obrazGracza?.()?.rama?.pos, u = ctx?.u; if (!p || !u) return null; return uklad.zRingu(u.X + p[0] - S.x, u.Y + p[1] - S.y, p[2], okret); }

  function klatka(oko, czas, widok) {
    stan.rysunki = stan.trojkaty = stan.hologramy = 0; if (!widok.gotowe) { for (const m of siatki) m.visible = false; if (przejete) { przejete = false; zestaw?.pokazEkrany?.(true); } return; }
    if (reklamy && !przejete) { przejete = true; zestaw?.pokazEkrany?.(false); }      // zastępczy obraz zestawu znika dopiero, gdy nasze ekrany są rozgrzane
    const t = czas % 5040, f = widok.przod, tg = Math.tan(widok.fov * Math.PI / 360), pol = Math.atan(tg * Math.sqrt(1 + widok.aspect * widok.aspect)), c = Math.cos(pol), s = Math.sin(pol); ruch.klatka(t, oko, gdzieOkret());
    U.czas.value = t; U.px.value = 2 * tg / Math.max(400, widok.wiersze || 1080); U.noc.value = widok.noc; U.moc.value = WYGLAD_HOLO.dzien + (WYGLAD_HOLO.noc - WYGLAD_HOLO.dzien) * widok.noc; U.szczyt.value = WYGLAD_HOLO.szczyt; wpisz(U.t.ramki, R.ramki); wpisz(U.t.stan, R.stan); wpisz(U.t.snopy, R.snopy); wpisz(U.t.luny, R.luny); odbTarcza.moc = odbTarcza.pelna * R.stan[NR_TARCZY * 4];
    const oP = g.przod.indirectOffset, oT = g.tyl.indirectOffset; let n = 0, tr = 0; for (let i = 0; i < R.ile; i++) { const h = R.kolej[i], k = kawalek[h]; if (k < 0 || !ruch.wKadrze(h, oko, f, c, s)) continue; oP[n] = oT[n] = k * 20; n++; tr += g.trojkaty[k]; }
    oP.length = oT.length = n; tyl.visible = przod.visible = n > 0; stan.hologramy = n; stan.trojkaty = tr; stan.rysunki = n ? 2 : 0; g.przod.setDrawRange(0, Math.max(3, tr * 3)); g.tyl.setDrawRange(0, 3);
    if (reklamy) { reklamy.klatka(t, U.px.value); reklamy.siatka.visible = true; stan.rysunki++; stan.trojkaty += reklamy.trojkaty; }
  }
  return { siatki, klatka, kroki: [], ekrany: [], odbicia, stan, ruch, reklamy, atlas: A, uniformy: U, geometria: G,
    zwolnij(renderer) { let n = 0; for (const m of siatki) n += zwolnijSiatke(renderer, m); n += zwolnijTeksture(renderer, tex); if (n && !zwolnione) { zwolnione = true; G.poz = G.nor = G.kol = G.dane = G.opis = G.idx = null; A.dane = null; } return n; },
    dispose() { g.przod.dispose(); g.tyl.dispose(); matP.dispose(); matT.dispose(); tex.dispose(); reklamy?.dispose(); if (przejete) zestaw?.pokazEkrany?.(true); } };
}
