// src/3d/planetGen/planetGenCity.tsl.js
//
// MIASTO w grafach wypieku planety (TSL): zabudowa w miejscach z listy miast planety (planetGenCities.js — jawne
// rekordy z ziarna: kierunek środka, promień, strona morza, kąt siatki ulic). Jedna funkcja `cityAt` liczy w punkcie
// mapy wszystko, co miasto zmienia: zabudowę (dachy, wysokość budynków), ulice i drogi wylotowe, pola uprawne wokół,
// światła nocy. Wołają ją graf DNIA rodzaju terrańskiego (barwy i wysokość zabudowy w alfie — graf rzeźby dodaje ją
// do terenu, więc materiał liczy światło i cień budynków jak od lasu) i wspólny graf MASEK (światła — kanał B).
//
// Układ: współrzędne lokalne w KILOMETRACH w płaszczyźnie stycznej w środku miasta (x — wschód, y — północ), liczone
// z różnicy kierunków (float32: ~0,5 m na planecie ~6000 km). Wzór zależy tylko od tych współrzędnych i ziarna miasta,
// więc jest ten sam w mapie planety i w oknie każdego poziomu — poziomy różnią się tym, co TEKSEL rozdziela:
//   • linia (ulica, droga) węższa niż ~1,3 teksela ma 1,3 teksela i pokrycie (szerokość / teksel)^0,7,
//   • siatka ulic, kwartały, działki i pola, których teksel nie rozdziela, wchodzą ŚREDNIĄ (udział dróg, średni dach,
//     średnia wysokość) — miasto z daleka ma tę samą jasność co z bliska, a zbliżenie rozbija je na ulice i budynki.
// Kod w gałęzi miasta jest skończony także dla pustego rekordu (promień 0): dzielenia przez max(·, ε).
import {
  If, float, int, vec2, vec3, vec4, ivec3,
  abs, atan, clamp, cos, cross, dot, exp, floor, fract, length, max, min, mix, pow, sin, smoothstep, sqrt, step
} from 'three/tsl';
import { pgNoise, pgCells, pgHashU, pgRehash, pgU1, pgU3 } from './planetGenNoise.tsl.js';
import { CITY_MAX, packCities } from './planetGenCities.js';
import { TARGET_MAX, HIT_MAX, packSiege } from './planetGenSiege.js';

/** Zasięg wpływu miasta w promieniach zabudowy: drogi wylotowe (pola do ~3 promieni). */
export const CITY_REACH = 6;
/** Rozmiary wzoru [km] (do opisu i testów). */
export const CITY_PATTERN = Object.freeze({
  districtKm: 3.6,            // dzielnica — własny kierunek siatki ulic
  avenueKm: [0.76, 1.08],     // odstęp alej (na dzielnicę); ulice co 1/4 i 1/8 tego odstępu
  avenueHalfKm: 0.016, streetHalfKm: 0.007, highwayHalfKm: 0.02,
  farmRegionKm: 3.0, fieldKm: [0.32, 0.62],
  highways: 6
});
/**
 * Wysokość zabudowy w rzeźbie: ułamek prawdziwej wysokości. Materiał przesadza rzeźbę lądu (cień × 3,6, normalne × 5 —
 * `RELIEF` w planetGenSpec.js). Zwykłe domy mają w rzeźbie tylko ślad (0,06): przy tekselu ~8 m co drugi teksel to
 * krawędź domu i z pełną wysokością (także z 0,3) każdy z nich odwracał się od słońca — miasto było ciemne i sine
 * zamiast w barwie dachów. Wieże centrum zostają wysokie (`CITY_RELIEF_TOWER`): długi cień wież ma być widać.
 */
export const CITY_RELIEF = 0.06;
export const CITY_RELIEF_TOWER = 0.2;
/** Barwy miasta (albedo liniowe; poniżej progu bloomu). */
export const CITY_COLORS = Object.freeze({
  asphalt: [0.115, 0.11, 0.105], avenue: [0.19, 0.182, 0.17], pave: [0.31, 0.29, 0.26], bridge: [0.4, 0.385, 0.36],
  roofGrey: [0.43, 0.4, 0.36], roofDark: [0.19, 0.18, 0.17], roofTile: [0.42, 0.2, 0.115], roofBeige: [0.52, 0.44, 0.33],
  roofWhite: [0.64, 0.63, 0.6], roofHall: [0.44, 0.435, 0.415], roofMean: [0.41, 0.36, 0.31], soil: [0.17, 0.118, 0.075]
});

/** Uniformy miast: `uCt{k}` = (kierunek środka, promień [rad]; promień 0 — brak), `uCt{k}b` = (kąt siatki ulic, ziarno, kąt ku morzu, 1 — stolica / 0,5). */
// OBLĘŻENIE (planetGenSiege.js): `uTg{j}` = (x, y lokalne [km], promień budowli [km]; 0 — brak, numer miasta),
// `uTg{j}b` = (rodzaj 1 bateria / 2 osłona / 3 baza / 4 kapitol, stoi 1 / 0, kąt, promień osłony [km]),
// `uHit{j}` = (kierunek trafienia, promień krateru [km]; 0 — brak), `uHitB` = (kierunek, kąt) stożka wszystkich trafień.
export const CITY_DEFS = Object.freeze(Object.fromEntries([
  ...Array.from({ length: CITY_MAX }, (_, k) => [[`uCt${k}`, 'vec4'], [`uCt${k}b`, 'vec4']]).flat(),
  ...Array.from({ length: TARGET_MAX }, (_, k) => [[`uTg${k}`, 'vec4'], [`uTg${k}b`, 'vec4']]).flat(),
  ...Array.from({ length: HIT_MAX }, (_, k) => [`uHit${k}`, 'vec4']),
  ['uHitB', 'vec4']
]));
/** Wartości uniformów miast z listy `planetCities` i stanu oblężenia (`createSiege`; puste miejsca — zera). */
export function cityUniforms(cities, siege = null) {
  const P = packCities(cities);
  const out = {};
  for (let k = 0; k < CITY_MAX; k++) { out[`uCt${k}`] = P.a[k]; out[`uCt${k}b`] = P.b[k]; }
  const G = packSiege(siege);
  for (let k = 0; k < TARGET_MAX; k++) { out[`uTg${k}`] = G.tg[k]; out[`uTg${k}b`] = G.tgb[k]; }
  for (let k = 0; k < HIT_MAX; k++) out[`uHit${k}`] = G.hits[k];
  out.uHitB = G.bound;
  return out;
}

const C3 = (c) => vec3(c[0], c[1], c[2]);

// Rekord miasta, w którego zasięgu (`reach` promieni) leży punkt (miasta są od siebie dalej niż dwa zasięgi — najwyżej
// jedno): zmienne cc = (kierunek, promień), cb = (kąt siatki, ziarno, kąt ku morzu, klasa); poza zasięgiem zera.
function cityRecord(U, C, reach) {
  const cc = vec4(0.0).toVar();
  const cb = vec4(0.0).toVar();
  const idx = float(0.0).toVar();      // numer miasta (cele oblężenia należą do miast)
  for (let k = 0; k < CITY_MAX; k++) {
    const a = U[`uCt${k}`];
    const lim = a.w.mul(reach);
    If(a.w.greaterThan(0.0).and(dot(C.dir, a.xyz).greaterThan(float(1.0).sub(lim.mul(lim).mul(0.5)))), () => {
      cc.assign(a);
      cb.assign(U[`uCt${k}b`]);
      idx.assign(k);
    });
  }
  return { cc, cb, idx };
}

/**
 * ŚLADY TRAFIEŃ z orbity w punkcie mapy (lista `uHit*` — planetGenSiege.js). Wynik (zmienne; bez trafień zera):
 *   dh — zmiana wysokości [km] (misa krateru − 0,14 promienia, wał + 0,04), bowl — wnętrze krateru 0…1 (1 w środku),
 *   rubble — gruzowisko (do ~2,3 promienia), scorch — wypalona ziemia (do ~3,4 promienia; brzeg strzępiony szumem),
 *   dark — zgaszone światła (do ~6,5 promienia), ember — żar pożarów w gruzowisku (plamy).
 * Odległość z różnicy kierunków (float32: ~0,5 m). Pętla tylko w stożku wszystkich trafień (`uHitB`).
 */
export function hitsAt(U, C) {
  const O = {
    dh: float(0.0).toVar(), bowl: float(0.0).toVar(), rubble: float(0.0).toVar(), scorch: float(0.0).toVar(),
    dark: float(0.0).toVar(), ember: float(0.0).toVar()
  };
  const B = U.uHitB;
  If(B.w.greaterThan(0.0).and(dot(C.dir, B.xyz).greaterThan(cos(B.w))), () => {
    const R = U.uGeo.x;
    for (let j = 0; j < HIT_MAX; j++) {
      const hI = U[`uHit${j}`];
      If(hI.w.greaterThan(0.0), () => {
        const rH = max(hI.w, 1e-4);
        const rr = length(C.dir.sub(hI.xyz)).mul(R).div(rH).toVar();
        If(rr.lessThan(6.5), () => {
          const pn = C.dir.mul(R.div(rH)).toVar();
          const n1 = pgNoise(pn.mul(1.6).add(vec3(j * 3.1 + 0.7, 5.3, j * 1.7))).toVar();
          const n2 = pgNoise(pn.mul(7.5).add(vec3(2.2, j * 2.3, 9.1))).toVar();
          const rw = rr.mul(n1.mul(0.24).add(1.0)).toVar();
          const bowl = max(float(1.0).sub(rr.mul(rr)), 0.0).toVar();
          const rim = rr.sub(1.08).div(0.2);
          O.dh.addAssign(rH.mul(bowl.mul(-0.14).add(exp(rim.mul(rim).negate()).mul(0.04))));
          O.bowl.assign(max(O.bowl, bowl));
          O.rubble.assign(max(O.rubble, float(1.0).sub(smoothstep(1.0, 2.3, rw))));
          O.scorch.assign(max(O.scorch, float(1.0).sub(smoothstep(1.3, 3.4, rw.add(n2.mul(0.15))))));
          O.dark.assign(max(O.dark, float(1.0).sub(smoothstep(3.5, 6.5, rr))));
          O.ember.assign(max(O.ember, smoothstep(0.25, 0.5, n2.add(n1.mul(0.4))).mul(smoothstep(0.85, 1.15, rr)).mul(float(1.0).sub(smoothstep(1.6, 3.0, rw)))));
        });
      });
    }
  });
  return O;
}
// Układ lokalny miasta: P — km w płaszczyźnie stycznej (x — wschód, y — północ), Rc — promień [km], sOff —
// przesunięcie dziedziny szumów miasta, tex — teksel celu [km]
function cityFrame(U, C, cc, cb) {
  const R = U.uGeo.x;
  const tex = max(U.uGeo.y, 1e-6).toVar();
  const c = cc.xyz;
  const ex = cross(vec3(0.0, 1.0, 0.0), c);
  const e = ex.div(max(length(ex), 1e-5)).toVar();
  const n = cross(c, e).toVar();
  const v = C.dir.sub(c).toVar();
  const P = vec2(dot(v, e), dot(v, n)).mul(R).toVar();
  const Rc = max(cc.w.mul(R), 1e-3).toVar();
  const seed = cb.y;
  const sOff = vec3(fract(seed.mul(0.137)).mul(40.0), fract(seed.mul(0.731)).mul(40.0), fract(seed.mul(0.419)).mul(40.0)).toVar();
  return { P, Rc, sOff, tex, seed };
}
// OBRYS: koło spłaszczone wzdłuż brzegu morza, z płatami (szum niskiej częstości — ten sam na każdym poziomie);
// rr — odległość w promieniach obrysu, rrE — z postrzępieniem brzegu
function cityOutline(P, Rc, cb, sOff, tex) {
  const nz = (p, z) => pgNoise(vec3(p, z).add(sOff));
  const q = P.div(Rc).toVar();
  const sd = vec2(cos(cb.z), sin(cb.z)).toVar();
  const toSea = dot(q, sd).toVar();
  const along = dot(q, vec2(sd.y.negate(), sd.x)).toVar();
  const lobe = nz(q.mul(1.1), 3.7).mul(0.5).add(nz(q.mul(2.7), 9.1).mul(0.22)).toVar();
  const rr = length(vec2(along.div(1.2), toSea.div(0.88))).div(lobe.mul(0.55).add(1.0)).toVar();
  const nE = nz(P.div(2.5), 1.3).mul(0.6).add(nz(P.div(0.8), 6.1).mul(0.3).mul(float(1.0).sub(smoothstep(0.2, 0.4, tex)))).toVar();
  const rrE = rr.add(nE.mul(0.16)).toVar();
  const wE = max(float(0.012), tex.div(Rc)).toVar();
  // zwarta zabudowa do ~0,93 promienia
  const body = float(1.0).sub(smoothstep(float(0.93).sub(wE), float(0.93).add(wE), rrE)).toVar();
  return { rr, nE, rrE, wE, body, toSea, along };
}

/**
 * Zwarta zabudowa miasta w punkcie (0…1; bez masek terenu) — dla grafu POLA: w mieście drobne cieki regionu są
 * skanalizowane (nie rysują się jako woda i nie tną zabudowy). Ten sam obrys co w `cityAt`.
 */
export function cityBodyAt(U, C) {
  const out = float(0.0).toVar();
  const { cc, cb } = cityRecord(U, C, 1.5);
  If(cc.w.greaterThan(0.0), () => {
    const F = cityFrame(U, C, cc, cb);
    out.assign(cityOutline(F.P, F.Rc, cb, F.sOff, F.tex).body);
  });
  return out;
}

/**
 * Miasto w punkcie mapy. `U` — uniformy grafu (CITY_DEFS + wspólne: uGeo = (R [km], teksel [km])), `C` — bakeCoords.
 * `h` — wysokość [km], `wet` — woda słodka 0…1, `slope()` — nachylenie [km/km] (funkcja: liczona tylko w zasięgu
 * miasta). `farm: false` — bez pól uprawnych (graf masek potrzebuje tylko świateł).
 * Wynik (zmienne; poza zasięgiem miast zera):
 *   clear  — udział, w którym miasto albo pola zabrały roślinność (mnożnik lasu),
 *   farm, farmW (zieleń, zboże, ziemia, ugór), farmV — pola uprawne: pokrycie, wagi barw, jasność,
 *   ground — udział gruntu utwardzonego między budynkami, built — pokrycie dachami, roof — barwa dachu,
 *   road — pokrycie jezdnią, roadC — barwa jezdni, bridge — most nad wodą słodką,
 *   heightM — wysokość zabudowy dla rzeźby [m] (średnia w tekselu × CITY_RELIEF), light — światła nocy 0…1,
 *   hue — barwa świateł 0…1 (paleta materiału: 0,06 sód · 0,2 bursztyn · 0,45 magenta · 0,62 fiolet · 0,82 cyjan · 1 biel).
 *   tgt, tgtC — budowla celu oblężenia (pokrycie, barwa), ring — pierścień granicy osłony na gruncie.
 * STYL miasta (rekord `uCt{k}b.w` = numer stylu + 0,25 / 0,5 — `CITY_STYLES` w planetGenCities.js): 0 — ziemski
 * (współczesny), 1 — neon (megamiasto: wieże w całym śródmieściu, arkologie, ciemne dachy; światła zwykłe z akcentami neonów),
 * 2 — monument (jedna siatka ulic, bulwary do placu centralnego, jasny kamień, pałace zamiast wież, zimne światło).
 */
export function cityAt(U, C, { h, wet, slope, farm: withFarm = true }) {
  const O = {
    clear: float(0.0).toVar(), farm: float(0.0).toVar(), farmW: vec4(0.0).toVar(), farmV: float(1.0).toVar(),
    ground: float(0.0).toVar(), built: float(0.0).toVar(), roof: vec3(0.0).toVar(),
    road: float(0.0).toVar(), roadC: vec3(0.0).toVar(), bridge: float(0.0).toVar(),
    heightM: float(0.0).toVar(), light: float(0.0).toVar(), hue: float(0.0).toVar(),
    tgt: float(0.0).toVar(), tgtC: vec3(0.0).toVar(), ring: float(0.0).toVar()
  };
  const { cc, cb, idx } = cityRecord(U, C, CITY_REACH);
  If(cc.w.greaterThan(0.0), () => {
    const { P, Rc, sOff, tex, seed } = cityFrame(U, C, cc, cb);
    const seedI = int(seed.mul(64.0)).toVar();
    const rk = length(P).toVar();
    const q = P.div(Rc).toVar();
    const r0 = rk.div(Rc).toVar();                               // odległość od środka w promieniach
    const sty = floor(cb.w).toVar();
    const neon = step(0.5, sty).mul(step(sty, 1.5)).toVar();
    const mono = step(1.5, sty).toVar();
    const hueAve = mix(float(0.12), float(1.0), mono).toVar();   // barwa świateł alej i dróg (megamiasto jak ziemskie — ciepłe)
    // pomocnicze: odległość do najbliższej linii siatki o odstępie s; linia o połowie szerokości hw (nie węższa niż
    // ~1,3 teksela, z pokryciem); bramka „teksel rozdziela wzór o okresie s” (≥ 4 teksele — tak, ≤ 2 — nie)
    const gl = (p, s) => abs(fract(p.div(s).add(0.5)).sub(0.5)).mul(s);
    const line = (d, hw) => {
      const w = max(float(hw), tex.mul(0.65));
      const cov = pow(min(float(hw).div(tex.mul(0.65)), 1.0), 0.7);
      return float(1.0).sub(smoothstep(w.sub(tex.mul(0.5)), w.add(tex.mul(0.5)), d)).mul(cov);
    };
    const seen = (s) => float(1.0).sub(smoothstep(float(s).mul(0.25), float(s).mul(0.5), tex));
    const nz = (p, z) => pgNoise(vec3(p, z).add(sOff));
    const h01 = (x, y, salt) => pgHashU(ivec3(int(x), int(y), seedI.add(int(salt))));
    // teren pod zabudowę: ląd nad morzem, nie woda słodka, bez stromizn (progi luźne: ślad cieku o małym pokryciu
    // i ścianki jego dolinki nie wycinają zabudowy — w mieście taki ciek płynie między domami)
    const sl = float(0.0).toVar();
    sl.assign(slope());
    const landK = smoothstep(0.0005, 0.003, h).toVar();
    const dryK = float(1.0).sub(smoothstep(0.15, 0.5, wet)).toVar();
    const ok = landK.mul(dryK).mul(float(1.0).sub(smoothstep(0.3, 0.6, sl))).toVar();

    const { rr, nE, rrE, wE, body, along } = cityOutline(P, Rc, cb, sOff, tex);

    // ── DROGI WYLOTOWE: promienie od miasta w teren (łagodne łuki z szumu), gasną na końcu; obwodnica ──
    const th = atan(P.y, P.x.add(step(rk, 1e-6).mul(1e-6))).toVar();
    const hwD = float(1e3).toVar();
    for (let j = 0; j < CITY_PATTERN.highways; j++) {
      const hj = pgU3(h01(j, 17, 5)).toVar();
      const aj = cb.x.add(hj.x.mul(0.7).add(j - 0.35).mul(2 * Math.PI / CITY_PATTERN.highways));
      const reach = Rc.mul(mix(float(3.0), float(CITY_REACH - 0.4), hj.y));
      const wob = nz(vec2(rk.div(7.0), j * 3.1 + 0.5), 0.7).mul(rk.mul(0.07).add(0.3));
      const dth = th.sub(aj);
      // (styl monumentalny: drogi wylotowe wchodzą bulwarami aż do placu centralnego)
      const fade = float(1.0).sub(smoothstep(reach.mul(0.8), reach, rk))
        .mul(smoothstep(Rc.mul(mix(float(0.2), float(0.03), mono)), Rc.mul(mix(float(0.34), float(0.06), mono)), rk));
      const dj = mix(float(1e3), abs(rk.mul(sin(dth)).sub(wob)), step(0.2, cos(dth)));
      hwD.assign(min(hwD, dj.div(max(fade, 1e-3))));
    }
    const roadOk = landK.mul(float(1.0).sub(smoothstep(0.2, 0.4, sl))).toVar();
    const hwy = line(hwD, CITY_PATTERN.highwayHalfKm).mul(roadOk).toVar();
    const ring = line(abs(rr.sub(0.8)).mul(Rc), CITY_PATTERN.highwayHalfKm).mul(roadOk).toVar();
    const trunk = max(hwy, ring).toVar();
    // pas wycinki wzdłuż drogi w lesie (gdy teksel go rozdziela)
    const verge = float(1.0).sub(smoothstep(0.03, 0.07, min(hwD, abs(rr.sub(0.8)).mul(Rc)))).mul(seen(0.14)).mul(roadOk).toVar();

    // ── ZABUDOWA ──
    const urb = float(0.0).toVar();
    const dens = float(0.0).toVar();
    const park = float(0.0).toVar();
    If(r0.lessThan(2.1), () => {
      // zwarta zabudowa do ~0,93 promienia (brzeg postrzępiony szumem), dalej płaty przedmieść do ~1,9
      const nS = nz(P.div(4.2), 4.9).add(nE.mul(0.3));
      const sprawl = smoothstep(float(0.16).sub(wE.mul(3.0)), float(0.16).add(wE.mul(3.0)), nS).mul(float(1.0).sub(smoothstep(1.15, 1.9, rr)));
      urb.assign(max(body, sprawl).mul(ok));
      // gęstość: przedmieścia 0,3 → śródmieście 0,8 → centrum 1
      const inner = float(1.0).sub(smoothstep(0.55, 0.95, rrE)).toVar();
      const core = float(1.0).sub(smoothstep(0.07, 0.22, rrE)).toVar();
      // strefa wież: centrum; styl neonowy — wieże w całym śródmieściu, monumentalny — bez wież
      const towerZ = mix(core, float(1.0).sub(smoothstep(0.2, 0.7, rrE)).mul(0.8), neon).mul(float(1.0).sub(mono)).toVar();
      dens.assign(clamp(mix(float(0.3), float(0.8), inner).add(core.mul(0.2)), 0.0, 1.0));
      If(urb.greaterThan(0.002), () => {
        // DZIELNICE: komórki ~3,6 km, każda z własnym kierunkiem siatki ulic i odstępem alej; granica dzielnic = aleja
        const D = CITY_PATTERN.districtKm;
        const dc = pgCells(vec3(P.div(D), 0.5).add(sOff), 0.85).toVar();
        const d2 = fract(dc.z.mul(57.31)).toVar();
        const d3 = fract(dc.z.mul(113.7)).toVar();
        const dI = int(dc.z.mul(8191.0)).toVar();
        // (styl monumentalny: jedna siatka w całym mieście — dzielnice różnią się kątem o kilka stopni)
        const ang = cb.x.add(dc.z.sub(0.5).mul(mix(float(1.2), float(0.1), mono)));
        const ca = cos(ang).toVar();
        const sa = sin(ang).toVar();
        // przedmieścia: ulice łukami (odkształcenie dziedziny niskiej częstości, rośnie ku brzegowi miasta)
        const wv = vec2(nz(P.div(1.4), 2.2), nz(P.div(1.4), 8.8)).mul(0.12).mul(smoothstep(0.45, 0.9, rrE));
        const Pw = P.add(wv).toVar();
        const pd = vec2(Pw.x.mul(ca).add(Pw.y.mul(sa)), Pw.y.mul(ca).sub(Pw.x.mul(sa))).toVar();
        const A = mix(float(CITY_PATTERN.avenueKm[0]), float(CITY_PATTERN.avenueKm[1]), d2).toVar();
        const sx = A.div(4.0).toVar();
        const sy = A.div(8.0).toVar();
        const dAve = min(min(gl(pd.x, A), gl(pd.y, A)), dc.y.sub(dc.x).mul(0.5 * D)).toVar();
        const dSt = min(gl(pd.x, sx), gl(pd.y, sy)).toVar();
        const HA = CITY_PATTERN.avenueHalfKm;
        const HS = CITY_PATTERN.streetHalfKm;
        const gAve = float(1.0).sub(smoothstep(A.mul(0.25), A.mul(0.5), tex)).toVar();
        const gSt = float(1.0).sub(smoothstep(sy.mul(0.25), sy.mul(0.5), tex)).toVar();
        // udział jezdni: aleje (dwie osie) i ulice — z rysunku linii albo średnia, gdy teksel siatki nie rozdziela
        const aveL = line(dAve, HA).toVar();
        const stL = line(dSt, HS).toVar();
        const ave = mix(float(4.0 * HA).div(A), aveL, gAve).toVar();
        const st = mix(float(2.0 * HS).div(sx).add(float(2.0 * HS).div(sy)), stL, gSt).toVar();
        // ARKOLOGIE (styl neonowy): co dziesiąta komórka siatki alej w śródmieściu to jedna bryła o trzech tarasach
        const hm = pgU3(h01(floor(pd.x.div(A)), floor(pd.y.div(A)), dI.add(4242))).toVar();
        const mega = step(hm.x, inner.mul(0.1)).mul(neon).mul(gAve).toVar();
        const megaF = smoothstep(float(0.045).sub(tex.mul(0.5)), float(0.045).add(tex.mul(0.5)), dAve).toVar();
        const megaT2 = smoothstep(0.13, 0.15, dAve).toVar();
        const megaT3 = smoothstep(0.23, 0.25, dAve).toVar();
        st.mulAssign(float(1.0).sub(mega));
        // KWARTAŁ: rodzaj z haszu (park, plac; w centrum — kwartał wież), wysokość i odcień. Dzielnica przemysłowa
        // i NABRZEŻE PORTOWE (niski ląd przy morzu w środkowej części miasta) — wielkie hale i place kontenerowe.
        const hb = pgU3(h01(floor(pd.x.div(sx)), floor(pd.y.div(sy)), dI)).toVar();
        const hb2 = fract(hb.x.mul(37.7)).toVar();
        const portZ = step(h, 0.007).mul(step(abs(along), 0.6)).mul(step(0.5, body)).toVar();
        // (styl monumentalny: w centrum pałace — wielkie gmachy jak hale — i plac centralny)
        const big = max(max(step(0.88, d3).mul(step(0.38, rrE)), portZ), mono.mul(step(0.5, core))).toVar();
        const ctn = portZ.mul(step(0.3, hb.x)).mul(step(hb.x, 0.62)).toVar();
        const twr = step(hb2, towerZ.mul(0.85)).mul(float(1.0).sub(big)).mul(float(1.0).sub(mega)).toVar();
        // udział parków i placów ze stylu: ziemski 5% i 2,5%, neon 2% parków, monument 8% parków i 6% placów
        const parkT = mix(mix(float(0.05), float(0.02), neon), float(0.08), mono).toVar();
        const isPark = step(hb.x, parkT).mul(gSt).mul(float(1.0).sub(core)).mul(float(1.0).sub(portZ)).mul(float(1.0).sub(mega)).toVar();
        const isPlaza = max(step(parkT, hb.x).mul(step(hb.x, parkT.add(mix(float(0.025), float(0.06), mono)))).mul(gSt), mono.mul(step(r0, 0.03)))
          .mul(float(1.0).sub(mega)).toVar();
        park.assign(isPark);
        // DZIAŁKI w kwartale: domy 6 × 3 (~35–45 m), wieże 3 × 2, hale 2 × 1, kontenery 2 × 6 (pasy)
        const nx = mix(mix(mix(float(6.0), float(3.0), twr), float(2.0), big), float(2.0), ctn);
        const ny = mix(mix(mix(float(3.0), float(2.0), twr), float(1.0), big), float(6.0), ctn);
        const Lx = sx.div(nx).toVar();
        const Ly = sy.div(ny).toVar();
        const lh = h01(floor(pd.x.div(Lx)), floor(pd.y.div(Ly)), dI.add(977)).toVar();
        const hl = pgU3(lh).toVar();
        const hl2 = pgU1(pgRehash(lh)).toVar();
        const gLot = float(1.0).sub(smoothstep(min(Lx, Ly).mul(0.25), min(Lx, Ly).mul(0.5), tex)).toVar();
        // dom na działce: odstęp od granicy działki (przedmieścia — mały dom, duży ogród), nie każda działka zabudowana
        const dLot = min(gl(pd.x, Lx), gl(pd.y, Ly)).toVar();
        const gap = mix(mix(mix(float(0.011), float(0.003), dens), float(0.006), max(big, twr)), float(0.0015), ctn)
          .mul(mix(float(1.0), hl.y.mul(0.8).add(0.6), float(1.0).sub(dens))).toVar();
        const lotP = dens.mul(0.6).add(0.36).add(big).min(1.0).mul(mix(float(1.0), float(0.8), ctn)).toVar();
        const lotOn = step(hl.x, lotP).toVar();
        const foot = smoothstep(gap.sub(tex.mul(0.5)), gap.add(tex.mul(0.5)), dLot).mul(lotOn)
          .mul(smoothstep(HS + 0.003, HS + 0.007, dSt)).mul(smoothstep(HA + 0.003, HA + 0.008, dAve)).toVar();
        // udział dachów: z rysunku działek albo średnia (zabudowane działki × udział domu w działce)
        const footMean = lotP.mul(mix(float(0.42), float(0.74), dens)).toVar();
        const open = float(1.0).sub(isPark).sub(isPlaza).max(0.0).toVar();
        const roadIn = clamp(ave.add(st.mul(float(1.0).sub(ave))), 0.0, 1.0).mul(float(1.0).sub(isPark.mul(0.85))).toVar();
        const builtK = mix(footMean.mul(float(1.0).sub(roadIn)), foot, gLot).mul(open).toVar();
        // WYSOKOŚĆ dla rzeźby [m]: przedmieścia ~7, śródmieście ~22 (× CITY_RELIEF), pojedyncze wieżowce śródmieścia;
        // wieże centrum 60–200 m × CITY_RELIEF_TOWER (długi cień wież ma być widać), hale ~12, kontenery ~8
        const baseH = mix(float(7.0), float(22.0), smoothstep(0.3, 0.8, dens)).mul(hb.y.mul(0.6).add(0.7)).toVar();
        const high = step(0.93, hl2).mul(inner).mul(float(1.0).sub(core)).toVar();
        const lotH = mix(baseH.mul(hl.z.mul(0.8).add(0.6)), mix(float(40.0), float(70.0), hl.z), high).mul(CITY_RELIEF).toVar();
        lotH.assign(mix(lotH, mix(float(60.0), float(200.0), hl.z.mul(hl.z)).mul(CITY_RELIEF_TOWER), twr));
        lotH.assign(mix(lotH, mix(float(11.0).add(hl.z.mul(5.0)), float(8.0), ctn).mul(CITY_RELIEF), big));
        const meanH = baseH.add(inner.mul(float(1.0).sub(core)).mul(0.07 * 45.0)).mul(CITY_RELIEF).toVar();
        meanH.assign(mix(mix(meanH, float(106.0 * CITY_RELIEF_TOWER), twr), float(13.0 * CITY_RELIEF), big));
        // DACHY: szarości, ciemna papa, dachówka albo beż (udział z dzielnicy), białe; wieże — szkło i jasne szczyty;
        // hale jasne z lekkim rozrzutem (co ósma ciemniejsza); kontenery — pasy w barwach stali, rdzy, błękitu
        const tileK = mix(float(0.15), float(0.55), d2).toVar();
        const lotC = mix(C3(CITY_COLORS.roofDark), C3(CITY_COLORS.roofGrey), smoothstep(0.1, 0.7, hl.y)).toVar();
        lotC.assign(mix(lotC, mix(C3(CITY_COLORS.roofTile), C3(CITY_COLORS.roofBeige), d3), step(float(1.0).sub(tileK), hl.z)));
        lotC.assign(mix(lotC, C3(CITY_COLORS.roofWhite), step(0.9, hl2)));
        lotC.assign(mix(lotC, mix(vec3(0.2, 0.225, 0.27), vec3(0.52, 0.52, 0.5), step(0.6, hl.y)), twr));
        lotC.assign(mix(lotC, C3(CITY_COLORS.roofHall).mul(hl.y.mul(0.24).add(0.88)).mul(mix(float(1.0), float(0.6), step(0.875, hl.x))), big));
        const boxC = mix(mix(vec3(0.36, 0.14, 0.09), vec3(0.12, 0.2, 0.34), step(0.3, hl.z)), mix(vec3(0.42, 0.42, 0.4), vec3(0.5, 0.3, 0.1), step(0.82, hl.z)), step(0.55, hl.z));
        lotC.assign(mix(lotC, boxC, ctn));
        const meanC = mix(C3(CITY_COLORS.roofMean), mix(C3(CITY_COLORS.roofTile), C3(CITY_COLORS.roofBeige), d3), tileK.mul(0.6)).toVar();
        meanC.assign(mix(mix(meanC, vec3(0.36, 0.37, 0.385), twr), mix(C3(CITY_COLORS.roofHall).mul(0.95), vec3(0.31, 0.26, 0.24), ctn), big));
        // odcień dzielnicy (jaśniejsza / ciemniejsza, cieplejsza / chłodniejsza) i kwartału, póki teksel je rozdziela
        const toneD = mix(vec3(1.0), mix(vec3(0.9, 0.86, 0.8), vec3(1.1, 1.1, 1.12), d2).mul(mix(vec3(1.05, 1.0, 0.93), vec3(0.96, 1.0, 1.05), d3)), seen(D)).toVar();
        meanC.mulAssign(mix(float(1.0), hb.z.mul(0.3).add(0.85), gSt));
        const roofC = mix(meanC, lotC, gLot).mul(toneD).toVar();
        // STYLE: neon — ciemne dachy (grafit, granat); monument — jasny kamień, co dziesiąty dach w patynie miedzi
        roofC.assign(mix(roofC, roofC.mul(vec3(0.4, 0.43, 0.54)).add(vec3(0.015, 0.02, 0.035)), neon.mul(float(1.0).sub(ctn))));
        const stone = mix(vec3(0.6, 0.58, 0.52), vec3(0.24, 0.42, 0.36), step(0.9, hl.z).mul(gLot)).mul(mix(float(1.0), hl.y.mul(0.2).add(0.9), gLot));
        roofC.assign(mix(roofC, stone, mono.mul(0.8).mul(float(1.0).sub(ctn))));
        // arkologia: ciemna bryła, tarasy coraz jaśniejsze ku środkowi
        const megaC = mix(mix(vec3(0.09, 0.1, 0.13), vec3(0.16, 0.18, 0.23), megaT2), vec3(0.3, 0.33, 0.4), megaT3);
        const megaH = float(90.0).add(megaT2.mul(110.0)).add(megaT3.mul(100.0)).mul(CITY_RELIEF_TOWER).mul(megaF);
        O.roof.assign(mix(roofC, megaC, mega));
        O.built.assign(mix(builtK, megaF, mega).mul(urb));
        O.heightM.assign(mix(mix(meanH.mul(footMean).mul(float(1.0).sub(roadIn)), lotH.mul(foot), gLot).mul(open), megaH, mega).mul(urb));
        // grunt między budynkami: w śródmieściu i w porcie utwardzony, na przedmieściach ogrody (zostaje barwa terenu); plac — cały
        O.ground.assign(max(max(mix(float(0.12), float(0.9), smoothstep(0.3, 0.85, dens)), big).mul(open), isPlaza).mul(urb));
        O.road.assign(roadIn.mul(urb));
        O.roadC.assign(mix(C3(CITY_COLORS.asphalt), C3(CITY_COLORS.avenue), clamp(ave.div(max(roadIn, 1e-3)), 0.0, 1.0)));
        // (neon: jezdnie jaśniejsze i chłodne — estakady nad ciemną zabudową)
        O.roadC.assign(mix(O.roadC, O.roadC.mul(vec3(1.15, 1.2, 1.35)), neon));
        // most: aleja nad wodą słodką w zwartej zabudowie
        O.bridge.assign(mix(float(0.0), aveL, gAve).mul(body).mul(landK).mul(float(1.0).sub(dryK)));
        // ŚWIATŁA: latarnie alej (najjaśniejsze — z orbity sieć linii), ulic i okna; każda skala wchodzi średnią, gdy
        // teksel jej nie rozdziela; przedmieścia ciemne, centrum i port jasne
        const dimK = mix(float(0.2), float(1.0), smoothstep(0.3, 0.8, dens)).toVar();
        const aveLt = mix(float(4.0 * HA).div(A), aveL, gAve).toVar();
        const stLt = st.mul(0.3).toVar();
        // okna: świeci co czwarta działka (jasny punkt na ciemnym tle — z bliska noc ma być ciemna, nie kremowa plama),
        // wieże i hale częściej; średnia = udział świecących × jasność (ta sama, gdy teksel działek nie rozdziela)
        // (megamiasto: świeci więcej działek i krawędzie tarasów arkologii; jasność nie wyższa niż w stylu ziemskim —
        // suma świateł z bloomem bieliła zbliżenie do pastelu)
        const litP = clamp(float(0.25).add(twr.mul(0.35)).add(big.mul(0.2)).add(neon.mul(0.13)), 0.0, 1.0).toVar();
        const lotLit = foot.mul(step(float(1.0).sub(litP), hl2)).toVar();
        // (szyld neonowy megamiasta — działka o własnej barwie, jaśniejsza od zwykłych okien)
        const sign = neon.mul(step(float(0.9).sub(twr.mul(0.15)), fract(hl2.mul(13.7)))).toVar();
        const lotLt = mix(footMean.mul(litP).mul(0.8), lotLit.mul(hl.y.mul(0.5).add(0.55)).mul(sign.mul(0.7).add(1.0)), gLot).toVar();
        const megaLt = mega.mul(clamp(line(abs(dAve.sub(0.045)), 0.006).add(line(abs(dAve.sub(0.14)), 0.005)).add(line(abs(dAve.sub(0.24)), 0.005)), 0.0, 1.0)).toVar();
        O.light.assign(clamp(aveLt.mul(0.8).add(stLt.mul(float(1.0).sub(aveLt)))
          .add(lotLt.mul(0.6).mul(float(1.0).sub(roadIn)).mul(float(1.0).sub(mega))).mul(dimK)
          .add(megaLt).add(core.mul(0.12)).add(portZ.mul(0.12)).mul(open.mul(0.9).add(0.1)), 0.0, 1.0).mul(urb));
        // BARWA świateł: miasto świeci NORMALNIE (ciepłe latarnie i okna — także megamiasto; decyzja użytkownika: styl
        // z dzielnicami w magencie i cyjanie był „zbyt kolorowy”), a neon to AKCENT: co dziesiąta świecąca działka megamiasta
        // (w strefie wież co czwarta) ma szyld w barwie od magenty po cyjan, arkologie mają barwne pasy na krawędziach
        // tarasów. Nieoświetlony teksel niesie barwę ciepłą (próbka dwuliniowa na brzegu światła nie zmienia odcienia).
        const hueD = mix(float(0.06), float(0.97), mono).toVar();
        const hueL = mix(mix(float(0.06).add(hl.z.mul(0.12)), mix(float(0.42), float(0.86), hl.z), sign), float(0.95), mono);
        O.hue.assign(mix(mix(mix(hueD, hueL, lotLit.mul(gLot)), mix(float(0.45), float(0.84), hm.y), clamp(megaLt, 0.0, 1.0)), hueAve, aveL.mul(gAve)));
      });
    });
    // drogi wylotowe i obwodnica: jezdnia jaśniejsza od asfaltu ulic (beton), most nad wodą słodką, latarnie do ~2,5 promienia
    const trunkDry = trunk.mul(dryK).toVar();
    O.roadC.assign(mix(O.roadC, C3(CITY_COLORS.avenue), clamp(trunkDry.div(max(O.road.add(trunkDry), 1e-3)), 0.0, 1.0)));
    O.road.assign(max(O.road, trunkDry));
    O.bridge.assign(max(O.bridge, trunk.mul(float(1.0).sub(dryK))));
    O.light.assign(max(O.light, trunk.mul(0.6).mul(float(1.0).sub(smoothstep(1.2, 2.6, r0)))));
    // (poza zabudową — barwa świateł dróg)
    O.hue.assign(mix(O.hue, hueAve, step(O.hue, 0.001)));

    // ── POLA UPRAWNE wokół miasta: regiony ~3 km z własnym kierunkiem miedz, pola 300–600 m w czterech barwach ──
    const farm = float(0.0).toVar();
    if (withFarm) {
      If(r0.lessThan(3.9), () => {
        const FR = CITY_PATTERN.farmRegionKm;
        const fr = pgCells(vec3(P.div(FR), 7.7).add(sOff), 0.9).toVar();
        const f2 = fract(fr.z.mul(41.7)).toVar();
        const f3 = fract(fr.z.mul(91.3)).toVar();
        const fa = fr.z.mul(Math.PI);
        const ca = cos(fa).toVar();
        const sa = sin(fa).toVar();
        const pf = vec2(P.x.mul(ca).add(P.y.mul(sa)), P.y.mul(ca).sub(P.x.mul(sa))).toVar();
        const fx = mix(float(CITY_PATTERN.fieldKm[0]), float(CITY_PATTERN.fieldKm[1]), f2).toVar();
        const fy = fx.mul(mix(float(0.4), float(0.7), f3)).toVar();
        const gF = float(1.0).sub(smoothstep(fy.mul(0.25), fy.mul(0.5), tex)).toVar();
        const fid = vec2(floor(pf.x.div(fx)), floor(pf.y.div(fy))).toVar();
        const hf = pgU3(h01(fid.x, fid.y, int(fr.z.mul(8191.0)).add(311))).toVar();
        // zasięg pól: próg odległości z szumem liczony w ŚRODKU pola (granica pól idzie po miedzach, nie po poziomicy
        // szumu); gdy teksel pól nie rozdziela — w punkcie
        const pc = vec2(fid.x.add(0.5).mul(fx), fid.y.add(0.5).mul(fy)).toVar();
        const Pc = mix(P, vec2(pc.x.mul(ca).sub(pc.y.mul(sa)), pc.y.mul(ca).add(pc.x.mul(sa))), gF).toVar();
        const nF = nz(Pc.div(6.5), 5.5).mul(0.6).add(nz(Pc.div(2.2), 0.4).mul(0.3)).toVar();
        const val = float(2.7).sub(length(Pc).div(Rc).add(nF.mul(1.5))).toVar();
        const wF = max(float(0.02), tex.div(Rc).mul(1.5));
        // zagajniki zostawione między polami (płaty ~1,5 km)
        // (rzadko i w dwóch skalach — gęste, równe cętki wyglądały z orbity jak skóra lamparta)
        const wood = smoothstep(0.38, 0.46, nz(Pc.div(1.7), 12.6).add(nz(Pc.div(5.0), 3.3).mul(0.5)));
        farm.assign(smoothstep(wF.negate(), wF, val).mul(float(1.0).sub(wood)).mul(landK).mul(dryK)
          .mul(float(1.0).sub(smoothstep(0.05, 0.12, sl))).mul(float(1.0).sub(urb)));
        // barwy: 38% zieleń, 24% zboże, 18% ziemia orna, 20% ugór — z haszu pola; średnia, gdy teksel pól nie rozdziela
        const k = hf.x;
        const W = vec4(step(k, 0.38), step(0.38, k).mul(step(k, 0.62)), step(0.62, k).mul(step(k, 0.8)), step(0.8, k));
        O.farmW.assign(mix(vec4(0.38, 0.24, 0.18, 0.2), W, gF));
        // miedze: ciemna cienka linia między polami (gdy teksel rozdziela pola)
        const hedge = line(min(gl(pf.x, fx), gl(pf.y, fy)), 0.004).mul(gF);
        O.farmV.assign(mix(float(1.0), hf.y.mul(0.36).add(0.82), gF).mul(float(1.0).sub(hedge.mul(0.4)))
          .mul(mix(float(1.0), f2.mul(0.2).add(0.9), seen(FR))));
      });
    }
    O.farm.assign(farm.mul(float(1.0).sub(O.road)));
    O.clear.assign(clamp(max(max(urb.mul(mix(float(0.55), float(1.0), dens)).mul(float(1.0).sub(park)), farm), max(O.road, verge.mul(0.7))), 0.0, 1.0));

    // ── CELE OBLĘŻENIA (planetGenSiege.js): bateria, generator osłony, baza, kapitol — jawne budowle w miejscach
    // z listy celów miasta; pierścień na gruncie = granica osłony stojącego generatora. Budowla, której teksel nie
    // rozdziela, gaśnie (ułamek teksela); zniszczona — rumowisko bez świateł (krater dokłada `hitsAt`).
    const tg = vec4(0.0).toVar();
    const tgb = vec4(0.0).toVar();
    for (let j = 0; j < TARGET_MAX; j++) {
      const t = U[`uTg${j}`];
      const tb = U[`uTg${j}b`];
      If(t.z.greaterThan(0.0).and(abs(t.w.sub(idx)).lessThan(0.5)), () => {
        const dq = length(P.sub(t.xy)).toVar();
        O.ring.assign(max(O.ring, line(abs(dq.sub(tb.w)), 0.012).mul(step(0.5, tb.y)).mul(step(0.01, tb.w))));
        If(dq.lessThan(t.z.mul(1.5)), () => { tg.assign(t); tgb.assign(tb); });
      });
    }
    O.ring.mulAssign(landK);
    If(tg.z.greaterThan(0.0), () => {
      const rT = max(tg.z, 1e-3).toVar();
      const Q = P.sub(tg.xy).toVar();
      const cr = cos(tgb.z).toVar();
      const sr = sin(tgb.z).toVar();
      const qt = vec2(Q.x.mul(cr).add(Q.y.mul(sr)), Q.y.mul(cr).sub(Q.x.mul(sr))).div(rT).toVar();   // 1 = brzeg placu
      const rq = length(qt).toVar();
      const aq = abs(qt).toVar();
      const tw = tex.div(rT).toVar();
      const inside = (lim, v) => float(1.0).sub(smoothstep(float(lim).sub(tw.mul(0.5)), float(lim).add(tw.mul(0.5)), v));
      const k1 = step(0.5, tgb.x).mul(step(tgb.x, 1.5)).toVar();
      const k2 = step(1.5, tgb.x).mul(step(tgb.x, 2.5)).toVar();
      const k3 = step(2.5, tgb.x).mul(step(tgb.x, 3.5)).toVar();
      const k4 = step(3.5, tgb.x).toVar();
      const alive = tgb.y;
      // plac: koło (baza — kwadrat), mur na obwodzie (kapitol bez muru — pierścień ulicy)
      const padD = mix(rq, max(aq.x, aq.y), k3).toVar();
      const pad = inside(1.0, padD).toVar();
      const wall = pad.sub(inside(0.9, padD)).max(0.0).toVar();
      const concrete = vec3(0.34, 0.33, 0.31);
      // BATERIA: wieża i lufa
      const turret = inside(0.44, rq).toVar();
      const barrel = inside(0.09, aq.y).mul(step(0.0, qt.x)).mul(inside(0.96, qt.x)).toVar();
      const c1 = mix(mix(concrete, vec3(0.17, 0.18, 0.2), turret), vec3(0.07, 0.07, 0.08), barrel);
      const h1 = max(turret.mul(9.0), barrel.mul(5.0));
      // GENERATOR OSŁONY: kopuła z pierścieniami
      const dome = inside(0.7, rq).toVar();
      const ribs = sin(rq.mul(30.0)).mul(0.5).add(0.5);
      const c2 = mix(concrete, vec3(0.4, 0.5, 0.56).mul(ribs.mul(0.22).add(0.85)), dome);
      const h2 = dome.mul(16.0).mul(sqrt(max(float(1.0).sub(rq.div(0.7).mul(rq.div(0.7))), 0.0)));
      // BAZA: cztery lądowiska z żółtym obrysem, hangar w osi
      const lp = length(aq.sub(0.5)).toVar();
      const lpad = inside(0.25, lp).toVar();
      const mark = lpad.sub(inside(0.19, lp)).max(0.0).toVar();
      const hangar = inside(0.82, aq.x).mul(inside(0.11, aq.y)).toVar();
      const c3 = mix(mix(mix(vec3(0.2, 0.215, 0.19), vec3(0.3, 0.3, 0.28), lpad), vec3(0.5, 0.44, 0.16), mark), vec3(0.13, 0.14, 0.13), hangar);
      const h3 = hangar.mul(6.0);
      // KAPITOL: plac z jasnego kamienia, gmach na planie krzyża, kopuła w patynie
      const wing = max(inside(0.6, aq.x).mul(inside(0.15, aq.y)), inside(0.6, aq.y).mul(inside(0.15, aq.x))).toVar();
      const cdome = inside(0.28, rq).toVar();
      const circ = inside(0.8, rq).sub(inside(0.74, rq)).max(0.0);
      const c4 = mix(mix(mix(vec3(0.46, 0.44, 0.4), vec3(0.3, 0.3, 0.29), circ), vec3(0.62, 0.59, 0.52), wing), vec3(0.3, 0.5, 0.45), cdome);
      const h4 = max(wing.mul(10.0), cdome.mul(22.0).mul(sqrt(max(float(1.0).sub(rq.div(0.28).mul(rq.div(0.28))), 0.0))));
      const cT = c1.mul(k1).add(c2.mul(k2)).add(c3.mul(k3)).add(c4.mul(k4)).toVar();
      cT.assign(mix(cT, vec3(0.13, 0.13, 0.13), wall.mul(float(1.0).sub(k4))));
      const hT = max(h1.mul(k1).add(h2.mul(k2)).add(h3.mul(k3)).add(h4.mul(k4)), wall.mul(3.0).mul(float(1.0).sub(k4))).toVar();
      // światła: bateria — lampy muru, generator — kopuła w cyjanie, baza — obrysy lądowisk, kapitol — gmach w bieli
      const lT = wall.mul(0.5).mul(k1).add(dome.mul(0.85).mul(k2)).add(mark.mul(0.8).add(wall.mul(0.35)).mul(k3)).add(wing.mul(0.75).add(pad.mul(0.12)).mul(k4)).toVar();
      const hueT = k1.mul(0.06).add(k2.mul(0.82)).add(k3.mul(0.2)).add(k4.mul(1.0));
      // zniszczona: rumowisko
      cT.assign(mix(cT, vec3(0.1, 0.095, 0.09), float(1.0).sub(alive).mul(0.75)));
      const cov = pad.mul(float(1.0).sub(smoothstep(rT.mul(1.0), rT.mul(2.0), tex))).mul(landK).toVar();
      O.tgt.assign(cov);
      O.tgtC.assign(cT);
      O.heightM.assign(mix(O.heightM, hT.mul(mix(float(0.2), float(1.0), alive)), cov));
      O.light.assign(mix(O.light, lT.mul(alive), cov));
      O.hue.assign(mix(O.hue, hueT, cov));
      O.clear.assign(max(O.clear, cov));
    });
    // granica osłony świeci cyjanem
    O.hue.assign(mix(O.hue, float(0.82), step(O.light, O.ring.mul(0.7)).mul(step(0.01, O.ring))));
    O.light.assign(max(O.light, O.ring.mul(0.7)));
  });
  return O;
}
