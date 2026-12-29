// PRÓBNA DZIELNICA W GRZE (przełącznik w F2, tymczasowy): prawdziwe domy i ulice city buildera na jednym kwartale miasta wojskowego. Pliki buildera są importowane tam, gdzie leżą, i dopiero
// po włączeniu próby. Czeka na decyzję użytkownika o wyglądzie reszty miasta na ringu, potem wybrana droga zostaje, a wpis i ten katalog znikają.
import * as THREE from 'three/webgpu';
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { zwolnijAtrybut } from '../../3d/tsl/kopiaCpu.js';
import { KWARTAL, SRODEK, ustawProbe } from '../../game/dzielnicaProbna/miejsce.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { RODZAJE } from '../../game/cityPlan/grunt/przekroje.js';
import { wczytajUlice } from '../../3d/miasto/ulica.tsl.js';
import { ustawCzasTn } from '../../../dema/budowa-miasta/materialTn.js';
import { przygotujFakture } from '../../../dema/budowa-miasta/fakturaTn.js';
import { spisBudowliTn, wczytajBudowleTn } from '../../../dema/budowa-miasta/budowleTn.js';
import { utworzSwiatloMiasta } from '../../../dema/budowa-miasta/swiatloMiasta.js';
import { scalModele } from './modele.js';
import { materialyDzielnicy } from './material.js';
import { utworzObraz } from './obraz.js';

const oddech = () => new Promise((ok) => setTimeout(ok, 0)), json = async (u) => { const r = await fetch(u); if (!r.ok) throw Error(`${u}: ${r.status}`); return r.json(); };
/** Ziarno domu 0…1 z jego numeru, jak w `budynki3D.js`. */
function ziarnoId(id) { let h = 2166136261; for (let k = 0; k < id.length; k++) { h ^= id.charCodeAt(k); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; }

function policzUklad(dane) {
  return new Promise((ok, zle) => { const w = new Worker(new URL('./ukladWorker.js', import.meta.url), { type: 'module', name: 'próbna dzielnica' }); w.onmessage = ({ data }) => { w.terminate(); if (data.blad) zle(Error(data.blad)); else ok(data); }; w.onerror = (e) => { w.terminate(); zle(Error('układ dzielnicy: ' + (e.message || 'wątek nie wstał'))); }; w.postMessage(dane); });
}
/** Modele po kilka naraz: sam rozbiór pliku zajmuje wątek strony kilkadziesiąt milisekund. */
async function wczytajModele(nazwy, uwaga) {
  const spis = await spisBudowliTn(), wyn = new Map(), kolej = nazwy.filter((n) => !spis || spis.has(n)); if (kolej.length < nazwy.length) uwaga('próbna dzielnica: brak modeli ' + nazwy.filter((n) => !kolej.includes(n)).join(', '));
  await Promise.all(Array.from({ length: 4 }, async () => { while (kolej.length) { const n = kolej.pop(); try { wyn.set(n, await wczytajBudowleTn(n)); } catch (e) { uwaga(`próbna dzielnica: ${n}: ${e?.message ?? e}`); } await oddech(); } })); return wyn;
}

/** `lad` — generator lądu, `srodek` — oś obręczy w scenie, `miasto` — wynik `wepnijMiasto` (jego układ i uniformy). */
export async function wepnijDzielnice(ctx, lad, srodek, miasto) {
  const t0 = performance.now(), czasy = {}, czas = (n) => { czasy[n] = Math.round(performance.now() - t0); }, uwaga = (t) => ctx.zglos?.(t), M0 = miasto.obraz.M, kwartal = M0.kwartaly[KWARTAL], renderer = Core3D.renderer;
  const [propy, drzewa] = await Promise.all(['propy', 'drzewa'].map((n) => json(`/dema/propy-miasta/modele/${n}-neon.json`))), D = await policzUklad({ kwartal: { p: kwartal.p }, propy, drzewa, rabata: 0 }); czas('uklad'); for (const u of D.uwagi) uwaga('próbna dzielnica: ' + u);
  const [modele, ulica] = await Promise.all([wczytajModele([...new Set(D.domy.map((d) => d.model))], uwaga), wczytajUlice(renderer), przygotujFakture(renderer)]); czas('modele'); const domy = D.domy.filter((d) => modele.has(d.model));

  // Wymiary modeli: kula do kadru i bryła do zderzeń.
  const wymiary = new Map(), pudlo = new THREE.Box3(); for (const [n, w] of modele) { pudlo.setFromBufferAttribute(w.lod1.geo.attributes.position); wymiary.set(n, { h: pudlo.max.z, z: pudlo.max.z / 2, promien: Math.sqrt(Math.max(-pudlo.min.x, pudlo.max.x) ** 2 + Math.max(-pudlo.min.y, pudlo.max.y) ** 2 + (pudlo.max.z / 2) ** 2) }); }
  const bryly = new Float64Array(7 * domy.length); domy.forEach((d, i) => bryly.set([SRODEK[0] + d.x, SRODEK[1] + d.y, d.dl / 2 - 1, d.gl / 2 - 1, Math.cos(d.obrot), Math.sin(d.obrot), wymiary.get(d.model).h], 7 * i)); ustawProbe({ domy: bryly }); await ctx.F?.zdalna?.rozkaz?.('probaDzielnicy', { domy: bryly }); czas('zderzenia');

  // Dzielnica → scena: początek w `SRODEK` na poziomie ulic, z ku Ziemi. Ten sam wzór co `naObreczy` miasta obok.
  const s = miasto.obraz.siatki[0].position, a = Math.atan2(miasto.obraz.U.baza.value.y, miasto.obraz.U.baza.value.x), rho = lad.r + LICO, t = SRODEK[0] / lad.r, h = M0.poziomDzielnicy, bok = Math.sin(t) * (rho - h), gora = h * Math.cos(t) + 2 * rho * Math.sin(t / 2) ** 2, c = Math.cos(a), k = Math.sin(a), al = a - t;
  const os = new THREE.Matrix4().makeBasis(new THREE.Vector3(Math.sin(al), -Math.cos(al), 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-Math.cos(al), -Math.sin(al), 0)), macierz = os.clone().setPosition(s.x + k * bok - c * gora, s.y - c * bok - k * gora, s.z + SRODEK[1]);

  // Pole światła: płaskie miasto, wysokość gruntu zero.
  const zero = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); zero.needsUpdate = true; const jedynka = new THREE.Matrix4(), uJedynka = { value: jedynka };
  void uJedynka; const { uniform } = await import('three/tsl'), swiatlo = utworzSwiatloMiasta({ pole: { x0: 0, oczko: 1, N: 1 }, wysokosci: zero, doMiasta: uniform(jedynka), slotow: 2112 }), pion = new THREE.Vector3(0, 0, 1); swiatlo.ustaw(0, 0, pion, 1, { r: 0, g: 0, b: 0 }, 0);
  const M = materialyDzielnicy({ os, r: rho - h, poziom: h, Umiasta: miasto.obraz.U, swiatlo, rodzaje: RODZAJE, ulica }), blisko = scalModele([...modele].map(([nazwa, w]) => ({ nazwa, geo: w.lod0.geo }))), daleko = scalModele([...modele].map(([nazwa, w]) => ({ nazwa, geo: w.lod1.geo }))), O = utworzObraz({ domy, wymiary, blisko, daleko, grunt: D.grunt, M, macierz, ziarno: ziarnoId }); czas('obraz');
  const partie = new Map([...modele].map(([nazwa, w]) => [nazwa, { nazwa, geo: w.lod1.geo, bliska: { geo: w.lod0.geo }, lista: new Map() }])); for (const d of domy) partie.get(d.model).lista.set(d.id, { x: d.x, y: d.y, obrot: d.obrot, luk: d.kappa ? { kappa: d.kappa, yF: d.yF } : null, stan: 0 });
  swiatlo.propy(D.propy); const nikt = new Set(); for (const p of partie.values()) swiatlo.partia(p, nikt, ziarnoId);
  const koniec = performance.now() + 90000; let kroki = 0; do { swiatlo.krok.update({ renderer }); kroki++; if (kroki % 4 === 0) await renderer.backend.device.queue.onSubmittedWorkDone(); await oddech(); } while (!swiatlo.gotowe && performance.now() < koniec); czas('swiatlo');

  for (const m of O.siatki) { Core3D.scene.add(m); m.updateMatrixWorld(true); }
  Core3D.warmup.add({ name: 'Próbna dzielnica: domy', objects: () => O.siatki.filter((m) => m.geometry.isInstancedBufferGeometry), phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  Core3D.warmup.add({ name: 'Próbna dzielnica: ulice', objects: () => O.siatki.filter((m) => !m.geometry.isInstancedBufferGeometry).slice(0, 1), phase: 'loading', ortho: false });
  const bajtyGruntu = D.grunt.reduce((q, g) => q + g.p.byteLength + g.n.byteLength + g.pow.byteLength + g.noc.byteLength + g.idx.byteLength, 0), S = swiatlo.stats(); modele.clear(); partie.clear();
  const dane = { domy: domy.length, modeli: blisko.modele.size, propy: D.propy.length, czasy, kroki, mb: { blisko: blisko.bajty / 1e6, daleko: daleko.bajty / 1e6, grunt: bajtyGruntu / 1e6 }, swiatlo: S }; let kopie = true, nr = 0;
  return { obraz: O, M, swiatlo, dane, stan: () => ({ ...O.stan, ...dane }), pokaz: (wl) => O.pokaz(wl),
    klatka(cam, czasGry) {
      O.ustaw(cam); ustawCzasTn(czasGry % 7200);
      // Wielkie nieruchome tablice wracają do pustych, gdy są już na karcie.
      if (kopie && ++nr % 240 === 0) { let zostalo = 0; for (const q of [...O.wspolne, ...O.siatki.filter((m) => !m.geometry.isInstancedBufferGeometry).flatMap((m) => [...Object.values(m.geometry.attributes), m.geometry.index])]) { const b = q.isInterleavedBufferAttribute ? q.data : q; if (b.array.length && !zwolnijAtrybut(renderer, q)) zostalo++; } kopie = zostalo > 0; }
    } };
}
