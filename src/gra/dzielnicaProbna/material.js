// MATERIAŁY CITY BUILDERA NA RINGU. Barwy, okna, faktury i lampy liczą węzły buildera bez zmian (`materialTn.js`, `gruntMiasta3D.js`), a ten moduł podmienia im osie i światło.
// Builder zakłada, że „góra” to z sceny. Na ringu górą jest promień ku Ziemi, więc `overrideNodes` three daje jego węzłom położenie, normalną i kamerę w osiach dzielnicy.
// Światło: dzienna strona Ziemi w górze (`swiatloPlanety`), lampy, okna i odbicia z pola światła buildera (`swiatloMiasta.js`), powietrze jak w mieście wojskowym obok. Słońca nie ma.
import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, cameraViewMatrix, cameraWorldMatrix, clamp, diffuseColor, dot, exp, float, floor, max, min, mix, mul, normalView, normalWorld, normalize, overrideNodes, positionGeometry, positionWorld, reflect, renderGroup, step, uniform, varying, varyingProperty, attribute, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../../3d/slonce/cienCial.js';
import { swiatloPlanety } from '../../3d/slonce/swiatloPlanety.js';
import { planetaWOdbiciu } from '../../3d/tor21/materialToru.js';
import { swiatloRingu } from '../../3d/ringStocznia/swiatloRingu.js';
import { JASNE, wPowietrzu } from '../../3d/ringSzeroki/miasto/swiatlo.js';
import { utworzMaterialGruntu } from '../../3d/miasto/gruntMiasta3D.js';
import { materialTn } from '../../../dema/budowa-miasta/materialTn.js';
import { hasz31 } from '../../../dema/budynki-miasta/material.js';
import { POKOJE } from './wnetrza.js';
import { ustawNoweOkna, ustawSlonceSzkla } from '../../../dema/budowa-miasta/szkloMiasta.js';

const f3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; }, f1 = (w) => { const v = float(0).toVar(); v.assign(w); return v; };
/** Najjaśniejsze światło własne [HDR]: lampy i okna mają lekko świecić, a nie zalewać kadru. */
const SUFIT = 3.2;
/** Okna domów z daleka (`DALEKA_TN`): z pokładu okrętu widać je z kilku kilometrów, więc świecą całe piętra albo pionowe pasy, a nie szachownica pojedynczych okien. */
export const OKNA_Z_DALEKA = Object.freeze({ kratka: 3, szeroko: 9, pionowe: .3, udzial: .8, kontrast: .45 });

/** `os` — macierz obrotu dzielnica → scena, `poziom` — wysokość dzielnicy nad zerem lądu, `Umiasta` — uniformy miasta wojskowego, `swiatlo` — pole światła buildera, `tarasy` — `osadzenie` kwartału na tarasach albo null. */
export function materialyDzielnicy({ os, poziom, Umiasta, swiatlo, rodzaje, ulica, tarasy = null }) {
  const zMiasta = uniform(os.clone()).setGroup(renderGroup), doMiasta = uniform(os.clone().transpose()).setGroup(renderGroup), poz = varyingProperty('vec3', 'vDzielnica'), pion = vec3(os.elements[8], os.elements[9], os.elements[10]);
  const podmiana = [[positionWorld, () => poz], [normalWorld, () => normalize(cameraWorldMatrix.mul(vec4(normalView, 0)).xyz)], [cameraWorldMatrix, () => mul(doMiasta, cameraWorldMatrix)]], wOsiach = (w) => overrideNodes(podmiana, w);
  // Pole światła jest płaską mapą, a tarasy leżą na niej obok siebie (`osadzenie.js`): `przes` przenosi punkt na arkusz jego poziomu.
  const przes = tarasy ? varyingProperty('vec3', 'vArkusz') : null, wSwietle = (w, gdzie) => (tarasy ? overrideNodes([[positionWorld, () => poz.add(gdzie)], ...podmiana.slice(1)], w) : wOsiach(w));
  const arkusz = (zBazy, x = poz.x) => { const { arkusze: A, progi, r, dz } = tarasy, luk = x.mul(x).mul(1 / (2 * r)), h = zBazy.sub(luk).sub(dz), d = vec3(...A[0]).toVar(); progi.forEach((p, i) => d.addAssign(vec3(...A[i + 1].map((v, k) => v - A[i][k])).mul(step(p, h)))); d.z.subAssign(luk); return d.mul(step(x, -3000)); };
  /** Pokrętła prób w jednej sesji: światło własne okien i lamp, światło Ziemi, pole światła miasta. */
  const moc = { okna: uniform(1), ziemia: uniform(1), pole: uniform(1), sale: uniform(1.7), biura: uniform(.42), mury: uniform(1) };
  const wScenie = (v) => zMiasta.mul(vec4(v, 0)).xyz, powietrze = (kolor, P) => wPowietrzu(kolor, { P, U: Umiasta, z: poz.z.add(poziom), pion });
  const U = {
    uNoc: uniform(1), uOkna: uniform(1), uZasilanie: uniform(1), nieboMiasta: { uHoryzont: uniform(new THREE.Color(.020, .028, .038)), uZenit: uniform(new THREE.Color(.012, .018, .028)) },
    // W szybach widać dzienną stronę Ziemi zamiast nieba. Kierunki przychodzą w osiach dzielnicy.
    szkloMiasta: { pozycja: poz, nieboKu: (R) => planetaWOdbiciu(wScenie(pozycjaWzglOka()), wScenie(R), float(.10)).add(vec3(.010, .015, .022)), powietrze: (k) => Fn(() => { const c = vec4(0).toVar(); c.assign(k); return vec4(powietrze(c.rgb, f3(wScenie(pozycjaWzglOka()))), c.a); })() }
  };
  ustawNoweOkna(true); ustawSlonceSzkla({ position: new THREE.Vector3(0, 0, 1), target: { position: new THREE.Vector3() }, color: new THREE.Color(0, 0, 0), intensity: 0 });

  /** Wierzchołek: miejsce z węzła buildera, zapamiętane dla piksela. Dzielnica jest płaska: ugięcie obręczy na 3 km to 17 cm i mieści się w odstępie od posadzki. */
  const polozenie = (zrodlo, zBazy = null) => Fn(() => { const p = vec3(0).toVar(); p.assign(zrodlo); poz.assign(p); if (przes && zBazy) przes.assign(arkusz(zBazy)); return p; })();
  /**
   * Materiał oświetlony po naszemu z węzłów `m` buildera. `S` — odbiorca pola światła, `polysk` — czy liczyć odbicie Ziemi w gładkich ścianach, `lisc` — korona drzewa: światło wchodzi w nią
   * z góry, alfa zostaje do wycięcia kartek, a własnego światła nie ma. `zrodlo` — dom z puli grup: jego wnętrza (`wnetrza.js`) nie widzą nieba i świecą salami po 9 m, część ciemnych, część zapalonych.
   * `mur` — ściana stopnia: lampy u jej stóp i na całej wysokości podświetlają kamień tak jak mury sąsiednich kwartałów (`elewacje.js`), więc z daleka kwartał ma tę samą jasną sylwetkę.
   */
  function naRing(m, S, nazwa, { polysk = false, lisc = false, zrodlo = null, zBazy, mur = false } = {}) {
    // Karta przenosi między wierzchołkiem a pikselem najwyżej 16 zmiennych, a dom ma ich komplet: numer lokalu i arkusz światła jadą więc w jednej, stałej dla całego trójkąta.
    const dom = zrodlo ? varying(Fn(() => vec4(tarasy ? arkusz(zBazy, zrodlo.wierzcholek('iBmA').x) : vec3(0), zrodlo.wierzcholek('_rola').y))(), 'vProbaDom').setInterpolation('flat') : null, lokal = dom?.w ?? null;
    const w = new THREE.NodeMaterial(); Object.assign(w, { name: 'Próbna dzielnica: ' + nazwa, lights: false, fog: false, toneMapped: false, side: m.side });
    w.positionNode = polozenie(lisc ? wOsiach(m.positionNode) : m.positionNode ?? positionGeometry, zrodlo ? null : zBazy); if (m.normalNode) w.normalNode = lisc ? overrideNodes([[cameraViewMatrix, () => mul(cameraViewMatrix, zMiasta)]], m.normalNode) : wOsiach(m.normalNode);
    if (lisc) { for (const k of ['alphaTest', 'alphaToCoverage', 'depthWrite', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'colorWrite']) w[k] = m[k]; w.maskNode = wOsiach(m.maskNode); }
    const barwa = wOsiach(vec4(m.colorNode)), emisja = lisc ? vec3(0) : wOsiach(vec3(m.emissiveNode)), niebo = wSwietle(S.niebo, dom ? dom.xyz : przes), szorstko = m.roughnessNode ? wOsiach(float(m.roughnessNode)) : float(.8), metal = m.metalnessNode ? wOsiach(float(m.metalnessNode)) : float(0);
    w.colorNode = Fn(() => {
      const nw = f3(normalView), b = vec4(0).toVar(); b.assign(barwa); const k = f3(b.rgb), P = f3(pozycjaWzglOka()), N = f3(normalize(cameraWorldMatrix.mul(vec4(nw, 0)).xyz)); if (lisc) N.assign(normalize(N.add(pion.mul(.8)))); diffuseColor.assign(vec4(k, 1)); const v = f1(niebo), mt = f1(metal), sz = f1(clamp(szorstko, .05, 1)), wlasne = f3(emisja), pole = f1(1);
      if (lokal) { const sala = f1(step(POKOJE - .5, lokal)), pali = step(hasz31(vec3(floor(poz.xy.div(9)), lokal.sub(POKOJE).mul(1.7).add(.3))), moc.biura); v.mulAssign(mix(float(1), float(.05), sala)); pole.assign(mix(float(1), float(.2), sala)); wlasne.mulAssign(mix(float(1), pali.mul(moc.sale).add(.02), sala)); }
      const E = f3(swiatloPlanety(P, N).mul(moc.ziemia).mul(v).mul(dot(N, pion).mul(.175).add(.825)).add(swiatloRingu().walka(N, P))), c = f3(k.mul(E).mul(mt.mul(.75).oneMinus()).add(S.dodaj(k).mul(moc.pole).mul(pole)).add(min(wlasne.mul(moc.okna), vec3(SUFIT))));
      if (mur) { const h = max(poz.z.add(przes?.z ?? 0), 0); c.addAssign(k.mul(vec3(...JASNE)).mul(moc.mury).mul(exp(h.mul(-1 / 14)).mul(.42).add(exp(h.mul(-1 / 60)).mul(.22)).add(.30))); }
      if (polysk) { const V = f3(normalize(P).negate()), nv = f1(clamp(dot(N, V), 0, 1)), x = f1(nv.oneMinus()), F = f3(mix(vec3(.04), k, mt).add(vec3(.96).mul(x.mul(x).mul(x).mul(x).mul(x)).mul(sz.oneMinus()))); c.addAssign(planetaWOdbiciu(P, reflect(V.negate(), N), sz.mul(1.1).add(.08)).mul(F).mul(sz.oneMinus()).mul(v)); }
      return vec4(max(powietrze(c, P), vec3(0)), lisc ? b.a : 1);
    })(); return w;
  }

  const mebel = naRing(materialTn(U, { giecie: true }), swiatlo.odbiorcy.miasto, 'meble', { polysk: true, zBazy: attribute('iBmB', 'vec4').w }), domy = (zrodlo) => naRing(materialTn(U, { giecie: true, zrodlo, daleka: OKNA_Z_DALEKA }), swiatlo.odbiorcy.miasto, 'domy', { polysk: true, zrodlo, zBazy: zrodlo.wierzcholek('iBmB').w });
  const mur = tarasy ? naRing(materialTn(U, { giecie: true }), swiatlo.odbiorcy.miasto, 'ściany stopni', { polysk: true, zBazy: attribute('iBmB', 'vec4').w, mur: true }) : null;
  // Szyby z wnętrzem: przepis szkła gry zostaje, zmieniają się tylko osie. Alfy celu szkło nie rusza (`ustawMieszanieSzkla`).
  const Sz = materialTn(U, { giecie: true, druk: true, szyby: true }), szyby = Sz.clone(); szyby.name = 'Próbna dzielnica: szyby'; szyby.positionNode = polozenie(Sz.positionNode); szyby.fragmentNode = wOsiach(Sz.fragmentNode); szyby.fog = false; szyby.toneMapped = false;
  const G = utworzMaterialGruntu({ rodzaje, pozycja: poz, ulica }); G.U.uNoc.value = 1; G.U.uMocLatarn.value = 0;      // plamy latarń liczy pole światła
  const grunt = naRing(G.material, swiatlo.odbiorcy.ulica, 'ulice', { zBazy: positionGeometry.z });
  /** Podmienia materiały drzew buildera (`drzewa.js`): kartki, ich głębia i obrazki z daleka. `uKam` — oko w osiach dzielnicy, bo obrazki obracają się do niego. */
  function drzewa(D) {
    const nowe = new Map(); podmiana.push([cameraPosition, () => D.U.uKam]);
    for (const m of D.materialy) { if (m.colorWrite === false) continue; nowe.set(m, naRing(m, swiatlo.odbiorcy.miasto, m.name, { lisc: true, zBazy: attribute('iA', 'vec4').z })); }
    // Przebieg głębi musi liczyć położenie co do bitu tak samo jak kartki, więc bierze ich węzeł.
    for (const m of D.materialy) if (m.colorWrite === false) { const g = m.clone(), para = nowe.get(D.materialy[0]); g.name = 'Próbna dzielnica: ' + m.name; g.positionNode = para.positionNode; g.colorNode = wOsiach(m.colorNode); g.maskNode = para.maskNode; g.castShadowPositionNode = null; nowe.set(m, g); }
    for (const s of D.siatki) s.material = nowe.get(s.material);
  }
  return { U, moc, G: G.U, domy, mebel, mur, szyby, grunt, drzewa, swiatlo };
}
