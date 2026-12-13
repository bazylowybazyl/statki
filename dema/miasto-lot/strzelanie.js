// Lot Bellatorem nad miastem — STRZELANIE WIEŻ (etap 2; „różne bronie, różne trafienia”, 2026-12-06).
//
// Wieże Bellatora w trzech grupach BRONI W RĘKU (`bronWReku.js`, LPM — spust grupy w ręku, jak w grze):
//  1 — TEMPEST (10 × Tempest Ion Mk II, `railgun_mk2`: 6 na pokładzie, 4 pod kadłubem): szyna jonowa, szybka igła jonowa; trafienie — mała dziura
//      z tunelem przebicia (na wylot przez cienkie bryły: snop odprysków z drugiej strony), błysk jonowy, łuki, odpryski.
//  2 — YAMATO L (w osi, `special_yamato_l`): ciężki pocisk plazmowy co 5 s; trafienie — duży wybuch (fala, plazma, ogień,
//      słup dymu, pożar), WYRWA w budynku (krater ograniczony do ułamka szerokości wieży — przewrót dalej z puli obrażeń,
//      w całości), KRATER W GRUNCIE przy trafieniu w ziemię i u podstawy budynku (`krateryGruntu.js`).
//  6 — HELIOS PD (6 wież pomocniczych, `laser_pd_mk1`: 4 na pokładzie, 2 pod kadłubem): wiązka impulsowa (trafia od razu); topi beton po węźle (mały
//      krater bez pchnięcia na impuls — kolejne impulsy idą głębiej), żar, krople metalu, dym.
// DOLNA BATERIA (decyzja D3): wieże `strona: 'dol'` (`gniazda.js`) wiszą do góry nogami pod kadłubem; każda wieża strzela
// tylko przy celu w zakresie kątów swoich luf i czystej linii od wylotu do celu (`LINIA_OGNIA`) — górne biorą cele nad
// okrętem i po bokach, dolne pod nim, na podobnej wysokości obie.
// Wieża strzela jak w grze grupą w ręku (`Turret.fire`: chłodzenie z danych broni, odrzut, wyloty luf w świecie), gdy dobiła
// do celu (błąd celowania poniżej progu) i cel jest w zasięgu; pocisk leci z prędkością broni w punkt celu z rozrzutem.
// Obraz: wstęgi pocisków, wiązek i płomieni wylotu (jeden rysunek, styl na instancję), błyski wylotów i trafienia —
// `wybuchyTrafien.js` (style wg broni). Bez alokacji w klatce (pule stałych obiektów).
import * as THREE from 'three/webgpu';
import { Fn, attribute, positionGeometry, uniform, vec2, vec3, vec4, float, normalize, cross, mix, length, max, smoothstep, abs, step, sin, varyingProperty, exp } from 'three/tsl';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { MASTER_WEAPONS } from '../../src/data/weapons.js';
import { buildHeightMap } from '../../src/3d/ships3d/ships/shipGlb.js';
import { fxColor } from '../atlas3d-webgpu/efekty.js';

/**
 * Broń wieży → grupa, trafienie (fizyka i obraz) i wygląd w locie.
 * Fizyka (`zniszczenia.trafienie`): r [j.] krateru (`rdzen` — ułamek r usuwany na pewno), J pchnięcie, `glebokosc`
 * przebicia [j.] (kratery w głąb wzdłuż lotu, promień × `rTunelu`), `obrazenia` — ubytek puli wieży (przewrót przy zerze),
 * `maxWyrwa` — krater najwyżej taki ułamek szerokości trafionej części, `cofniecie` — środek krateru przed ścianą (× r;
 * wyrwa szeroka i płytka), `rodz` — błysk solvera. Grunt: `krater` [r m, do
 * wysokości trafienia `kraterZ` m — „u podstawy budynku”] albo `slad` [r m]. Obraz: `styl` trafienia i wylotu
 * (`wybuchyTrafien.js`), `pocisk` (0 igła jonowa, 2 pocisk plazmowy, 3 wiązka), wstęga (długość, szerokość, jasność HDR),
 * płomień wylotu (skala); `zasieg` × zasięg z gry.
 * Kratery małe przy Tempeście (uwaga użytkownika 2026-12-05: „byle uderzenie zawala wieżowiec”) — budynek pada od
 * zebranych obrażeń (przewrót całej wieży na bok); Yamato — duża wyrwa, ale nie przez cały przekrój (`maxWyrwa`).
 */
export const BRON_STRZALU = Object.freeze({
  railgun_mk2: Object.freeze({
    grupa: 'tempest', styl: 'tempest',
    r: 7, rdzen: 0.5, J: 30, glebokosc: 28, rTunelu: 0.75, obrazenia: 1, rodz: 'mala', maxWyrwa: 0.3,
    slad: 3.2,
    pocisk: 0, dlugosc: 120, szer: 3.2, jasn: 9, wylot: 1, zasieg: 1.6,
  }),
  special_yamato_l: Object.freeze({
    grupa: 'yamato', styl: 'yamato',
    r: 20, rdzen: 0.5, J: 80, glebokosc: 0, rTunelu: 0.6, obrazenia: 24, rodz: 'glowna', maxWyrwa: 0.45, cofniecie: 0.35,
    krater: 24, kraterZ: 15,
    pocisk: 2, dlugosc: 260, szer: 11, jasn: 14, wylot: 2.6, zasieg: 1.6,
  }),
  laser_pd_mk1: Object.freeze({
    grupa: 'helios', styl: 'helios', wiazka: true,
    r: 6.5, rdzen: 0.4, J: 0, glebokosc: 0, rTunelu: 0.8, obrazenia: 0.12, rodz: 'taran', maxWyrwa: 0.2, wglab: 5,
    slad: 1.6,
    pocisk: 3, dlugosc: 0, szer: 2.0, jasn: 8, wylot: 0.5, zasieg: 2.4,
  }),
});

/** Grupy broni w ręku (cyfra — klawisz; 3–5: rakiety i bomby, sesja `miasto-bomby`). */
export const GRUPY_STRZALU = Object.freeze([
  Object.freeze({ id: 'tempest', cyfra: 1, nazwa: 'Tempest', opis: 'Tempest Ion Mk II (6 na pokładzie, 4 pod kadłubem) — szyna jonowa, szybki pocisk przebijający: małe dziury, przebicie na wylot, łuki i odpryski' }),
  Object.freeze({ id: 'yamato', cyfra: 2, nazwa: 'Yamato L', opis: 'Yamato L (na pokładzie: cele najwyżej ~5° pod poziomem lufy — lecąc nisko albo z daleka) — ciężki pocisk plazmowy co 5 s: duży wybuch z falą i pożarem, wyrwa w budynku, krater w gruncie' }),
  Object.freeze({ id: 'helios', cyfra: 6, nazwa: 'Helios PD', opis: 'Helios PD (4 na pokładzie, 2 pod kadłubem) — wiązka impulsowa topi beton: żar, krople metalu, dym' }),
]);

/** Błąd celowania wieży [rad] (Turret.aimError: |Δ kursu| + |Δ pochylenia|), przy którym strzela. */
export const PROG_CELOWANIA = 0.04;
const DEG = Math.PI / 180;
/**
 * LINIA OGNIA (prośba użytkownika 2026-12-06: uzbrojenie na górze strzelało w cele pod okrętem — przez kadłub): wieża
 * strzela, gdy cel leży w zakresie kątów jej luf (± `zapasKata`; dolna bateria do góry nogami — zakres w układzie
 * korzenia; decyzja użytkownika D2 2026-12-06: martwe kąty zostają — górne nie głębiej niż ~8° pod poziom, dolne nie
 * wyżej niż ~8° nad, Yamato L −5°) i odcinek od wylotu do celu nie przechodzi przez własny kadłub. Test w układzie modelu okrętu mapami góry
 * i spodu (`buildHeightMap` siatki LOD0, komórka `komorka` j.): próbki co `krok` j. w części odcinka nad rzutem kadłuba,
 * od `odLufy` j. za wylotem; punkt w kadłubie, gdy spód − `zapas` < z < góra + `zapas`. Każdy strzał sprawdza linię
 * jeszcze raz gęsto (`krokSprawdzenia`, wylot tej lufy) — licznik `przezKadlub` ma być 0.
 */
export const LINIA_OGNIA = Object.freeze({ komorka: 4, krok: 3, krokSprawdzenia: 1, zapas: 1, odLufy: 2, zapasKata: 1 * DEG });

/** Mapa kadłuba do testu linii ognia (układ modelu okrętu): { x0, y0, cell, W, H, top, bot }. */
export function mapaKadluba(geometria, komorka = LINIA_OGNIA.komorka) {
  return buildHeightMap(geometria.position, geometria.index, komorka);
}

/**
 * Czy odcinek A → B (układ modelu okrętu) przechodzi przez kadłub z mapy `M`: próbki co `krok` j. w części odcinka nad
 * prostokątem mapy, od `odLufy` j. za A; komórka pusta — wolna, punkt między spodem a górą (± `zapas`) — kadłub.
 */
export function liniaPrzezKadlub(M, ax, ay, az, bx, by, bz, krok = LINIA_OGNIA.krok, zapas = LINIA_OGNIA.zapas, odLufy = LINIA_OGNIA.odLufy) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (L < 1e-6) return false;
  let t0 = Math.min(1, odLufy / L), t1 = 1;
  // przedział parametru nad prostokątem mapy (osie x i y)
  const X1 = M.x0 + (M.W - 1) * M.cell, Y1 = M.y0 + (M.H - 1) * M.cell;
  for (let os = 0; os < 2; os++) {
    const a = os ? ay : ax, d = os ? dy : dx, lo = os ? M.y0 : M.x0, hi = os ? Y1 : X1;
    if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) return false; continue; }
    let ta = (lo - a) / d, tb = (hi - a) / d;
    if (ta > tb) { const q = ta; ta = tb; tb = q; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
  }
  if (t0 > t1) return false;
  const n = Math.max(1, Math.ceil(((t1 - t0) * L) / krok));
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const ix = Math.round((ax + dx * t - M.x0) / M.cell), iy = Math.round((ay + dy * t - M.y0) / M.cell);
    if (ix < 0 || iy < 0 || ix >= M.W || iy >= M.H) continue;
    const p = iy * M.W + ix;
    const g = M.top[p];
    if (g === -Infinity) continue;
    const z = az + dz * t;
    if (z > M.bot[p] - zapas && z < g + zapas) return true;
  }
  return false;
}
const MAX_SMUG = 512;
const ZYCIE_WYLOTU = 0.07;

/** Generator z ziarnem (mulberry32) — rozrzut bez Math.random. */
function los(z) {
  let a = z >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * o: { scena, okret (zbudujBellatora: wieze), zniszczenia (trafienie), wybuchy (`wybuchyTrafien.js`), kratery
 * (`krateryGruntu.js`), bron (`bronWReku.js` — grupy i klatka) }. Wynik: { siatka, grupy, klatka(k), rozgrzewka(),
 * stats() } — z rejestrem `bron` klatka idzie przez niego (`kazdaKlatka`), grupy dostają spust tylko w ręku.
 */
export function utworzStrzelanie({ scena, okret, zniszczenia = null, wybuchy = null, kratery = null, bron = null }) {
  const losuj = los(20261205);
  const wieze = okret.wieze.filter((t) => BRON_STRZALU[t.weaponId]);
  const parametry = new Map(wieze.map((t) => {
    const def = MASTER_WEAPONS[t.weaponId] || {};
    const p = BRON_STRZALU[t.weaponId];
    return [t, {
      ...p, v: Number.isFinite(def.baseSpeed) ? def.baseSpeed : 8000, rozrzut: def.spread || 0, zasieg: (def.baseRange || 2500) * p.zasieg,
      czasWiazki: def.duration || 0.09, chlodzenie: Number(def.cooldown) || 1, kol: fxColor(def.vfxColor || '#9fe8ff'),
    }];
  }));
  const grupy = new Map(GRUPY_STRZALU.map((g) => [g.id, { ...g, wieze: wieze.filter((t) => BRON_STRZALU[t.weaponId].grupa === g.id), ogien: false, strzaly: 0, trafienia: 0 }]));
  for (const [id, g] of grupy) if (!g.wieze.length) grupy.delete(id);

  // — pule (stałe obiekty, bez alokacji w klatce)
  const pociski = Array.from({ length: MAX_SMUG }, () => ({ zyje: false, p0: new THREE.Vector3(), cel: new THREE.Vector3(), kier: new THREE.Vector3(), t: 0, tKon: 0, par: null, b: null, zrodlo: 'grunt' }));
  const wiazki = Array.from({ length: 64 }, () => ({ zyje: false, wieza: null, lufa: 0, cel: new THREE.Vector3(), t: 0, par: null }));
  const wyloty = Array.from({ length: 128 }, () => ({ zyje: false, p: new THREE.Vector3(), kier: new THREE.Vector3(), t: 0, par: null }));
  // pozaKatem / zaslonieta — klatki wież gotowych do strzału, które czekały (cel poza kątami luf / za kadłubem);
  // przezKadlub — strzały, których linia od wylotu przeszła przez kadłub w gęstym sprawdzeniu (ma być 0)
  const stat = { strzaly: 0, trafienia: 0, pomin: 0, kratery: 0, slady: 0, przebicia: 0, gora: 0, dol: 0, pozaKatem: 0, zaslonieta: 0, przezKadlub: 0 };

  // — obraz: wstęga na instancję (ogon, szerokość), (głowa, moc), (barwa, styl: 0 igła, 1 płomień wylotu, 2 pocisk plazmowy, 3 wiązka)
  const dane = new Float32Array(MAX_SMUG * 12);
  const bufor = new THREE.InstancedInterleavedBuffer(dane, 12, 1);
  const geo = new THREE.InstancedBufferGeometry();
  const plaski = new THREE.PlaneGeometry(1, 1);
  geo.index = plaski.index;
  geo.setAttribute('position', plaski.attributes.position);
  geo.setAttribute('iSmA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  geo.setAttribute('iSmB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
  geo.setAttribute('iSmC', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
  geo.instanceCount = 0;
  const uKierKam = uniform(new THREE.Vector3(0, 0, -1)).setName('uSmugaKierKam');
  const vUv = varyingProperty('vec2', 'vSmugaUv');
  const vC = varyingProperty('vec4', 'vSmugaC');
  const vMoc = varyingProperty('float', 'vSmugaMoc');
  const vDl = varyingProperty('float', 'vSmugaDl');
  const uCzas = uniform(0).setName('uSmugaCzas');      // czas obrazu [s] — prążki jonów, plazma ogona, drganie wiązki
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.name = 'Bellator — smugi pocisków';
  mat.forceSinglePass = true;
  blendAddytywnePremul(mat);
  mat.positionNode = Fn(() => {
    const A = attribute('iSmA', 'vec4'), B = attribute('iSmB', 'vec4'), C = attribute('iSmC', 'vec4');
    const c = vec2(positionGeometry.x, positionGeometry.y).toVar();
    const os = vec3(B.xyz.sub(A.xyz)).toVar();
    const kier = vec3(os.div(max(length(os), 1e-3))).toVar();
    const bok = vec3(normalize(cross(kier, uKierKam).add(vec3(1e-6, 0, 0)))).toVar();
    vUv.assign(c);
    vC.assign(C);
    vMoc.assign(B.w);
    vDl.assign(length(os));
    return mix(A.xyz, B.xyz, c.x.add(0.5)).add(bok.mul(c.y.mul(A.w)));
  })();
  mat.fragmentNode = Fn(() => {
    const u = float(vUv.x.add(0.5)).toVar();            // 0 ogon → 1 głowa
    const s = float(abs(vUv.y).mul(2)).toVar();           // 0 oś → 1 brzeg
    const styl = float(vC.w).toVar();
    const m1 = float(step(0.5, styl).mul(float(1).sub(step(1.5, styl)))).toVar();     // płomień wylotu
    const m2 = float(step(1.5, styl).mul(float(1).sub(step(2.5, styl)))).toVar();     // pocisk plazmowy
    const m3 = float(step(2.5, styl)).toVar();                                         // wiązka
    const m0 = float(float(1).sub(m1).sub(m2).sub(m3)).toVar();                        // igła jonowa
    // przekrój: igła i płomień — rdzeń z otoczką; pocisk plazmowy — szeroka poświata; wiązka — cienki rdzeń i halo
    const rdzen = float(mix(exp(s.mul(s).mul(-9.0)), exp(s.mul(s).mul(-16.0)), m3)).toVar();
    const otoczka = float(exp(s.mul(s).mul(-2.2)).mul(mix(float(0.35), float(0.6), m2.add(m3)))).toVar();
    // wzdłuż: igła — głowa jasna, ogon gaśnie; płomień — najjaśniejszy przy lufie; pocisk — bańka głowy i długi ogon;
    // wiązka — równa, końce miękkie
    // prążki wzdłuż (od długości wstęgi, płyną w czasie): jony igły, plazma ogona pocisku, drganie wiązki
    const dlU = float(u.mul(vDl)).toVar();
    const w0 = smoothstep(0.0, 0.85, u).mul(u).mul(sin(dlU.mul(0.45).sub(uCzas.mul(95.0))).mul(0.25).add(0.75));
    const w1 = float(1).sub(u).mul(1.6).add(0.2).mul(smoothstep(0.0, 0.12, u));
    const g2 = float(float(1).sub(u).mul(9.0)).toVar();
    const w2 = exp(g2.mul(g2).negate()).mul(1.6).add(smoothstep(0.0, 0.9, u).mul(0.55).mul(sin(dlU.mul(0.12).sub(uCzas.mul(40.0))).mul(0.3).add(0.7)));
    const w3 = smoothstep(0.0, 0.03, u).mul(float(1).sub(smoothstep(0.985, 1.0, u)).mul(0.6).add(0.4)).mul(sin(dlU.mul(0.9).sub(uCzas.mul(260.0))).mul(0.12).add(0.88));
    const wzdl = float(w0.mul(m0).add(w1.mul(m1)).add(w2.mul(m2)).add(w3.mul(m3))).toVar();
    const k = rdzen.add(otoczka).mul(wzdl).mul(vMoc);
    const biel = smoothstep(0.55, 1.0, rdzen.mul(wzdl).mul(mix(float(1), float(0.8), m3)));
    return vec4(mix(vC.xyz, vec3(1.0, 0.98, 0.95), biel.mul(0.6)).mul(k), 1.0);
  })();
  const siatka = new THREE.Mesh(geo, mat);
  siatka.name = 'Bellator — smugi pocisków';
  siatka.frustumCulled = false;
  siatka.renderOrder = 25;
  scena.add(siatka);

  const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Vector3(), _kw = new THREE.Vector3();
  let celTeraz = null, budynekTeraz = null, zrodloTeraz = 'grunt';
  const vStatku = [0, 0, 0];
  /** Wystrzał z lufy (wołane z Turret.fire): pocisk w cel z rozrzutem (wiązka — od razu), błysk wylotu. */
  const wystrzal = (pos, dir, wieza, lufa) => {
    const par = parametry.get(wieza);
    if (!celTeraz) { stat.pomin++; return; }
    stat.strzaly++;
    if (wieza.strona === 'dol') stat.dol++; else stat.gora++;
    // sprawdzenie linii od wylotu tej lufy po wystrzale (licznik ma być 0 — bramka sprawdza wszystkie lufy przed strzałem);
    // gdyby jednak linia szła przez kadłub — pocisk nie wylatuje
    if (!liniaWolna(wieza, celTeraz, pos, LINIA_OGNIA.krokSprawdzenia)) { stat.przezKadlub++; return; }
    const g = grupy.get(par.grupa);
    if (g) g.strzaly++;
    wybuchy?.wylotLufy(par.styl, pos.x, pos.y, pos.z, dir.x, dir.y, dir.z, vStatku[0], vStatku[1], vStatku[2]);
    const w = wyloty.find((q) => !q.zyje);
    if (w) { w.zyje = true; w.p.copy(pos); w.kier.copy(dir); w.t = 0; w.par = par; }
    if (par.wiazka) {
      const b = wiazki.find((q) => !q.zyje);
      if (!b) { stat.pomin++; return; }
      b.zyje = true; b.wieza = wieza; b.lufa = lufa; b.cel.copy(celTeraz); b.t = 0; b.par = par;
      // wiązka trafia od razu: impuls topi punkt celu
      traf(par, celTeraz, _kw.copy(celTeraz).sub(pos).normalize(), budynekTeraz, zrodloTeraz);
      return;
    }
    const p = pociski.find((q) => !q.zyje);
    if (!p) { stat.pomin++; return; }
    // rozrzut: punkt celu przesunięty w płaszczyźnie prostopadłej do lotu o kąt z danych broni
    _d.copy(celTeraz).sub(pos);
    const dl = _d.length();
    _d.divideScalar(Math.max(dl, 1e-3));
    _q.set(-_d.y, _d.x, 0);
    if (_q.lengthSq() < 1e-6) _q.set(1, 0, 0);
    _q.normalize();
    _r.crossVectors(_d, _q);
    const a = (losuj() * 2 - 1) * par.rozrzut * dl * 0.5, b = (losuj() * 2 - 1) * par.rozrzut * dl * 0.5;
    p.cel.copy(celTeraz).addScaledVector(_q, a).addScaledVector(_r, b);
    // próba „okręt na wokselach”: cel w ruchu — punkt przesunięty o drogę celu w czasie lotu pocisku (wyprzedzenie)
    if (zniszczenia?.cele) zniszczenia.cele.wyprzedz(p.cel, pos.x, pos.y, pos.z, par.v);
    if (zrodloTeraz === 'grunt') p.cel.z = Math.max(0, p.cel.z);
    p.p0.copy(pos);
    p.kier.copy(p.cel).sub(pos);
    const L = p.kier.length();
    p.kier.divideScalar(Math.max(L, 1e-3));
    p.t = 0;
    p.tKon = L / par.v;
    p.par = par;
    p.b = budynekTeraz;
    p.zrodlo = zrodloTeraz;
    p.zyje = true;
  };

  /** Trafienie broni `par` w punkt `P` lecące w kierunku `D`: fizyka (krater, pula), krater lub ślad w gruncie, obraz. */
  function traf(par, P, D, b, zrodlo) {
    stat.trafienia++;
    const g = grupy.get(par.grupa);
    if (g) g.trafienia++;
    // `wglab` [j.]: punkt fizyki w głąb wzdłuż lotu — wiązka trafia w powierzchnię modelu, a środki węzłów ściany leżą
    // ~pół komórki (5 j.) pod nią: mały krater lasera z samej powierzchni nie sięgał żadnego węzła
    const w = par.wglab || 0;
    const wynik = zniszczenia?.trafienie({ x: P.x + D.x * w, y: P.y + D.y * w, z: P.z + D.z * w, dir: [D.x, D.y, D.z], r: par.r, J: par.J, glebokosc: par.glebokosc, obrazenia: par.obrazenia, rodz: par.rodz, b, rdzen: par.rdzen, rTunelu: par.rTunelu, maxWyrwa: par.maxWyrwa, cofniecie: par.cofniecie || 0 }) ?? null;
    const grunt = zrodlo === 'grunt' || P.z < 1;
    let woda = false;
    if (kratery) {
      if (par.krater && (grunt || P.z < par.kraterZ)) {
        // krater u podstawy budynku: środek na gruncie pod punktem trafienia, mniejszy, gdy trafienie wyżej
        const k = grunt ? 1 : 1 - 0.45 * (P.z / par.kraterZ);
        if (kratery.dodaj({ x: P.x, y: P.y, r: par.krater * k * (0.9 + 0.2 * losuj()), zar: 1 })) stat.kratery++;
        else woda = grunt;
      } else if (grunt && par.slad) {
        if (kratery.slad({ x: P.x, y: P.y, r: par.slad * (0.75 + 0.5 * losuj()), zar: par.wiazka ? 0.8 : 0.5 })) stat.slady++;
        else woda = true;
      }
    }
    if (wynik?.wylot) stat.przebicia++;
    wybuchy?.trafienieBroni(par.styl, P.x, P.y, P.z, D.x, D.y, D.z, { grunt, woda, wylot: wynik?.wylot ?? null, budynek: !!wynik?.budynek });
  }

  /** Ogień grupy: wieże, które dobiły do celu i mają go w zasięgu (`Turret.fire` pilnuje chłodzenia). */
  function ognienGrupy(g) {
    for (const t of g.wieze) {
      if (t.cool > 0 || t.aimError > PROG_CELOWANIA) continue;
      t.root.getWorldPosition(_c);
      if (_c.distanceTo(celTeraz) > parametry.get(t).zasieg) continue;
      // cel poza kątami luf (górna bateria nie sięga pod okręt, dolna — nad) albo za własnym kadłubem: wieża śledzi cel, nie strzela
      if (!wZakresieLufy(t, celTeraz)) { stat.pozaKatem++; continue; }
      if (!liniaWolnaLuf(t, celTeraz)) { stat.zaslonieta++; continue; }
      t.fire(wystrzal, _p, _d);
    }
  }

  // — linia ognia: mapa kadłuba (góra i spód) w układzie modelu okrętu, macierz odwrotna pozy okrętu raz na klatkę
  const mapa = okret.geometriaKadluba ? mapaKadluba(okret.geometriaKadluba) : null;
  const _odwr = new THREE.Matrix4(), _la = new THREE.Vector3(), _lb = new THREE.Vector3(), _lz = new THREE.Vector3();
  let odwrAktualna = false;
  const odwrotnaOkretu = () => {
    if (!odwrAktualna && okret.grupa) { _odwr.copy(okret.grupa.matrixWorld).invert(); odwrAktualna = true; }
    return _odwr;
  };
  /** Cel w zakresie kątów luf wieży t (układ korzenia — dolna bateria do góry nogami), ± `zapasKata`. */
  function wZakresieLufy(t, cel) {
    const m = t.model;
    if (!m?.pitch || !m.trunnion) return true;
    const p = t.root.worldToLocal(_lz.copy(cel));
    const hd = Math.sqrt(p.x * p.x + p.y * p.y) - m.trunnion[0];
    const el = Math.atan2(p.z - m.trunnion[1], Math.max(1e-3, hd));
    const z = LINIA_OGNIA.zapasKata;
    return el >= m.pitch[0] * DEG - z && el <= m.pitch[1] * DEG + z;
  }
  /**
   * Bramka strzału: odcinek od wylotu KAŻDEJ lufy wieży do celu poza kadłubem (gęste próbki — rzadsze od pierwszej lufy
   * przepuszczały strzały drugiej lufy przy krawędzi kadłuba).
   */
  const _lw = new THREE.Vector3();
  function liniaWolnaLuf(t, cel) {
    if (!mapa || !okret.grupa) return true;
    for (const b of t.barrels) {
      b.obj.updateWorldMatrix(true, false);
      _lw.set(t.model.muzzleX, 0, 0).applyMatrix4(b.obj.matrixWorld);
      if (!liniaWolna(t, cel, _lw, LINIA_OGNIA.krokSprawdzenia)) return false;
    }
    return true;
  }
  /** Odcinek od wylotu (`wylot` — punkt świata; bez niego wylot pierwszej lufy) do celu poza kadłubem okrętu. */
  function liniaWolna(t, cel, wylot = null, krok = LINIA_OGNIA.krok) {
    if (!mapa || !okret.grupa) return true;
    if (wylot) _la.copy(wylot);
    else {
      const lufa = t.barrels[0].obj;
      lufa.updateWorldMatrix(true, false);
      _la.set(t.model.muzzleX, 0, 0).applyMatrix4(lufa.matrixWorld);
    }
    const M = odwrotnaOkretu();
    _la.applyMatrix4(M);
    _lb.copy(cel).applyMatrix4(M);
    return !liniaPrzezKadlub(mapa, _la.x, _la.y, _la.z, _lb.x, _lb.y, _lb.z, krok);
  }

  /**
   * Klatka strzelania (po spustach grup): lot pocisków i trafienia, wiązki, dane wstęg. k: { dt, kamera, cel, budynek,
   * zrodlo, stan } (kontekst rejestru broni).
   */
  function symulacja(k) {
    const dt = k.dt;
    uCzas.value = (uCzas.value + dt) % 600;
    // lot i trafienia
    let n = 0;
    for (const p of pociski) {
      if (!p.zyje) continue;
      p.t += dt;
      if (p.t >= p.tKon) {
        p.zyje = false;
        traf(p.par, p.cel, p.kier, p.b, p.zrodlo);
        continue;
      }
      if (n >= MAX_SMUG) continue;
      const par = p.par;
      const s = p.t * par.v;
      const gl = Math.min(s, p.tKon * par.v);
      const ogon = Math.max(0, gl - par.dlugosc);
      const o = 12 * n++;
      dane[o] = p.p0.x + p.kier.x * ogon; dane[o + 1] = p.p0.y + p.kier.y * ogon; dane[o + 2] = p.p0.z + p.kier.z * ogon; dane[o + 3] = par.szer;
      dane[o + 4] = p.p0.x + p.kier.x * gl; dane[o + 5] = p.p0.y + p.kier.y * gl; dane[o + 6] = p.p0.z + p.kier.z * gl; dane[o + 7] = par.jasn;
      dane[o + 8] = par.kol.r; dane[o + 9] = par.kol.g; dane[o + 10] = par.kol.b; dane[o + 11] = par.pocisk;
    }
    // wiązki: od lufy (poza tej klatki — okręt leci) do punktu trafienia, narastanie i gaśnięcie impulsu, migotanie
    for (const b of wiazki) {
      if (!b.zyje) continue;
      b.t += dt;
      const T = b.par.czasWiazki;
      if (b.t >= T) { b.zyje = false; continue; }
      if (n >= MAX_SMUG) continue;
      const lufa = b.wieza.barrels[b.lufa];
      lufa.obj.updateWorldMatrix(true, false);
      _m.set(b.wieza.model.muzzleX, 0, 0).applyMatrix4(lufa.obj.matrixWorld);
      const u = b.t / T;
      const I = Math.min(1, u * 6) * Math.min(1, (1 - u) * 4) * (0.85 + 0.3 * losuj());
      const o = 12 * n++;
      dane[o] = _m.x; dane[o + 1] = _m.y; dane[o + 2] = _m.z; dane[o + 3] = b.par.szer * (0.8 + 0.4 * I);
      dane[o + 4] = b.cel.x; dane[o + 5] = b.cel.y; dane[o + 6] = b.cel.z; dane[o + 7] = b.par.jasn * I;
      dane[o + 8] = b.par.kol.r; dane[o + 9] = b.par.kol.g; dane[o + 10] = b.par.kol.b; dane[o + 11] = 3;
    }
    for (const w of wyloty) {
      if (!w.zyje) continue;
      w.t += dt;
      if (w.t >= ZYCIE_WYLOTU) { w.zyje = false; continue; }
      if (n >= MAX_SMUG) continue;
      const par = w.par, kk = 1 - w.t / ZYCIE_WYLOTU;
      const L = 22 * par.wylot, S = 9 * par.wylot;
      const o = 12 * n++;
      dane[o] = w.p.x - w.kier.x * 2; dane[o + 1] = w.p.y - w.kier.y * 2; dane[o + 2] = w.p.z - w.kier.z * 2; dane[o + 3] = S;
      dane[o + 4] = w.p.x + w.kier.x * L; dane[o + 5] = w.p.y + w.kier.y * L; dane[o + 6] = w.p.z + w.kier.z * L; dane[o + 7] = 7 * kk * kk;
      dane[o + 8] = Math.min(1, par.kol.r * 0.5 + 0.6); dane[o + 9] = Math.min(1, par.kol.g * 0.5 + 0.45); dane[o + 10] = Math.min(1, par.kol.b * 0.5 + 0.3); dane[o + 11] = 1;
    }
    geo.instanceCount = n;
    // bufor z przeplotem (trzy atrybuty): zakres przez zbierzZakres — samo addUpdateRange wysłałoby drugiemu atrybutowi cały bufor
    if (n) zbierzZakres(bufor, 0, 12 * n);
  }

  /** Kontekst klatki: cel, budynek, źródło celu, prędkość okrętu, kierunek kamery (wstęgi). */
  function kontekst(k) {
    k.kamera?.getWorldDirection(uKierKam.value);
    celTeraz = k.cel; budynekTeraz = k.budynek ?? null; zrodloTeraz = k.zrodlo || 'grunt';
    odwrAktualna = false;
    const s = k.stan;
    vStatku[0] = s?.vx || 0; vStatku[1] = s?.vy || 0; vStatku[2] = s?.vz || 0;
  }

  // — rejestr broni w ręku: grupy (spust, stan) i wspólna symulacja po spustach
  const gotoweWieze = (g) => { let n = 0; for (const t of g.wieze) if (t.cool <= 0) n++; return n; };
  if (bron) {
    for (const g of grupy.values()) {
      bron.dodaj({
        id: g.id, cyfra: g.cyfra, nazwa: g.nazwa, opis: g.opis,
        klatka(k) {
          g.ogien = !!k.ogien;
          if (!g.ogien || !k.cel) return;
          kontekst(k);
          ognienGrupy(g);
        },
        stan() {
          if (g.id === 'yamato') {
            // gotowa, gdy gotowa któraś z wież (górna albo dolna)
            let cd = Infinity;
            for (const t of g.wieze) cd = Math.min(cd, t.cool);
            return cd > 0.05 ? { gotowa: false, tekst: `${cd.toFixed(1)} s` } : { gotowa: true, tekst: 'gotowa' };
          }
          const n = gotoweWieze(g);
          return { gotowa: n > 0, tekst: `${n}/${g.wieze.length}` };
        },
      });
    }
    bron.kazdaKlatka((k) => { kontekst(k); symulacja(k); });
    bron.dodajRozgrzewke(() => { const n = geo.instanceCount; geo.instanceCount = Math.max(2, n); return () => { geo.instanceCount = 0; }; });
    bron.naOdbudowe(() => {
      for (const p of pociski) p.zyje = false;
      for (const b of wiazki) b.zyje = false;
      for (const w of wyloty) w.zyje = false;
      geo.instanceCount = 0;
    });
  }

  /** Bez rejestru (narzędzia): LPM strzela wszystkimi grupami naraz. */
  function klatka(k) {
    kontekst(k);
    if (k.ogien && k.cel) for (const g of grupy.values()) ognienGrupy(g);
    symulacja(k);
  }

  return {
    siatka, wieze, grupy, klatka,
    /** Rozgrzewka pod kurtyną: licznik ≥ 2 (pipeline z instancjami). Zwraca przywrócenie. */
    rozgrzewka() { const n = geo.instanceCount; geo.instanceCount = Math.max(2, n); return () => { geo.instanceCount = 0; }; },
    stats: () => ({
      ...stat, wieze: wieze.length, wLocie: pociski.reduce((a, p) => a + (p.zyje ? 1 : 0), 0), wiazki: wiazki.reduce((a, b) => a + (b.zyje ? 1 : 0), 0),
      grupy: Object.fromEntries([...grupy.values()].map((g) => [g.id, { wieze: g.wieze.length, strzaly: g.strzaly, trafienia: g.trafienia }])),
    }),
  };
}
