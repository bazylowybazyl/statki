// OBRAZ WIELKIEJ KOLEJKI „GOLFSZTROM”: belka 81 km, 26 składów, pasażerowie, smuga za składem, piana lądowania.
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Kolejka”.
//
//   const k = await wczytajKolejke({ uklad, slonce, ctx, W });   grupa.add(...k.siatki);   k.klatka(oko, czas, widok);
//
// Dwa rysunki na wszystko: bryły i światła. Każdy idzie listą rekordów drawIndexedIndirect (`geometry.indirectOffset`), rekord na model i poziom,
// jak w `zestaw.js`. Co i w której postaci: `kolejkaListy.js` (czyste), wygląd: `materialKolejki.js`. Podpory, dworzec, lej i tunel są nieruchome,
// więc rysuje je zestaw miasta.
import * as THREE from 'three/webgpu';
import { renderGroup, uniform } from 'three/tsl';
import { utworzKolejke } from '../../game/miastoB/kolejka.js';
import { zbierzCaly, zbierzZakres } from '../zakresyWysylki.js';
import { CIEN_B, mapaCieniaB } from './cienMiastaB.js';
import { CZESCI, NA_PUNKT, REKORD, utworzListyKolejki } from './kolejkaListy.js';
import { buforyKolejki, materialKolejki, materialSwiatelKolejki } from './materialKolejki.js';

const NAZWA = 'RingStocznia:B:kolejka:', STRIDE = 16, BAJTY_REKORDU = REKORD * 4, NAJWIECEJ_BRYL = 9;
const u1 = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
// AGENT: adres jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje katalog do wydania.
const adres = (nazwa) => new URL(`../../../assets/terra-nova/miasto-b/${nazwa}`, import.meta.url);
async function plik(nazwa) { const r = await fetch(adres(nazwa)); if (!r.ok) throw new Error(`wielka kolejka: ${nazwa} ${r.status}`); return r; }
export const WERSJA_KOLEJKI = 1;

/** → { opis, tor: ArrayBuffer, modele: ArrayBuffer }. */
export async function wczytajPlikiKolejki() {
  const opis = await (await plik('kolejka.json')).json(); if (opis.wersja !== WERSJA_KOLEJKI) throw new Error(`wielka kolejka: pliki w wersji ${opis.wersja}, gra czyta ${WERSJA_KOLEJKI}; puść scripts/blender/tor21/miasto-b/kolejka/eksport.py`);
  const [tor, modele] = await Promise.all(['kolejka-tor.bin', 'kolejka-modele.bin'].map(async (n) => (await plik(n)).arrayBuffer())); return { opis, tor, modele };
}

function geometria(opis, bufor, rekordy) {
  const nv = opis.wierzcholki, g = new THREE.BufferGeometry(), b16 = new THREE.InterleavedBuffer(new Uint16Array(bufor, 0, nv * STRIDE / 2), STRIDE / 2), b8 = new THREE.InterleavedBuffer(new Uint8Array(bufor, 0, nv * STRIDE), STRIDE);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(b16, 4, 0, true));      // ten sam bufor: three pyta o „position” przy budowie
  g.setAttribute('kolA', new THREE.InterleavedBufferAttribute(b16, 4, 0, true)); g.setAttribute('kolK', new THREE.InterleavedBufferAttribute(b8, 4, 8, true)); g.setAttribute('kolL', new THREE.InterleavedBufferAttribute(b8, 4, 12, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bufor, nv * STRIDE, opis.indeksy), 1)); g.setIndirect(rekordy, []); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g;
}
function wspolna(g, rekordy) { const q = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.setIndirect(rekordy, []); q.boundingSphere = g.boundingSphere; return q; }

/**
 * Belka w mapie cienia miasta: smuga szeroka na belkę, na wysokości szyn. Mapa jest wspólna, więc cień łuków leży na lagunie, plażach i budowlach.
 * `dane` — pole wysokości połówkowe z `mapaCieniaB()`, `sx`, `sy` — przesunięcie rzutu na metr wysokości.
 */
export function cienBelki(dane, listy, sx, sy) {
  const { x0, y0, krok, nx, ny } = CIEN_B, { tor, odcinki } = listy.wynik, zPol = THREE.DataUtils.fromHalfFloat, naPol = THREE.DataUtils.toHalfFloat; let ile = 0;
  for (let i = 0; i < odcinki.length / 8; i++) {
    if (odcinki[i * 8 + 7]) continue;      // tunel
    for (let j = 0; j < CZESCI; j++) {
      const p = (i * (CZESCI + 1) + j) * NA_PUNKT, x = odcinki[i * 8] + tor[p], y = odcinki[i * 8 + 1] + tor[p + 1], z = odcinki[i * 8 + 2] + tor[p + 2] - 14, u = (x - sx * z - x0) / krok, v = (y - sy * z - y0) / krok, r = 1.35;
      for (let b = Math.floor(v - r); b <= Math.floor(v + r); b++) for (let a = Math.floor(u - r); a <= Math.floor(u + r); a++) {
        if (a < 0 || b < 0 || a >= nx || b >= ny || (a + .5 - u) ** 2 + (b + .5 - v) ** 2 > r * r) continue;
        const o = b * nx + a; if (z > zPol(dane[o])) { dane[o] = naPol(z); ile++; }
      }
    }
  }
  return ile;
}

/** `pliki` — gotowy wynik `wczytajPlikiKolejki` (testy i narzędzia). */
export async function wczytajKolejke({ uklad, slonce, ctx, W, pliki = null }) {
  const Z = pliki ?? await wczytajPlikiKolejki(), K = utworzKolejke(Z.opis, Z.tor), listy = utworzListyKolejki(K, uklad, Z.opis.modele), L = listy.wynik;
  // ── Bufory ──
  const s = (t, n) => new THREE.StorageBufferAttribute(t, n), A = { lista: s(L.lista, 2), pudla: s(L.pudla, 4), tor: s(L.tor, 4), odcinki: s(L.odcinki, 4), slady: s(L.slady, 4), wagony: s(L.wagony, 4) }, rekordy = new THREE.IndirectStorageBufferAttribute(L.rekordy, 1), B = buforyKolejki(A);
  const m = Z.opis.miejsca, U = { piksel: u1(.00086, 'kolPiksel'), miejsca: u1(new THREE.Vector4(m.rzedy[0], m.rzedy[1] - m.rzedy[0], m.kolumny[9] - m.kolumny[8], m.kolumny[8]), 'kolMiejsca') };
  // ── Siatki ──
  const mat = { bryly: materialKolejki({ B, U, W, slonce, nazwa: 'Golfsztrom / bryły' }), swiatla: materialSwiatelKolejki({ B, U, W, nazwa: 'Golfsztrom / smuga i piana' }) }, G = geometria(Z.opis, Z.modele, rekordy);
  const siatka = (nazwa, g, material, kolejnosc) => { const q = new THREE.Mesh(g, material); q.name = NAZWA + nazwa; q.frustumCulled = false; q.matrixAutoUpdate = false; q.visible = false; q.renderOrder = kolejnosc; g.indirectOffset.push(0); return q; };      // rozgrzewka rysuje pierwszy rekord (zero egzemplarzy)
  const bryly = siatka('bryły', G, mat.bryly, .1), swiatla = siatka('światła', wspolna(G, rekordy), mat.swiatla, 2.4), siatki = [bryly, swiatla];
  const stan = { trojkaty: 0, rysunki: 0, instancje: 0, rekordy: 0, skladow: 0, ludzi: 0, brak: 0, cien: 0 };

  /** Lista rekordów do narysowania; skraca się i rośnie tylko wtedy, gdy zmienia się liczba rekordów. */
  function przepisz(q, lista, ile) { const o = q.geometry.indirectOffset; if (o.length !== Math.max(1, ile)) o.length = Math.max(1, ile); for (let i = 0; i < ile; i++) o[i] = lista[i] * BAJTY_REKORDU; q.visible = ile > 0; }
  let cienX = NaN, cienY = NaN, rozmycie = null;
  /** Belka dopisuje się do mapy cienia, gdy zestaw policzył ją od nowa. */
  function cien() {
    const M = mapaCieniaB(), u = M.uniform.value; if (!(u.z > .5) || (u.x === cienX && u.y === cienY)) return;
    cienX = u.x; cienY = u.y; stan.cien = cienBelki(M.dane, listy, u.x, u.y); if (stan.cien) M.tekstura.needsUpdate = true;
  }
  cien();

  /** `oko` { x, y, z } w ramie miasta, `czas` [s] zegara klatki, `widok` { przod, fov, aspect, wiersze, gotowe }. */
  function klatka(oko, czas, widok) {
    stan.rysunki = 0; if (!widok.gotowe) { bryly.visible = swiatla.visible = false; return; }
    listy.klatka(oko, czas, widok); U.piksel.value = 2 * Math.tan(widok.fov * Math.PI / 360) / Math.max(600, widok.wiersze || 1080);
    if (L.zmianaTabeli) zbierzZakres(A.tor, 0, L.iglic * (CZESCI + 1) * NA_PUNKT); zbierzCaly(A.slady); if (L.skladow) zbierzCaly(A.wagony); if (L.ile) zbierzZakres(A.lista, 0, L.ile * 2); rekordy.needsUpdate = true;
    przepisz(bryly, L.bryly, L.ileBryl); przepisz(swiatla, L.swiatla, L.ileSwiatel);
    stan.rysunki = (bryly.visible ? 1 : 0) + (swiatla.visible ? 1 : 0); stan.trojkaty = L.trojkaty; stan.instancje = L.ile; stan.rekordy = L.ileBryl + L.ileSwiatel; stan.skladow = L.skladow; stan.ludzi = L.ludzi; stan.brak = L.brak;
    cien(); if (!rozmycie && ctx?.rozmycieRuchu?.bryly) { rozmycie = pudla; ctx.rozmycieRuchu.bryly.add(rozmycie); }
  }

  // ── Rozmycie ruchu: składy mają własną prędkość ──
  const M3 = new Float64Array(9), najblizsze = new Int32Array(NAJWIECEJ_BRYL), odl = new Float64Array(NAJWIECEJ_BRYL);
  /** Pudła par wagonów najbliższych oka dla `ctx.rozmycieRuchu.bryly` (scena, metry na sekundę). */
  function pudla(R) {
    if (!bryly.visible || !bryly.parent) return; const e = bryly.parent.matrixWorld.elements, { ramy, jestSklad, V } = L, nW = K.wagonow, O = W.oko.value; let n = 0;
    for (let k = 0; k < K.skladow; k++) if (jestSklad[k]) for (let i = 0; i < nW; i += 2) {
      const r = (k * nW + i) * 12, dx = ramy[r] - O.x, dy = ramy[r + 1] - O.y, dz = ramy[r + 2] - O.z, d = dx * dx + dy * dy + dz * dz; if (d > 36e6 || (n === NAJWIECEJ_BRYL && d >= odl[n - 1])) continue;
      let j = n < NAJWIECEJ_BRYL ? n++ : n - 1; while (j > 0 && odl[j - 1] > d) { odl[j] = odl[j - 1]; najblizsze[j] = najblizsze[j - 1]; j--; } odl[j] = d; najblizsze[j] = k * nW + i;
    }
    for (let q = 0; q < n; q++) {
      const a = najblizsze[q] * 12, b = a + 12, x = (ramy[a] + ramy[b]) / 2, y = (ramy[a + 1] + ramy[b + 1]) / 2, z = (ramy[a + 2] + ramy[b + 2]) / 2, v = V[Math.floor(najblizsze[q] / nW)];
      for (let c = 0; c < 3; c++) { const o = a + 3 + c * 3; for (let w = 0; w < 3; w++) M3[w * 3 + c] = e[w] * ramy[o] + e[4 + w] * ramy[o + 1] + e[8 + w] * ramy[o + 2]; }
      const gx = M3[2] * -5, gy = M3[5] * -5, gz = M3[8] * -5;      // skład sięga od kół pod szyną po pałąki
      R.bryla(e[0] * x + e[4] * y + e[8] * z + e[12] + gx, e[1] * x + e[5] * y + e[9] * z + e[13] + gy, e[2] * x + e[6] * y + e[10] * z + e[14] + gz, M3, 28, 17.5, 12, v * M3[0], v * M3[3], v * M3[6]);
    }
  }

  return { siatki, klatka, kroki: [], ekrany: [], stan, kolejka: K, listy, bryly: pudla, uniformy: U,
    dispose() { if (rozmycie) ctx.rozmycieRuchu.bryly.delete?.(rozmycie); for (const q of siatki) q.geometry.dispose(); mat.bryly.dispose(); mat.swiatla.dispose(); } };
}
