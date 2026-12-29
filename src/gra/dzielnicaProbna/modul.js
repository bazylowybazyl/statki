// PRÓBNA DZIELNICA W GRZE (przełącznik w F2, tymczasowy): prawdziwe domy i ulice city buildera na jednym kwartale miasta wojskowego. Pliki buildera są importowane tam, gdzie leżą, i dopiero
// po włączeniu próby. Czeka na decyzję użytkownika o wyglądzie reszty miasta na ringu, potem wybrana droga zostaje, a wpis i ten katalog znikają.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { zwolnijAtrybut } from '../../3d/tsl/kopiaCpu.js';
import { KWARTAL_T, SRODEK, SRODEK_T, jestProba, ustawProbe } from '../../game/dzielnicaProbna/miejsce.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { RODZAJE } from '../../game/cityPlan/grunt/przekroje.js';
import { wczytajUlice } from '../../3d/miasto/ulica.tsl.js';
import { ustawCzasTn } from '../../../dema/budowa-miasta/materialTn.js';
import { przygotujFakture } from '../../../dema/budowa-miasta/fakturaTn.js';
import { spisBudowliTn, wczytajBudowleTn } from '../../../dema/budowa-miasta/budowleTn.js';
import { wczytajMebleUlicy } from '../../../dema/budowa-miasta/mebleUlicy3D.js';
import { utworzSwiatloMiasta } from '../../../dema/budowa-miasta/swiatloMiasta.js';
import { scalModele, utworzRysunek } from './modele.js';
import { saSzyby } from './pakowanie.js';
import { DOMY, utworzDomy, wczytajGrupy } from './domy.js';
import { utworzDrzewa, wczytajDrzewa } from './drzewa.js';
import { utworzMeble } from './meble.js';
import { materialyDzielnicy } from './material.js';
import { utworzObraz } from './obraz.js';
import { blokiSwiatla, osadzenie } from './osadzenie.js';
import { SIATKA } from '../../game/cityBuilder/swiatloMiasta.js';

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

/** Wszystko, co nie potrzebuje miasta: układ w workerze i pliki. `tarasy` — razem z kwartałem na tarasach, w drugim wątku. Rusza na początku startu ringu, więc liczy się obok reszty ładowania. */
export async function przygotuj(ctx, { tarasy = false } = {}) {
  const prog = Number(new URLSearchParams(globalThis.location?.search ?? '').get('progDalekiej')); if (prog > 0) DOMY.progDalekiej = prog;      // tylko narzędzie zrzutów: próg stoi w puli od jej budowy
  const t0 = performance.now(), czasy = {}, czas = (n) => { czasy[n] = Math.round(performance.now() - t0); }, uwaga = (t) => ctx.zglos?.(t), renderer = Core3D.renderer, pliki = Promise.all([wczytajDrzewa(), wczytajUlice(renderer), przygotujFakture(renderer)]); pliki.catch(() => {});
  const [zestaw, propy, drzewa] = await Promise.all([wczytajMebleUlicy(), ...['propy', 'drzewa'].map((n) => json(`/dema/propy-miasta/modele/${n}-neon.json`))]), rabata = [...zestaw.modele.values()].find((m) => m.opis.promien)?.opis.promien ?? 0;
  const [D, T] = await Promise.all([policzUklad({ co: 'domy', propy, drzewa, rabata }), tarasy ? policzUklad({ co: 'tarasy', propy, drzewa, rabata }) : null]); czas('uklad'); for (const u of [...D.uwagi, ...(T?.uwagi ?? [])]) uwaga('próbna dzielnica: ' + u);
  const nazwy = [...new Set([...D.domy, ...(T?.domy ?? [])].map((d) => d.model))], [modele, grupy, [zDrzew, ulica]] = await Promise.all([wczytajModele(nazwy, uwaga), wczytajGrupy(nazwy, uwaga), pliki]); czas('pliki'); return { D, T, modele, grupy, zDrzew, ulica, zestaw, czasy, uwaga };
}

/** Pole światła liczy się raz, pod kurtyną, i zostaje w teksturach. Bufory robocze (ok. 40 MB) wracają do karty. */
async function policzSwiatlo(swiatlo, renderer, partie, propy) {
  swiatlo.ustaw(0, 0, new THREE.Vector3(0, 0, 1), 1, { r: 0, g: 0, b: 0 }, 0); swiatlo.propy(propy); const nikt = new Set(); for (const p of partie) swiatlo.partia(p, nikt, ziarnoId);
  const koniec = performance.now() + 60000; let kroki = 0; do { swiatlo.krok.update({ renderer }); if (++kroki % 4 === 0) await renderer.backend.device.queue.onSubmittedWorkDone(); if (kroki % 2 === 0) await oddech(); } while (!swiatlo.gotowe && performance.now() < koniec);
  const S = { ...swiatlo.stats(), kroki }; for (const b of Object.values(swiatlo.bufory)) renderer._attributes?.delete(b.value); return S;
}
const mb = (t) => { const o = t.image, b = t.isCompressedTexture ? t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0) : o.width * o.height * (o.depth || 1) * (t.type === THREE.HalfFloatType ? 8 : 4) * (t.generateMipmaps ? 4 / 3 : 1); return b / 1e6; };

/** Ściany stopni: po jednym nieruchomym modelu na stopień, tym samym materiałem co meble. Krzywizna obręczy siedzi w wierzchołkach. */
function scianyStopni(lista, O2, M) {
  const S = scalModele(lista.map(({ nazwa, geo, z }) => { const p = O2.tablica(geo.attributes.position.array, z); for (let i = 2; i < p.length; i += 3) p[i] -= z + O2.dz; return { nazwa, geo }; })), R = utworzRysunek(S, lista.length, M.mur, null, 'Próbna dzielnica: ściany stopni'); R.zacznij(); for (const { nazwa } of lista) R.licznik[R.nr.get(nazwa)]++; R.rozloz();
  lista.forEach(({ nazwa, z }) => R.dane.set([0, 0, 1, 0, .5, 0, 1, z + O2.dz, 0, 0, 0, 3], R.miejsce(R.nr.get(nazwa)))); R.koniec(true); return { siatki: R.siatki, bajty: S.bajty, wspolne: [...Object.values(S.atrybuty), S.indeks] };
}

/** `lad` — generator lądu, `miasto` — wynik `wepnijMiasto` (jego układ i uniformy), `G` — wynik `przygotuj`. */
export async function wepnijDzielnice(ctx, lad, miasto, { D, T, modele, grupy, zDrzew, ulica, zestaw, czasy, uwaga }) {
  const t0 = performance.now(), czas = (n) => { czasy[n] = Math.round(performance.now() - t0); }, M0 = miasto.obraz.M, renderer = Core3D.renderer, maModel = (d) => modele.has(d.model), baza = T ? M0.kwartaly[KWARTAL_T].baza : 0, O2 = T ? osadzenie({ r: lad.r, dz: baza - M0.poziomDzielnicy, poziomy: T.poziomy }) : null;
  const bloki = blokiSwiatla([...D.grunt, ...(T?.grunt ?? [])], (x, y, p) => (p === null ? [x, y] : O2.naMape(x, y, p)), SIATKA);
  // Kwartał na tarasach wchodzi w osie dzielnicy: dalej wszystko jest jednym zbiorem domów, mebli, drzew i kawałków gruntu.
  const domyT = T ? T.domy.filter(maModel) : [], domy = [...D.domy.filter(maModel), ...domyT.map((d) => O2.punkt(d))], propy = [...D.propy, ...(T ? T.propy.map(O2.punkt) : [])], drzewaL = [...D.drzewa, ...(T ? T.drzewa.map(O2.punkt) : [])], grunt = [...D.grunt, ...(T ? T.grunt.map((g) => { O2.tablica(g.p); const s = O2.punkt({ x: g.srodek[0], y: g.srodek[1], z: g.srodek[2] }); return { ...g, srodek: [s.x, s.y, s.z] }; }) : [])];
  // Wymiary modeli: kula do odległości i bryła do zderzeń.
  const wymiary = new Map(), pudlo = new THREE.Box3(); for (const [n, w] of modele) { pudlo.setFromBufferAttribute(w.lod1.geo.attributes.position); wymiary.set(n, { h: pudlo.max.z, z: pudlo.max.z / 2, promien: Math.sqrt(Math.max(-pudlo.min.x, pudlo.max.x) ** 2 + Math.max(-pudlo.min.y, pudlo.max.y) ** 2 + (pudlo.max.z / 2) ** 2) }); }
  const bryly = new Float64Array(8 * domy.length), wpis = (d, i, S0, z) => bryly.set([S0[0] + d.x, S0[1] + d.y, d.dl / 2 - 1, d.gl / 2 - 1, Math.cos(d.obrot), Math.sin(d.obrot), wymiary.get(d.model).h, z], 8 * i), nD = domy.length - domyT.length; for (let i = 0; i < nD; i++) wpis(domy[i], i, SRODEK, M0.poziomDzielnicy); domyT.forEach((d, i) => wpis(d, nD + i, SRODEK_T, baza + d.z)); const proba = { ...jestProba(), domy: bryly }; ustawProbe(proba); await ctx.F?.zdalna?.rozkaz?.('probaDzielnicy', proba);

  // Dzielnica → scena: początek w `SRODEK` na poziomie ulic, z ku Ziemi. Ten sam wzór co `naObreczy` miasta obok.
  const s = miasto.obraz.siatki[0].position, a = Math.atan2(miasto.obraz.U.baza.value.y, miasto.obraz.U.baza.value.x), rho = lad.r + LICO, t = SRODEK[0] / lad.r, h = M0.poziomDzielnicy, bok = Math.sin(t) * (rho - h), gora = h * Math.cos(t) + 2 * rho * Math.sin(t / 2) ** 2, c = Math.cos(a), k = Math.sin(a), al = a - t;
  const os = new THREE.Matrix4().makeBasis(new THREE.Vector3(Math.sin(al), -Math.cos(al), 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-Math.cos(al), -Math.sin(al), 0)), macierz = os.clone().setPosition(s.x + k * bok - c * gora, s.y - c * bok - k * gora, s.z + SRODEK[1]);

  // Pole światła: miasto płaskie, więc wysokość gruntu to jedno zero, a odbitego Słońca nie ma i jego tekstura zostaje pusta.
  const zero = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); zero.needsUpdate = true; const swiatlo = utworzSwiatloMiasta({ pole: { x0: 0, oczko: 1, N: 1 }, wysokosci: zero, doMiasta: uniform(new THREE.Matrix4()), slotow: Math.ceil(bloki.size / 64) * 64, przejscie: .001 }); Object.assign(swiatlo.tekstury.slonce.image, { width: 1, height: 1, depth: 1 }); { const St = swiatlo.stan, zaloz = St.blok; St.blok = function (i, j) { return bloki.has(j * SIATKA.BLOKOW + i) ? zaloz.call(this, i, j) : null; }; }
  const partie = new Map([...modele].map(([nazwa, w]) => [nazwa, { nazwa, geo: w.lod1.geo, bliska: { geo: w.lod0.geo }, lista: new Map() }])); for (const d of [...D.domy.filter(maModel), ...domyT.map((q) => O2.wSwietle(q))]) partie.get(d.model).lista.set(d.id, { x: d.x, y: d.y, obrot: d.obrot, luk: d.kappa ? { kappa: d.kappa, yF: d.yF } : null, stan: 0 });
  const S = await policzSwiatlo(swiatlo, renderer, partie.values(), [...D.propy, ...(T ? T.propy.map(O2.wSwietle) : [])]); czas('swiatlo');

  const M = materialyDzielnicy({ os, poziom: h, Umiasta: miasto.obraz.U, swiatlo, rodzaje: RODZAJE, ulica, tarasy: O2 }), zSzybami = [...modele].flatMap(([nazwa, w]) => [[`${nazwa}|0`, saSzyby(w.lod0.geo)], [`${nazwa}|1`, saSzyby(w.lod1.geo)]]).filter(([, q]) => q).map(([nazwa, q]) => ({ nazwa, geo: { attributes: { position: { array: q.pos, count: q.pos.length / 3 }, normal: { array: q.nor }, _rola: { data: { array: q.fl } }, color: { array: q.kol }, uv1: { array: q.u1 } }, index: { array: q.idx, count: q.idx.length }, userData: {} } }));
  const puleSzyb = zSzybami.length ? scalModele(zSzybami) : null, szyby = puleSzyb && utworzRysunek(puleSzyb, 900, M.szyby, null, 'Próbna dzielnica: szyby'), DM = utworzDomy({ domy, wymiary, modele, grupy, szyby, materialy: M.domy, ziarno: ziarnoId, uwaga }), meble = utworzMeble({ propy, zestaw, M }), drzewa = utworzDrzewa({ zestaw: zDrzew, lista: drzewaL }), sciany = T ? scianyStopni(T.sciany, O2, M) : null; M.drzewa(drzewa);
  const O = utworzObraz({ domy: DM, meble, drzewa, szyby, sciany, grunt, M, macierz }); czas('obraz');

  for (const m of O.siatki) { Core3D.scene.add(m); m.updateMatrixWorld(true); } let widac = false;
  Core3D.addFxStep({ name: 'Próbna dzielnica: wybór grup domów', warm: ({ renderer: r }) => { r.compute(DM.kernele); }, update: ({ renderer: r }) => { if (widac) { r.compute(DM.kernele); DM.stan.czekaNaOddanie = DM.g.oddajKopie(r); } } });
  const zInstancjami = O.siatki.filter((m) => m.geometry.isInstancedBufferGeometry); Core3D.warmup.add({ name: 'Próbna dzielnica: domy, meble, drzewa', objects: () => zInstancjami, phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  Core3D.warmup.add({ name: 'Próbna dzielnica: ulice', objects: () => O.ulice.slice(0, 1), phase: 'loading', ortho: false });
  const waga = { domy: DM.stan.mb, listy: 9, szyby: (puleSzyb?.bajty ?? 0) / 1e6, meble: meble.bajty / 1e6, sciany: (sciany?.bajty ?? 0) / 1e6, grunt: grunt.reduce((q, g) => q + g.p.byteLength + g.n.byteLength + g.pow.byteLength + g.noc.byteLength + g.idx.byteLength, 0) / 1e6, swiatlo: Object.values(swiatlo.tekstury).reduce((q, x) => q + mb(x), 0), ulica: ulica ? mb(ulica.barwa) + mb(ulica.normalna) : 0, faktura: 8.4, drzewa: Object.values(zDrzew.tekstury).reduce((q, x) => q + mb(x), 0) }; waga.razem = Object.values(waga).reduce((q, v) => q + v, 0); for (const n of Object.keys(waga)) waga[n] = +waga[n].toFixed(1);
  const dane = { domow: domy.length, modeli: modele.size, naTarasach: domyT.length, propow: propy.length, drzew: drzewaL.length, czasy, mb: waga, swiatlo: { blokow: S.blokow, zrodel: S.zrodel, brakMiejsca: S.brakMiejsca, kroki: S.kroki } }; modele.clear(); grupy.clear(); partie.clear();
  const stale = [...(puleSzyb ? [...Object.values(puleSzyb.atrybuty), puleSzyb.indeks] : []), ...meble.wspolne, ...(sciany?.wspolne ?? []), ...O.ulice.flatMap((m) => [...Object.values(m.geometry.attributes), m.geometry.index])]; let kopie = true, nr = 0;
  return { obraz: O, stan: () => ({ widac, domy: { ...DM.stan }, meble: { ...meble.stan }, drzewa: drzewa.stan(), ...dane }), pokaz: (wl) => O.pokaz(wl),
    /** Tylko narzędzie: próby wyglądu i kosztu w jednej sesji. `o` — { okna, ziemia, pole, sale, mury (mnożniki), biura — część zapalonych sal, pelny [m], swieci: { mieszkaniowa, biurowa }, bez: część do schowania }. */
    proba(o) { for (const k of Object.keys(M.moc)) if (o[k] !== undefined) M.moc[k].value = o[k]; if (o.pelny !== undefined) DOMY.pelny = o.pelny; if (o.swieci) DM.swieci({ ...DOMY.swieci, ...o.swieci }); if ('bez' in o) O.bezCzesci(o.bez); DM.odNowa(); return { okna: M.moc.okna.value, ziemia: M.moc.ziemia.value, pole: M.moc.pole.value, pelny: DOMY.pelny }; },
    klatka(cam, czasGry) {
      widac = O.ustaw(cam); ustawCzasTn(czasGry % 7200); drzewa.czas(czasGry % 3600);
      // Wielkie nieruchome tablice wracają do pustych, gdy są już na karcie.
      if (kopie && ++nr % 240 === 0) { let zostalo = 0; for (const q of stale) { const b = q.isInterleavedBufferAttribute ? q.data : q; if (b.array.length && !zwolnijAtrybut(renderer, q)) zostalo++; } kopie = zostalo > 0; }
    } };
}
