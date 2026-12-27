// ============================================================
// DYSK PIERŚCIENI — graf TSL (jeden dla wszystkich planet; wartości i tekstury planety w `material.uniforms`).
//
// Dysk to cienka warstwa materii, nie malowana tafla. Światło liczy się z rozpraszania w tej warstwie: grubość optyczna τ
// z profilu, Słońce pod kątem μ0, oko pod kątem μ. Od strony Słońca jasne są pasma gęste, a od ciemnej strony gęste gasną
// i świecą rzadkie, przez które światło przechodzi. Obie strony, przezroczystość i widok pod ostrym kątem to jeden wzór.
//
// WARSTWY: z bliska dysk rysuje się jako kilka równoległych plastrów wewnątrz grubości warstwy, każdy z równą częścią τ.
// Wzór plastra jest całką po jego głębokości, więc suma plastrów daje dokładnie ten sam obraz co jeden dysk: przejście
// z daleka (plastry zwinięte w jeden) w bliską warstwę nie zmienia jasności ani barwy.
//
// DUŻE LICZBY: `d` to punkt dysku względem rzutu OKA na dysk. Promień liczy się jako r0 (CPU, double) + przyrost, więc przy
// oku profil i ziarno mają dokładność lepszą od metra, choć środek planety jest o 25 tys. km dalej.
// ============================================================
import { przezChmury } from '../olbrzymy/zaslona.js';
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, atan, attribute, clamp, cross, dot, exp, float, fract, length, log, max, min, mix, positionGeometry, pow, select, sign, smoothstep, sqrt, step, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { teksturaObiektu, teksturaZastepcza } from '../tsl/teksturaObiektu.js';
import { ODSUNIECIE_DYSKU } from '../glebiaCial.js';
import { KAFLE, OKRES_SZUMU, SILA, SKRET, SMUGA, SMUGA_K } from '../../game/pierscienie/szum.js';

export { OKRES_SZUMU, KAFLE };

const per = (key, init, type) => uniform(init, type).onObjectUpdate(({ material }) => material.uniforms[key].value);
const v4 = () => new THREE.Vector4(0, 0, 0, 0);

/** Klucze `material.uniforms` dysku. Wektory od zer (pułapka 46). */
export function uniformyDysku() {
  return {
    uDyOko: { value: v4() },        // xy — rzut oka na dysk względem środka planety [m], z — wysokość oka [m], w — |xy|
    uDyZakres: { value: v4() },     // od, dokad [m], promień planety [m], odległość r0 w profilu (0…1)
    uDySlonce: { value: v4() },     // kierunek ku Słońcu w układzie dysku, w — promień kątowy Słońca
    uDySiatka: { value: v4() },     // skala siatki, przesunięcie xy (d = siatka · skala + przesunięcie), strona (−1 za planetą, 1 przed)
    uDyWarstwa: { value: v4() },    // pół grubości [m], liczba plastrów, początek i koniec narastania dysku od oka [m]
    uDyWyglad: { value: v4() },     // jasność, udział światła do przodu, siła ziarna, światło odbite od planety
    uDySzum: { value: v4() },       // rzut oka modulo OKRES_SZUMU [m] (xy), część dysku zostająca przy oku jako mgła, w — 1 warstwa rozłożona, 0 zwinięta w dysk
    uDyLuki: { value: v4() },       // od, dokad pasa z łukami (0…1 w profilu), najmocniejszy łuk (0 — brak łuków)
    dyProfil: { value: null }, dyPyl: { value: null }, dyLuki: { value: null }
  };
}

/** Gdy dysk ustąpił bryłom, zaczyna się dopiero w tej odległości od oka [m]: bliżej nie ma czego rysować, a siatka ma tam dziurę. */
export const BLISKI_BRZEG = Object.freeze([3500, 8000]);

let GRAF = null;
/** Wspólny graf dysku: { vertex, fragment }. `szum` — tekstura 2D powtarzalna (R kłęby, G drobne grudki). */
export function grafDysku(szum) {
  if (GRAF) return GRAF;
  const U = {
    oko: per('uDyOko', v4(), 'vec4'), zakres: per('uDyZakres', v4(), 'vec4'), slonce: per('uDySlonce', v4(), 'vec4'),
    siatka: per('uDySiatka', v4(), 'vec4'), warstwa: per('uDyWarstwa', v4(), 'vec4'), wyglad: per('uDyWyglad', v4(), 'vec4'),
    szum: per('uDySzum', v4(), 'vec4'), luki: per('uDyLuki', v4(), 'vec4')
  };
  const profil = teksturaObiektu('dyProfil', teksturaZastepcza(0, 0, 0, 0), vec2(0.5));
  const pyl = teksturaObiektu('dyPyl', teksturaZastepcza(0, 0, 0, 0), vec2(0.5));
  const lukiT = teksturaObiektu('dyLuki', teksturaZastepcza(0, 0, 0, 0), vec2(0.5));
  const szumT = texture(szum, vec2(0));
  const vD = varyingProperty('vec3', 'vDyskD'), vP = varyingProperty('float', 'vDyskPlaster');

  const vertex = Fn(() => {
    const w = attribute('iPlaster', 'vec2');                       // x — miejsce w grubości −1…1, y — numer od strony Słońca 0…
    const xy = positionGeometry.xy.mul(U.siatka.x).toVar(), z = w.x.mul(U.warstwa.x).toVar();
    vD.assign(vec3(xy.add(U.siatka.yz), z.sub(U.oko.z)));
    vP.assign(w.y);
    return vec3(xy, z);
  })();

  const fragment = Fn(() => {
    const V = vec3(vD).toVar(), d = V.xy.toVar(), C = U.oko.xy;
    const P = C.add(d).toVar(), r = length(P).toVar();
    // r − r0 bez odejmowania dwóch wielkich liczb
    const dr = dot(C, d).mul(2.0).add(dot(d, d)).div(r.add(U.oko.w)).toVar();
    const zas = U.zakres.y.sub(U.zakres.x);
    const u = U.zakres.w.add(dr.div(zas)).toVar();
    const odl = max(length(V), 1.0).toVar(), dir = V.div(odl).toVar(), mu = clamp(abs(dir.z), 2e-5, 1.0).toVar();

    // próbki z pochodnymi przed odrzuceniem i gałęziami (pułapki 15, 29)
    const p = vec4(0).toVar(); p.assign(profil.sample(vec2(u, 0.5)));
    const brud = float(0).toVar(); brud.assign(pyl.sample(vec2(u, 0.5)).x);
    // ZIARNO: nieruchomy szum rozciągnięty wzdłuż toru (próbki przesunięte po stycznej), jak smugi skupisk lodu
    const T = vec2(P.y.negate(), P.x).div(max(r, 1.0)).toVar();
    const T2 = T.mul(0.94).add(P.div(max(r, 1.0)).mul(0.34)).toVar();   // skupiska w pierścieniu A skręcone ~20° od toru
    const m0 = U.szum.xy.add(d).toVar();
    const kafel = (v, [a, b]) => vec2(v.x.mul(a).add(v.y.mul(b)), v.y.mul(a).sub(v.x.mul(b))).div(OKRES_SZUMU);
    // próbki rozsunięte po stycznej [m] robią smugę
    const smuga = (K, krok, kier) => {
      let s = float(0.0);
      for (const k of SMUGA_K) s = s.add(szumT.sample(kafel(m0.add(kier.mul(k * krok)), K)).x);
      return s.div(SMUGA_K.length);
    };
    const z0 = float(0).toVar(), z1 = float(0).toVar(), z2 = float(0).toVar();
    z0.assign(smuga(KAFLE[0], SMUGA[0], T)); z1.assign(smuga(KAFLE[1], SMUGA[1], T2)); 
    // każdy plaster ma własne ziarno, więc przy ruchu oka widać głębokość warstwy, a nie jedną powierzchnię
    const zwarty = U.szum.w, mk = m0.add(vec2(SKRET[0], SKRET[1]).mul(z1.sub(0.5))).toVar(), m2 = mk.add(vec2(1711.0, 2903.0).mul(vP).mul(zwarty)).toVar(), zk = float(0).toVar();
    z2.assign(szumT.sample(kafel(m2, KAFLE[2])).y); zk.assign(szumT.sample(kafel(mk, KAFLE[2])).x.add(szumT.sample(kafel(m0, KAFLE[3])).x).mul(0.5).sub(0.5).mul(1.4).add(0.5));
    // skala, której kafel ma na ekranie już tylko kilka pikseli, gaśnie do średniej: inaczej powtórzenia układają się w kratkę
    const naEkranie = (K, od = 16, dokad = 64) => smoothstep(od, dokad, mu.mul(1544 * OKRES_SZUMU / Math.hypot(...K)).div(odl));
    const w1 = naEkranie(KAFLE[1]).toVar(), w2 = naEkranie(KAFLE[2], 18, 60).toVar();
    z0.assign(mix(0.5, z0, naEkranie(KAFLE[0]))); z1.assign(mix(0.5, z1, w1));
    // RZEŹBA: skupiska wystają z warstwy, więc od strony Słońca są jaśniejsze, a za sobą rzucają cień
    const ku = U.slonce.xy.div(max(length(U.slonce.xy), 1e-3)).toVar();
    const r1 = float(0).toVar(), r2 = float(0).toVar();
    r1.assign(z1.sub(szumT.sample(kafel(m0.add(ku.mul(420.0)), KAFLE[1])).x));
    r2.assign(z2.sub(szumT.sample(kafel(m2.add(ku.mul(24.0)), KAFLE[2])).y));
    z2.assign(mix(0.29, z2, w2)); zk.assign(mix(0.5, zk, w2)); r1.mulAssign(w1); r2.mulAssign(w2);

    Discard(u.lessThan(0.0).or(u.greaterThan(1.0)));

    // planeta: zasłonięcie i podział „za / przed” liczone wprost (bufor głębi ma tu krok wielu kilometrów)
    const R = U.zakres.z, oko = vec3(C, U.oko.z).div(R).toVar(), ta = dot(oko, dir).negate().toVar();
    const b2 = dot(oko, oko).sub(ta.mul(ta)).toVar(), przed = odl.div(R).lessThan(ta);
    Discard(select(przed, U.siatka.w.lessThan(0.0), U.siatka.w.greaterThan(0.0)));
    Discard(przed.not().and(b2.lessThan(1.0)).and(ta.greaterThan(0.0)));

    const krycie = clamp(p.w, 0.0, 0.996).toVar();
    const ziarno = z0.sub(0.5).mul(SILA[0]).add(z1.sub(0.5).mul(SILA[1])).add(zk.sub(0.5).mul(SILA[2]));
    // PRZEŚWITY: przy warstwie plaster to rozsypane grudki, między nimi widać głębsze, ciemniejsze plastry
    const dziury = mix(1.0, clamp(z2.sub(0.07).mul(4.6), 0.02, 3.4), w2.mul(zwarty));
    // rzadkie i gęste pasma mają mniej grudek niż średnie (tam, gdzie τ ≈ 1, skupiska widać najmocniej)
    const grud = float(1.0).sub(brud);
    const tau = log(float(1.0).sub(krycie)).negate().mul(exp(ziarno.mul(grud))).toVar();
    // ŁUKI (Neptun): w wąskim pasie promieni tau rośnie w kilku odcinkach obwodu. Bez łuków siła to 0 i próbki nie ma.
    If(U.luki.z.greaterThan(0.0).and(u.greaterThan(U.luki.x)).and(u.lessThan(U.luki.y)), () => {
      tau.mulAssign(lukiT.sample(vec2(fract(atan(P.y, P.x).div(2 * Math.PI)), 0.5)).level(0).x.mul(U.luki.z).add(1.0));
    });
    Discard(tau.lessThan(1e-5));

    // przy oku dysk oddaje miejsce bryłom; narasta z odległością, więc nic nie wyskakuje
    // (zostaje rzadka mgła lodowa); plaster mijający oko gaśnie, żeby nie przeciąć kadru
    const blisko = mix(U.szum.z, 1.0, smoothstep(U.warstwa.z, U.warstwa.w, odl)).mul(smoothstep(mix(BLISKI_BRZEG[0], 60.0, U.szum.z), mix(BLISKI_BRZEG[1], 1600.0, U.szum.z), odl)).mul(mix(1.0, smoothstep(8.0, 260.0, abs(V.z)), step(1.5, U.warstwa.y))).toVar();
    const N = max(U.warstwa.y, 1.0), tk = tau.div(N).mul(blisko).mul(dziury).toVar();
    const mu0 = clamp(abs(U.slonce.z), 0.012, 1.0).toVar();
    const alfa = float(1.0).sub(exp(tk.div(mu).negate())).toVar();

    // Słońce dochodzi do plastra przez plastry nad nim
    const E = exp(tau.mul(vP.div(N)).div(mu0).negate()).toVar();
    // oko po tej samej stronie plastra co Słońce? (plaster widziany z góry: promień idzie w dół)
    const swiatlo = step(0.0, dir.z.mul(U.slonce.z).negate());
    const a = tk.div(mu0).toVar(), b = tk.div(mu).toVar();
    // pod bardzo ostrym kątem widać tylko oświetlone czubki brył, nie białą taflę
    const odbite = mu0.div(max(mu, 0.24).add(mu0)).mul(float(1.0).sub(exp(a.add(b).negate())));
    const roz = abs(a.sub(b)).toVar();
    const przeszle = b.mul(exp(min(a, b).negate())).mul(select(roz.lessThan(1e-3), float(1.0), float(1.0).sub(exp(roz.negate())).div(max(roz, 1e-3))));
    // lód: najjaśniej ze Słońcem za plecami; pył: najjaśniej pod Słońce
    const c = dot(dir, U.slonce.xyz).toVar(), tyl = float(1.0).sub(c).mul(0.5).toVar();
    const fazaL = float(0.62).add(tyl.mul(tyl).mul(0.62)).add(exp(c.add(1.0).mul(-34.0)).mul(0.34));
    const g = 0.78, fazaP = float((1 - g * g) * 0.42).div(pow(max(float(1 + g * g).sub(c.mul(2 * g)), 1e-3), 1.5)).add(0.12);
    const udzialP = clamp(brud.add(U.wyglad.y.mul(0.35)), 0.0, 1.0);
    const faza = mix(fazaL, fazaP, udzialP);
    // światło rozproszone wiele razy: nie zależy od głębokości plastra, więc suma plastrów zostaje zgodna z jednym dyskiem
    const gest = tau.div(tau.add(1.0));
    const wielo = mix(mu0.mul(gest).mul(0.5).div(tau.mul(tau).mul(0.9).add(1.0)), mu0.mul(gest).mul(0.5), swiatlo).mul(alfa).mul(mix(1.0, E.mul(0.75).add(0.25), zwarty));
    const rzezba = clamp(r1.mul(1.9).add(r2.mul(1.8)).add(z2.sub(0.29).mul(0.9)).add(zk.sub(0.5).mul(1.3)).add(z1.sub(0.5).mul(0.9)).add(z0.sub(0.5).mul(0.55)).mul(gest).mul(U.wyglad.z).add(1.0), 0.25, 1.9);
    const slon = mix(przeszle, odbite, swiatlo).mul(E).mul(faza).add(wielo).mul(mix(1.0, rzezba, swiatlo.mul(0.75).add(0.25))).toVar();

    // CIEŃ PLANETY: walec z półcieniem od wielkości tarczy Słońca i powietrza przy brzegu
    const Pr = vec3(P, 0.0).div(R).toVar(), s = dot(Pr, U.slonce.xyz).toVar();
    const q = sqrt(max(dot(Pr, Pr).sub(s.mul(s)), 0.0)), pol = s.abs().mul(U.slonce.w).add(0.006);
    const wSloncu = select(s.greaterThan(0.0), float(1.0), smoothstep(float(1.0).sub(pol), pol.add(1.0), q)).toVar();
    // światło odbite od dziennej półkuli planety, w cieniu jedyne
    const rr = max(dot(Pr, Pr), 1.0), dzien = clamp(s.div(sqrt(rr)).mul(0.5).add(0.5), 0.0, 1.0);
    const odPlanety = vec3(1.0, 0.9, 0.7).mul(dzien.mul(dzien).div(rr).mul(U.wyglad.w).mul(alfa));
    // w cieniu planety zostaje ślad światła gwiazd i księżyców, żeby pierścień nie urywał się w czerni
    const kolor = p.xyz.mul(vec3(1.0, 0.985, 0.955).mul(slon.mul(wSloncu)).add(odPlanety).add(vec3(0.0035, 0.0038, 0.0045).mul(alfa))).mul(U.wyglad.x);
    // z wnętrza atmosfery olbrzyma pierścienie widać tylko tam, gdzie przepuszczają chmury
    return vec4(clamp(kolor, 0.0, 4.0), alfa).mul(przezChmury());
  })();
  GRAF = { vertex, fragment };
  return GRAF;
}

/** Lekki materiał na wspólnym grafie: barwa już pomnożona przez krycie, więc mieszanie (1, 1 − α). */
export function materialDysku(szum, uniforms) {
  const g = grafDysku(szum), m = new THREE.NodeMaterial();
  m.name = 'PierscienieDysk';
  m.positionNode = g.vertex; m.fragmentNode = g.fragment;
  m.uniforms = uniforms;
  m.transparent = true; m.depthWrite = false; m.depthTest = true; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.lights = false; m.fog = false;
  // Co zasłania planeta, odrzuca shader. Z daleka dysk i kula mają prawie tę samą głębię i kula przebijała ciemnymi kropkami. Przesunięcie
  // jest to samo w obu połówkach, bo three nie rozróżnia po nim pipeline'ów.
  m.polygonOffset = true; m.polygonOffsetUnits = -ODSUNIECIE_DYSKU;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return m;
}

/**
 * CIEŃ PIERŚCIENI NA PLANECIE — hak `surface` dla `registerPlanetFlowKind` (planet3d.assets.tsl.js). Kula ma biegun +Y w osi
 * pierścieni. Zwraca `sunVis`: ile Słońca zostaje po przejściu przez dysk (także dla mgiełki). Klucze: `KLUCZE_CIENIA`,
 * tekstura `pierscienTexture` (profil dysku).
 */
export const KLUCZE_CIENIA = Object.freeze({ uPierscien: 'vec4' });      // od, dokad [R], promień kątowy Słońca, siła
export function uniformyCienia() { return { uPierscien: { value: v4() }, pierscienTexture: { value: null } }; }
/** `tex` — węzeł profilu dysku; bez niego tekstura obiektu (materiał kuli). Obliczenia obiektu nie mają, więc podają swój. */
export function hakCieniaPierscieni(tex = null) {
  tex ??= teksturaObiektu('pierscienTexture', teksturaZastepcza(0, 0, 0, 0), vec2(0.5));
  return ({ U, local, sunLocal, dayTex }) => {
    const p = vec3(local), s = vec3(0).toVar(); s.assign(sunLocal);
    const wid = float(1.0).toVar(), t = p.y.negate().div(select(abs(s.y).lessThan(1e-4), float(1e-4), s.y)).toVar();
    If(t.greaterThan(0.0), () => {
      const h = p.add(s.mul(t)), r = length(h.xz).toVar(), zas = U.uPierscien.y.sub(U.uPierscien.x);
      const q = r.sub(U.uPierscien.x).div(zas).toVar();
      // półcień: tarcza Słońca rozmywa pasma tym mocniej, im dalej dysk od punktu
      const rozm = t.mul(U.uPierscien.z).mul(2.0).div(max(abs(s.y), 0.15)).div(zas).mul(8192.0);
      const poziom = clamp(log(max(rozm, 1.0)).mul(1.442695), 0.0, 9.0);
      const tau = log(float(1.0).sub(clamp(tex.sample(vec2(q, 0.5)).level(poziom).w, 0.0, 0.996))).negate();
      const w = exp(tau.div(max(abs(s.y), 0.05)).negate());
      wid.assign(mix(1.0, w, step(0.0, q).mul(step(q, 1.0)).mul(U.uPierscien.w)));
    });
    // BLASK PIERŚCIENI: oświetlona strona dysku świeci na półkulę nad sobą, także w nocy. Przy północy dysk nad głową stoi
    // w cieniu planety, więc tam blask słabnie; na równiku dysk jest widziany z boku i nie świeci wcale.
    const nad = clamp(p.y.mul(sign(s.y)), 0.0, 1.0).toVar(), poziom = max(length(s.xz).mul(length(p.xz)), 1e-3);
    const doNocy = clamp(dot(p.xz, s.xz).div(poziom).mul(0.5).add(0.5), 0.0, 1.0);
    const blask = nad.mul(float(1.0).sub(nad.mul(nad).mul(0.55))).mul(doNocy.mul(0.8).add(0.2)).mul(U.uPierscien.w).mul(0.17);
    return { sunVis: wid, emit: vec4(dayTex).rgb.mul(vec3(1.0, 0.9, 0.74)).mul(blask) };
  };
}
