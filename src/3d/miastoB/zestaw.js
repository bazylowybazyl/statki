// OBRAZ ZESTAWU MODELI MIASTA ROZRYWKI: budynki, Koło, Zapadlisko, palma, podpory kolejki, łodzie. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md.
//
//   const z = await wczytajZestaw({ uklad, slonce, ctx, W });   grupa.add(...z.siatki);   z.klatka(oko, czas, widok);
//
// Trzy rysunki na wszystko: bryły, bryły w pasie progu (z odrzucaniem pikseli) i szkło z kilwaterami. Każdy rysuje listę rekordów
// drawIndexedIndirect (`geometry.indirectOffset`), rekord na model i poziom, `firstInstance` = początek jego kawałka listy egzemplarzy
// (wzór `worldSkinBatch.js`). Do tego jeden rysunek na drzewa modeli (`zestawDrzewa.js`) i jeden na ekrany, dopóki nie weźmie ich moduł propagandy.
import * as THREE from 'three/webgpu';
import { renderGroup, uniform } from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';
import { wczytajPlikiZestawu } from './zestawPliki.js';
import { ustawEgzemplarze, utworzListy } from './zestawListy.js';
import { buforyZestawu, materialEkranow, materialSzklaZestawu, materialZestawu } from './zestawMaterial.js';
import { mapaCieniaB, zwartyWzorCienia } from './cienMiastaB.js';
import { spiszRuchome, utworzRuchome, wczytajZrodla } from './ruchome.js';
import { obrazkiDrzew, utworzDrzewaModeli } from './zestawDrzewa.js';
import { zwolnijSiatke, zwolnijTeksture } from './zwolnijPamiec.js';

const NAZWA = 'RingStocznia:B:zestaw:', DUZY = 60;
/** Mnożnik wszystkich progów poziomów: budżet kadru (2,5–3 mln trójkątów na modele) pozwala trzymać dokładniejsze modele dalej, niż prosi zestaw. */
export const JAKOSC = { progi: 2.2 };
const u1 = (v, n) => uniform(v).setName(n).setGroup(renderGroup);

/**
 * 16 bajtów wierzchołka w jednym buforze: pozycja z normalną, potem barwa z kodem i odsłonięcie z łuną jako cztery słowa po dwa bajty (rozkłada je
 * shader). Osobny widok bajtowy tej samej pamięci to dla three drugi bufor: na karcie leżała druga kopia wszystkich wierzchołków, 96 MB.
 */
function geometria(bajty, indeksy, rekordy) {
  const g = new THREE.BufferGeometry(), b16 = new THREE.InterleavedBuffer(new Uint16Array(bajty.buffer, bajty.byteOffset, bajty.byteLength / 2), 8);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(b16, 4, 0, true));      // ten sam bufor: three pyta o „position” przy budowie
  g.setAttribute('mbA', new THREE.InterleavedBufferAttribute(b16, 4, 0, true)); g.setAttribute('mbB', new THREE.InterleavedBufferAttribute(b16, 4, 4, true));
  g.setIndex(new THREE.BufferAttribute(indeksy, 1)); g.setIndirect(rekordy, []); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g;
}
function siatka(nazwa, g, mat, kolejnosc) {
  const m = new THREE.Mesh(g, mat); m.name = NAZWA + nazwa; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = kolejnosc; return m;
}

/** Tabela wzorów dla shadera: 4 × vec4 na (model, poziom), za nimi 4 × vec4 na (model, poziom szkła). */
export function tabelaWzorow(modele) {
  const M = modele.length, t = new Float32Array(Math.max(1, M * 5) * 16);
  modele.forEach((m, nr) => {
    const r = m.ruch?.rodzaj === 'obreg' ? -m.ruch.kat * Math.PI / 180 : 0, w = (o, pud, od, po) => { t.set([pud[0], pud[1], pud[2], od, pud[3] - pud[0], pud[4] - pud[1], pud[5] - pud[2], po, ...m.srodek, m.r, Math.cos(r), Math.sin(r), Math.tan((m.ruch?.przechyl ?? 0) * Math.PI / 180), m.r > DUZY ? 1 : 0], o * 16); };
    const [a, b, c] = m.progi; for (const [p, od, po] of [[0, 0, a], [1, a, b], [2, b, c]]) w(nr * 3 + p, m.poziomy[p].pudlo, od, po);
    if (m.szklo) for (const p of [0, 1]) w(M * 3 + nr * 2 + p, (m.szklo[p] ?? m.szklo[0]).pudlo, 0, a);
  });
  return t;
}

/** Ekrany wszystkich egzemplarzy w ramie miasta: [{ id, nazwa, egzemplarz, u: [od, do], siatka: { pos, nor, uv, idx, n, trojkaty, pudlo }, zakres }]. U w metrach w stronę czytania, V 0 na dole. */
export function zbierzEkrany(modele, E) {
  const wyn = [], licz = new Map();
  for (let i = 0; i < E.n; i++) {
    const m = modele[E.model[i]]; if (!m.ekrany) continue; const D = E.dane, o = i * 16, q = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]], sk = [D[o + 8], D[o + 9], D[o + 10]], nr = licz.get(m.id) ?? 0; licz.set(m.id, nr + 1);
    const obr = (x, y, z) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; };
    for (const e of m.ekrany) {
      const pos = new Float32Array(e.n * 3), nor = new Float32Array(e.n * 3), uv = new Float32Array(e.n * 2), pud = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; let wys = 0;
      for (let v = 0; v < e.n; v++) { const d = v * 8, p = obr(e.dane[d] * sk[0], e.dane[d + 1] * sk[1], e.dane[d + 2] * sk[2]), n = obr(e.dane[d + 3] / sk[0], e.dane[d + 4] / sk[1], e.dane[d + 5] / sk[2]), l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) { const x = pos[v * 3 + k] = p[k] + D[o + k]; nor[v * 3 + k] = n[k] / l; pud[k] = Math.min(pud[k], x); pud[k + 3] = Math.max(pud[k + 3], x); } uv[v * 2] = e.dane[d + 6] * sk[0]; uv[v * 2 + 1] = e.dane[d + 7]; }
      // wysokość ekranu z trójkątów: ile metrów przypada na całe V
      for (let t = 0; t < e.n; t += 3) { const a = t * 3, b = a + 3, dv = uv[(t + 1) * 2 + 1] - uv[t * 2 + 1], du = uv[(t + 1) * 2] - uv[t * 2], dl = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]); if (Math.abs(dv) > .05) wys = Math.max(wys, Math.sqrt(Math.max(0, dl * dl - du * du)) / Math.abs(dv)); }
      wyn.push({ id: m.id, nazwa: e.nazwa, egzemplarz: nr, u: e.u.map((x) => x * sk[0]), wysokosc: wys || 60, siatka: { pos, nor, uv, idx: Uint32Array.from({ length: e.n }, (_, k) => k), n: e.n, trojkaty: e.n / 3, pudlo: pud } });
    }
  }
  return wyn;
}

/** Drzewa z opisów modeli na swoich miejscach, w ramie miasta: { n, dane: Float32 × 10, grupy: [[od, ile] na egzemplarz] } — x, y, z, wysokość, promień, obrót [rad], gatunek, odcień × 3 (jak `drzewa.bin` toru). */
export function zbierzDrzewa(modele, E) {
  let n = 0; for (let i = 0; i < E.n; i++) n += modele[E.model[i]].drzewa?.length ?? 0; const dane = new Float32Array(n * 10), grupy = []; let o = 0;
  for (let i = 0; i < E.n; i++) {
    const T = modele[E.model[i]].drzewa; if (!T) continue; const D = E.dane, a = i * 16, qx = D[a + 4], qy = D[a + 5], qz = D[a + 6], qw = D[a + 7], obrot = 2 * Math.atan2(qz, qw), sk = D[a + 10]; grupy.push([o / 10, T.length]);
    for (const d of T) { const x = d[0] * D[a + 8], y = d[1] * D[a + 9], z = d[2] * D[a + 10], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); dane[o] = x + qw * tx + qy * tz - qz * ty + D[a]; dane[o + 1] = y + qw * ty + qz * tx - qx * tz + D[a + 1]; dane[o + 2] = z + qw * tz + qx * ty - qy * tx + D[a + 2]; dane[o + 3] = d[3] * sk; dane[o + 4] = d[4] * sk; dane[o + 5] = d[5] + obrot; for (let k = 6; k < 10; k++) dane[o + k] = d[k]; o += 10; }
  }
  return { n, dane, grupy };
}

/** Domy dzielnicy ogrodów przy dawnym mieście: miejsca liczy strona, bo zależą od granicy i planety (`przejscie.js`). */
async function dopiszOgrody(Z, uklad) {
  if (!uklad.granica) return; try { const { przygotujGrunt } = await import('./laguna.js'), P = await przygotujGrunt(uklad); for (const [id, t] of P?.miejsca ?? []) Z.miejsca.get(id)?.push(...t); } catch (e) { Z.braki.push('ogrody przy granicy: ' + (e?.message ?? e)); }
}

/** `pliki` — gotowy wynik `wczytajPlikiZestawu` (testy i narzędzia). */
export async function wczytajZestaw({ uklad, slonce, W, pliki = null }) {
  const Z = pliki ?? await wczytajPlikiZestawu(), { modele, miejsca } = Z; await dopiszOgrody(Z, uklad); const zrodla = await wczytajZrodla(uklad); Z.braki.push(...zrodla.braki);
  // atrakcje parku, gondole i statki z rozkładu: wiersze za nieruchomymi, własna lista co klatkę (`ruchome.js`)
  const spis = spiszRuchome(modele, zrodla), E = ustawEgzemplarze(modele, miejsca, uklad, { pomin: spis.pomin, zapas: spis.n });
  const cale = { lista: new Uint32Array(Math.max(1, (E.n + spis.n) * 4)), szkloLista: new Uint32Array(Math.max(1, (E.n + spis.n) * 2)) }, { L, klatka: listy, odNowa } = utworzListy(modele, E, cale);
  const R = spis.n ? utworzRuchome({ modele, spis, uklad, dane: E.dane, od: E.n, wspolne: { ...cale, od: E.n * 4, odSzkla: E.n * 2, coKlatke: true } }) : null; if (Z.braki.length) console.warn('miasto B, zestaw: ' + Z.braki.join('; '));
  const oddech = () => new Promise((ok) => setTimeout(ok));
  // ── Bufory ──
  const aLista = new THREE.StorageBufferAttribute(L.lista, 1), aSzklo = new THREE.StorageBufferAttribute(L.szkloLista, 1), aMiejsca = new THREE.StorageBufferAttribute(E.n ? E.dane : new Float32Array(16), 4), aWzory = new THREE.StorageBufferAttribute(tabelaWzorow(modele), 4), aRek = new THREE.IndirectStorageBufferAttribute(L.rekordy, 1), aRekS = new THREE.IndirectStorageBufferAttribute(L.szkloRek, 1);
  const rR = R && new THREE.IndirectStorageBufferAttribute(R.L.rekordy, 1), rRS = R && new THREE.IndirectStorageBufferAttribute(R.L.szkloRek, 1);
  const B = buforyZestawu({ lista: aLista, szkloLista: aSzklo, miejsca: aMiejsca, wzory: aWzory }), U = { czas: u1(0, 'mbZestawCzas'), progi: u1(1, 'mbZestawProgi'), ekran: u1(1, 'mbZestawEkran'), wzorySzkla: modele.length * 12 };
  // ── Cień: dachy z poziomu 1 albo 2, łodzie bez cienia ──
  const M = mapaCieniaB(); let wzorCienia = modele.map((m) => (m.ruch || m.opisCienia === false ? null : { wierzcholki: Z.wierzcholki, indeksy: Z.indeksy, g: m.poziomy[m.r < 120 ? 2 : 1] })); const siatkaCienia = (i) => wzorCienia?.[E.model[i]] ?? null, kuSloncu = () => W.slonce.value;
  if (E.n) await M.zbuduj(siatkaCienia, E, kuSloncu(), oddech);
  // ── Siatki ──
  const mat = { bryly: materialZestawu({ B, U, W, slonce, nazwa: 'Palma Nova / bryły' }), prog: materialZestawu({ B, U, W, slonce, maska: true, nazwa: 'Palma Nova / bryły, próg' }), szklo: materialSzklaZestawu({ B, U, W, slonce, nazwa: 'Palma Nova / szkło' }), ekrany: materialEkranow({ U, W, nazwa: 'Palma Nova / ekrany' }) };
  const siatki = [], G = E.n ? geometria(Z.wierzcholki, Z.indeksy, aRek) : null, bryly = G && siatka('bryły', G, mat.bryly, 0), prog = G && siatka('bryły, próg', wspolna(G, aRek), mat.prog, .5), szklo = Z.wierzcholkiS.length ? siatka('szkło', geometria(Z.wierzcholkiS, Z.indeksyS, aRekS), mat.szklo, 2) : null;
  // te same bufory i materiały, więc także te same pipeline'y: ruchome dokładają najwyżej trzy rysunki
  const ruch = R && [siatka('ruchome', wspolna(G, rR), mat.bryly, 0), siatka('ruchome, próg', wspolna(G, rR), mat.prog, .5), szklo && siatka('ruchome, szkło', wspolna(szklo.geometry, rRS), mat.szklo, 2)];
  for (const m of [bryly, prog, szklo, ...(ruch ?? [])]) if (m) { siatki.push(m); m.geometry.indirectOffset.push(0); }      // rozgrzewka rysuje pierwszy rekord (zero egzemplarzy)
  const ekrany = zbierzEkrany(modele, E); let ekranyWlasne = ekrany.length > 0, tafle = null;
  if (ekrany.length) { tafle = siatka('ekrany', sklejEkrany(ekrany), mat.ekrany, .05); siatki.push(tafle); for (const e of ekrany) e.mesh = tafle; }

  // drzewa modeli: bez obrazków (brak plików) miasto stoi dalej, tylko bez nich
  const las = await utworzDrzewaModeli({ drzewa: zbierzDrzewa(modele, E), W, slonce, progi: U.ekran }).catch((e) => { Z.braki.push('drzewa: ' + e.message); return null; }); if (las) siatki.push(las.siatka);

  const stan = { trojkaty: 0, rysunki: 0, instancje: 0, modele: modele.length, egzemplarze: E.n, przebudowy: 0, rekordy: 0, braki: Z.braki, poziomy: L.poziomy };
  // zakres rysunku nie steruje kartą (robią to rekordy), ale licznik trójkątów gry bierze go z geometrii: bez niego liczyłby cały bufor zestawu
  function przepisz(m, lista) { if (!m) return; const o = m.geometry.indirectOffset, R = m.geometry.indirect.array; let n = 0; o.length = lista.length; for (let i = 0; i < lista.length; i++) { const b = lista[i] >> 2; o[i] = lista[i]; n += R[b] * R[b + 1]; } m.geometry.setDrawRange(0, Math.max(3, n)); }
  let nieruchome = 0;
  /** `oko` { x, y, z } w ramie miasta, `czas` [s], `widok` { przod, fov, aspect, wiersze, gotowe }. */
  function klatka(oko, czas, widok) {
    U.czas.value = czas % 86400; stan.rysunki = 0;
    if (!widok.gotowe || !E.n) { for (const m of siatki) m.visible = false; return; }
    const wiersze = Math.min(1600, Math.max(900, widok.wiersze || 1080)), ekran = wiersze / 1080 * .46631 / Math.tan(widok.fov * Math.PI / 360), skala = JAKOSC.progi * ekran;
    if (listy(oko, czas, widok, skala)) {
      U.progi.value = skala; przepisz(bryly, L.pelne); przepisz(prog, L.zProgiem); przepisz(szklo, L.szklo);
      if (L.ileListy) zbierzZakres(aLista, 0, L.ileListy); if (L.ileSzkla) zbierzZakres(aSzklo, 0, L.ileSzkla); aRek.needsUpdate = true; aRekS.needsUpdate = true;
      if (las) { U.ekran.value = ekran; las.przebuduj(oko, widok, ekran); stan.drzewa = las.stan.widac; stan.drzewaBrak = las.stan.brak; }
      nieruchome = L.trojkaty + L.trojkatySzkla + (las ? las.stan.widac * 2 : 0); stan.trojkaty = nieruchome; stan.instancje = L.egzemplarze; stan.przebudowy = L.przebudowy; stan.rekordy = L.pelne.length + L.zProgiem.length + L.szklo.length;
    }
    bryly.visible = L.pelne.length > 0; prog.visible = L.zProgiem.length > 0; if (szklo) szklo.visible = L.szklo.length > 0; if (tafle) tafle.visible = ekranyWlasne; if (las) las.siatka.visible = las.stan.widac > 0;
    if (R) {
      const Q = R.L; R.klatka(oko, czas, widok, skala); zbierzZakres(aMiejsca, R.od * 16, R.n * 16); if (Q.ileListy) zbierzZakres(aLista, R.od * 4, Q.ileListy); if (Q.ileSzkla) zbierzZakres(aSzklo, R.od * 2, Q.ileSzkla); rR.needsUpdate = true; rRS.needsUpdate = true;
      przepisz(ruch[0], Q.pelne); przepisz(ruch[1], Q.zProgiem); przepisz(ruch[2], Q.szklo); ruch[0].visible = Q.pelne.length > 0; ruch[1].visible = Q.zProgiem.length > 0; if (ruch[2]) ruch[2].visible = Q.szklo.length > 0; stan.ruchome = Q.egzemplarze; stan.trojkaty = nieruchome + Q.trojkaty + Q.trojkatySzkla;
    }
    for (const m of siatki) if (m.visible) stan.rysunki++;
    M.klatka(siatkaCienia, E, kuSloncu());
  }
  return { siatki, klatka, kroki: [], ekrany, stan, modele, egzemplarze: E, listy: L, odNowa, las, ruchome: R,
    /** Po rozgrzewce i wczytaniu pozostałych części: wierzchołki, mapa cienia i obrazki drzew zostają tylko na karcie. → bajty. */
    zwolnij(renderer) {
      let n = 0; for (const m of [bryly, prog, szklo]) if (m) n += zwolnijSiatke(renderer, m); if (n) { if (Z.wierzcholki) wzorCienia = zwartyWzorCienia(wzorCienia); Z.wierzcholki = Z.indeksy = Z.wierzcholkiS = Z.indeksyS = null; n += M.zwolnij(renderer); }
      obrazkiDrzew().then((D) => { zwolnijTeksture(renderer, D.barwa); zwolnijTeksture(renderer, D.ksztalt); }, () => {}); return n;
    },
    /** `false`, gdy obraz na wszystkie ekrany daje moduł propagandy. */
    pokazEkrany(wl) { ekranyWlasne = !!wl && ekrany.length > 0; },
    dispose() { for (const m of siatki) m.geometry.dispose(); for (const m of Object.values(mat)) m.dispose(); las?.dispose(); M.dispose(); } };
}
/** Druga siatka na tych samych buforach z własną listą rekordów. */
function wspolna(g, rekordy) { const q = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.setIndirect(rekordy, []); q.boundingSphere = g.boundingSphere; return q; }
function sklejEkrany(ekrany) {
  const n = ekrany.reduce((s, e) => s + e.siatka.n, 0), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), d = new Float32Array(n * 2); let o = 0;
  ekrany.forEach((e, nr) => { pos.set(e.siatka.pos, o * 3); uv.set(e.siatka.uv, o * 2); for (let i = 0; i < e.siatka.n; i++) { d[(o + i) * 2] = Math.round(e.wysokosc * 4) / 4; d[(o + i) * 2 + 1] = nr * .137 % 1; } e.zakres = [o, e.siatka.n]; o += e.siatka.n; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('mbE', new THREE.BufferAttribute(d, 2)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g;
}
