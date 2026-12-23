// Plan miast na gruncie zajechanej Ziemi (TSL). Czyta tablicę z `oknoPlanu` (`src/game/planeta21/ziemiaMiasta.js`) i liczy te same
// wzory co rozstawienie brył: dzielnica, kwartał, ulica, pas skoszony przez maszyny. Zmiana wzoru w jednym miejscu wymaga
// tej samej w drugim (test `ziemiaMiasta`).
import { DataTexture, FloatType, NearestFilter, RGBAFormat, Vector2, Vector4 } from 'three/webgpu';
import { Fn, If, abs, atan, clamp, dot, float, floor, fract, int, ivec2, length, max, min, mix, sin, smoothstep, sqrt, step, texture, textureLoad, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { barwaNocy } from './swiatlaNocy.js';
import { ALEJA, DZIELNICA, FALE, OKNO, POKOS, REJON, RZEKI, ULICA } from '../../../game/planeta21/ziemiaMiasta.js';

const D = DZIELNICA, DR = DZIELNICA * REJON;
/** Hasz 0…1 z trzech liczb całkowitych, bit w bit jak `los` w planie. */
export const los = (a, b, c) => {
  const u = x => uint(int(x)), h = u(a).mul(uint(374761393)).bitXor(u(b).mul(uint(668265263))).bitXor(u(c).mul(uint(1274126177))).toVar();
  h.assign(h.bitXor(h.shiftRight(uint(13))).mul(uint(1274126177)));
  return float(h.bitXor(h.shiftRight(uint(16)))).div(4294967296);
};

export function utworzPlanTSL(plan) {
  const { szer, wys } = plan.wymiarOkna, R = plan.R, dane = new Float32Array(szer * wys * 4);
  const tablica = new DataTexture(dane, szer, wys, RGBAFormat, FloatType);
  tablica.magFilter = tablica.minFilter = NearestFilter;
  // kot: kamera względem kotwicy (λ · R, φ · R) i ułamki numerów pasa i rejonu; oko: sinus i kosinus szerokości, promień podstawy, czas pracy maszyn.
  // fazy: fale wygięcia planu w kotwicy; odn: przesunięcie planu w kotwicy; rzeki: fazy dwóch fal, kotwica w odstępach koryt (ułamek i numer).
  const u = { kot: uniform(new Vector4()), oko: uniform(new Vector4()), jest: uniform(0), fazy: uniform(new Vector4()), odn: uniform(new Vector2()), rzeki: uniform(new Vector4()) };
  const wez = (x, y) => textureLoad(tablica, ivec2(int(x), int(y)), int(0));
  let kLon = NaN, kLat = NaN, kI = NaN, kJ = NaN, kPlan = 0;

  /** Punkt sceny `lok` (osie E, N, Z pod kamerą) → metry planu względem kotwicy. */
  const naPlan = lok => {
    const s = u.oko.x, c = u.oko.y, Rz = lok.z.add(u.oko.z).toVar(), X = Rz.mul(c).sub(lok.y.mul(s)).toVar(), e2 = lok.x.mul(lok.x);
    const q = e2.div(sqrt(X.mul(X).add(e2)).add(X)).toVar();
    return vec2(atan(lok.x.div(X)).mul(R).add(u.kot.x), atan(lok.y.sub(q.mul(s)).div(Rz.add(q.mul(c)))).mul(R).add(u.kot.y)).toVar();
  };
  /** Punkt ziemi względem kotwicy → punkt planu względem kotwicy (wygięcie `FALE`). */
  const wygnij = P => {
    const w = vec2(P).sub(u.odn).toVar();
    FALE.forEach(([os, arg, a, n], i) => { const f = sin((arg ? P.y : P.x).mul(n / R).add([u.fazy.x, u.fazy.y, u.fazy.z, u.fazy.w][i])).mul(a); (os ? w.y : w.x).addAssign(f); });
    return w;
  };
  /** Dzielnica pod punktem planu: { e, n, uv (metry wzdłuż ulic), t0, t1, t2 }. */
  function dzielnica(P) {
    const r = floor(P.y.div(D).add(u.kot.z)).toVar();
    r.subAssign(step(P.y, wez(0, r).z.sub(1e-3))); r.addAssign(step(wez(0, r.add(1)).z, P.y));
    r.assign(clamp(r, 0, OKNO.bok - 2));
    const row = wez(0, r).toVar(), x = P.x.mul(row.x).add(row.y).toVar(), k = floor(x).toVar(), kol = q => q.mul(OKNO.naDzielnice).add(1);
    k.assign(clamp(k, 1, OKNO.bok - 2));
    k.subAssign(step(x, wez(kol(k), r).x.sub(1e-6))); k.addAssign(step(wez(kol(k.add(1)), r).x, x));
    const t0 = wez(kol(k), r).toVar(), t1 = wez(kol(k).add(1), r).toVar(), t2 = wez(kol(k).add(2), r).toVar();
    const e = x.sub(t0.y).mul(row.w).toVar(), n = P.y.sub(t0.z).toVar();
    return { e, n, uv: vec2(e.mul(t1.z).add(n.mul(t1.w)), n.mul(t1.z).sub(e.mul(t1.w))).toVar(), t0, t1, t2 };
  }
  /**
   * Pole żniwne pod punktem planu: vec4(s, t, skoszone 0/1, numer pasa), w = −1 poza polem. `przed` — o ile metrów czoło jest
   * dalej niż na gruncie: ramiona zrywają górę budynku, zanim lemiesz dojdzie do jego podstawy.
   */
  function pokos(P, przed = float(0)) {
    const r = clamp(floor(P.y.div(DR).add(u.kot.w)), 0, OKNO.rejony - 1).toVar(), row = wez(0, r.add(OKNO.bok)).toVar();
    const k = clamp(floor(P.x.mul(row.x).add(row.y)), 0, OKNO.rejony - 1).toVar(), kol = k.mul(OKNO.naPole).add(1).toVar(), y = r.add(OKNO.bok);
    const f0 = wez(kol, y).toVar(), f2 = wez(kol.add(2), y).toVar(), wynik = vec4(0, 0, 0, -1).toVar();
    If(f2.w.greaterThan(0.5), () => {
      const f1 = wez(kol.add(1), y).toVar(), e = P.x.sub(f0.x).mul(f0.z).toVar(), n = P.y.sub(f0.y).toVar();
      const s = e.mul(f1.x).add(n.mul(f1.y)).add(f0.w.mul(0.5)).toVar(), t = n.mul(f1.x).sub(e.mul(f1.y)).add(f1.z.mul(POKOS.szer * 0.5)).toVar();
      const nr = floor(t.div(POKOS.szer)).toVar();
      If(s.greaterThan(0).and(s.lessThan(f0.w)).and(nr.greaterThanEqual(0)).and(nr.lessThan(f1.z)), () => {
        const m = nr.sub(f2.x), czolo = min(f0.w, f2.z.sub(m.mul(POKOS.odstep)).add(u.oko.w.mul(POKOS.predkosc)).add(przed));
        const jest = nr.lessThan(f2.x).or(m.lessThan(f2.y).and(s.lessThan(czolo)));
        wynik.assign(vec4(s, t, jest.select(1, 0), nr));
      });
    });
    return wynik;
  }
  /** Odległość punktu planu od osi najbliższego wyschniętego koryta [m] (`odRzeki` w planie). */
  function odRzeki(w) {
    const y = w.y.div(RZEKI.co).add(u.rzeki.z).toVar(), m0 = floor(y.add(0.5)).toVar(), d = float(1e6).toVar();
    for (let i = -1; i <= 1; i++) {
      const m = m0.add(i), nr = m.add(u.rzeki.w);
      const s = RZEKI.fale.reduce((q, [a, n, f], k) => q.add(sin(w.x.mul(n / R).add(k ? u.rzeki.y : u.rzeki.x).add(fract(nr.mul(f / (2 * Math.PI))).mul(2 * Math.PI))).mul(a)), m.mul(RZEKI.co));
      d.assign(min(d, abs(y.mul(RZEKI.co).sub(s))));
    }
    return d;
  }
  /** Kwartał pod punktem (u, v) dzielnicy: { f — metry od środka, pol — połowa zabudowy, jest — 0/1, id }. */
  function kwartal(d) {
    const b = d.t2.xy, id = floor(d.uv.div(b)).toVar(), sr = id.add(0.5).mul(b).toVar(), f = d.uv.sub(sr).toVar(), pol = b.sub(ULICA).mul(0.5).toVar();
    const c = d.t1.z, s = d.t1.w, ac = abs(c), as = abs(s), e = sr.x.mul(c).sub(sr.y.mul(s)), n = sr.x.mul(s).add(sr.y.mul(c));
    const miesci = abs(e).add(ac.mul(b.x).add(as.mul(b.y)).mul(0.5)).lessThanEqual(d.t1.x.sub(ALEJA / 2)).and(abs(n).add(as.mul(b.x).add(ac.mul(b.y)).mul(0.5)).lessThanEqual(d.t1.y.sub(ALEJA / 2)));
    const g = floor(id.div(4)), z = d.t2.w, p = los(g.x, g.y, z.add(7)).mul(0.6).add(los(id.x, id.y, z).mul(0.4));
    return { f, pol, id, miesci: miesci.select(1, 0).toVar(), jest: p.lessThan(d.t0.w).select(1, 0).toVar() };
  }

  /** Kotwica stoi w miejscu, dopóki kamera nie zmieni dzielnicy; tablica przelicza się tylko wtedy. */
  function ustaw(lon, lat, baza, czas) {
    const j = Math.floor(lat * R / D), i = Math.floor(lon / (2 * Math.PI) * plan.ile(j));
    if (i !== kI || j !== kJ) {
      kI = i; kJ = j; kLon = lon; kLat = lat;
      plan.oknoPlanu(lon, lat, dane);
      const kp = plan.naPlan(lon, lat), T2 = 2 * Math.PI, faza = i => { const [, arg, , n, f] = FALE[i], x = n * (arg ? lat : lon) + f; return x - T2 * Math.floor(x / T2); };
      u.fazy.value.set(faza(0), faza(1), faza(2), faza(3)); u.odn.value.set((kp.lon - lon) * R, (kp.lat - lat) * R);
      kPlan = kp.lat;
      const yr = kp.lat * R / RZEKI.co, m0 = Math.floor(yr), fr = i => { const x = RZEKI.fale[i][1] * kp.lon; return x - T2 * Math.floor(x / T2); };
      u.rzeki.value.set(fr(0), fr(1), yr - m0, m0);
      tablica.needsUpdate = true;
    }
    let dl = lon - kLon; dl -= 2 * Math.PI * Math.round(dl / (2 * Math.PI));
    const y = kPlan * R / D, yr = kLat * R / DR;
    u.kot.value.set(dl * R, (lat - kLat) * R, y - Math.floor(y) + OKNO.bok / 2, yr - Math.floor(yr) + OKNO.rejony / 2);
    u.oko.value.set(Math.sin(lat), Math.cos(lat), R + baza, czas);
    u.jest.value = 1;
  }
  return { u, naPlan, wygnij, odRzeki, dzielnica, pokos, kwartal, ustaw, tablica, wyczysc() { kI = kJ = NaN; u.jest.value = 0; } };
}

const linia = (x, pol, px) => smoothstep(pol.add(px), max(0, pol.sub(px)), abs(x));
/**
 * Barwa i światło gruntu w mieście, przed oświetleniem terenu. `T` — `utworzPlanTSL`, `szum` — tekstura szumu brył (cztery skale),
 * `cien(lok)` — cień brył 0…1, `swiatla` — lampy maszyn (`swiatlaNocy.js`). Zwraca hak `gleba` dla `krajobraz` (`dema/planeta-seamless/planeta.js`).
 */
export function gruntMiasta(T, szum, cien, swiatla) {
  return ({ lok, barwa, wysokosc, u }) => {
    const wynik = vec3(barwa).toVar(), slonce = float(1).toVar(), niebo = float(1).toVar(), kon = float(1).toVar(), swiatlaMapy = float(1).toVar(), ulice = vec2(0).toVar();
    const d = length(lok.sub(vec3(0, 0, u.wys))).toVar();
    If(T.u.jest.greaterThan(0.5).and(d.lessThan(50000)).and(wysokosc.greaterThan(6)), () => {
      const P = T.naPlan(lok), px = max(d.mul(0.0009), 0.02).toVar();
      const W = T.wygnij(P), q = T.dzielnica(W), rodzaj = floor(q.t2.z).toVar();
      If(rodzaj.greaterThan(0.5), () => {
        const k = T.kwartal(q), m = T.pokos(P).toVar(), rz = T.odRzeki(W).toVar();
        // Kwartału, którego środek leży w korycie albo na nabrzeżu, nie ma także w bryłach.
        k.jest.mulAssign(step(RZEKI.pol + RZEKI.brzeg, T.odRzeki(W.sub(vec2(k.f.x.mul(q.t1.z).sub(k.f.y.mul(q.t1.w)).div(T.u.oko.y), k.f.x.mul(q.t1.w).add(k.f.y.mul(q.t1.z)))))));
        const n1 = texture(szum, P.div(613)).toVar(), n2 = texture(szum, q.uv.div(37)).toVar(), n3 = texture(szum, q.uv.div(5.3)).toVar();
        const blisko = smoothstep(9, 1.4, px).toVar(), bardzo = smoothstep(0.5, 0.06, px).toVar();
        const w = k.pol.sub(abs(k.f)).toVar(), wew = min(w.x, w.y).toVar();                      // > 0: wewnątrz kwartału
        const brzeg = min(q.t1.x.sub(abs(q.e)), q.t1.y.sub(abs(q.n))).toVar();                    // od granicy dzielnicy
        const aleja = smoothstep(ALEJA / 2 - 3, ALEJA / 2 - 4.5, brzeg).toVar();
        const zabud = k.jest.mul(k.miesci).toVar(), naParceli = smoothstep(px.negate(), px, wew).mul(k.miesci).toVar();
        const ulica = max(aleja, float(1).sub(naParceli).mul(k.miesci)).toVar();
        // Pył leży płatami, na środku jezdni cieńszy, pod krawężnikiem i na pustych parcelach gruby.
        const pyl = smoothstep(0.34, 0.66, n1.r.mul(0.5).add(n2.g.mul(0.3)).add(n3.b.mul(0.2)).add(float(1).sub(q.t0.w).mul(0.22))).toVar();
        const asfalt = vec3(0.105, 0.102, 0.1).mul(n2.a.mul(0.5).add(n3.g.mul(0.5)).add(0.5)).toVar();
        const osU = min(abs(abs(k.f.x).sub(q.t2.x.mul(0.5))), abs(abs(k.f.y).sub(q.t2.y.mul(0.5)))).toVar();
        const pasy = linia(osU, float(0.16), px).mul(step(0.45, fract(k.f.x.add(k.f.y).div(9)))).mul(0.6).mul(bardzo);
        asfalt.assign(mix(asfalt, vec3(0.42, 0.4, 0.36), pasy));
        // Pęknięcia: wąska warstwica szumu.
        const rysa = linia(n2.b.sub(0.5), float(0.012), px.mul(0.03)).mul(bardzo);
        asfalt.mulAssign(float(1).sub(rysa.mul(0.6)));
        const chodnik = smoothstep(4.6, 4.2, wew).mul(naParceli).toVar(), plytki = max(linia(fract(k.f.x.div(2.4)).sub(0.5), float(0.02), px.mul(0.4)), linia(fract(k.f.y.div(2.4)).sub(0.5), float(0.02), px.mul(0.4))).mul(bardzo);
        const beton = vec3(0.3, 0.283, 0.25).mul(n2.r.mul(0.5).add(n3.a.mul(0.4)).add(0.55)).mul(float(1).sub(plytki.mul(0.35))).toVar();
        const kraw = linia(wew.add(0.1), float(0.28), px).mul(k.miesci).mul(blisko);
        // Podwórza i parcele: gruz, cegła i pył w jednej masie.
        const ziarno = n3.r.sub(0.5).mul(0.42).add(n2.b.sub(0.5).mul(0.5)).mul(blisko.mul(0.7).add(0.3));
        // Podwórza i parcele z daleka: kępy gruzu, doły piwnic i zbite płyty w plamach po kilkanaście metrów.
        const n4 = texture(szum, q.uv.div(97)).toVar(), kepy = smoothstep(0.5, 0.64, n4.r.mul(0.6).add(n2.a.mul(0.4))), doly = smoothstep(0.4, 0.28, n4.b.mul(0.65).add(n2.g.mul(0.35)));
        const podworze = mix(vec3(0.17, 0.147, 0.12), vec3(0.225, 0.2, 0.168), n1.a).mul(ziarno.add(1)).toVar();
        podworze.assign(mix(podworze, vec3(0.32, 0.295, 0.255).mul(n3.g.mul(0.4).add(0.8)), kepy.mul(0.65)));
        podworze.mulAssign(float(1).sub(doly.mul(0.5)));
        const miasto = mix(podworze, beton, chodnik).toVar();
        miasto.assign(mix(miasto, asfalt, ulica));
        miasto.assign(mix(miasto, vec3(0.36, 0.34, 0.3), kraw.mul(float(1).sub(ulica).mul(0.6).add(0.3))));
        const pusty = max(float(1).sub(zabud).mul(naParceli).mul(0.72), float(1).sub(k.miesci).mul(0.45)).toVar();
        const nawiane = clamp(mix(mix(pyl.mul(0.34).add(0.04), smoothstep(0.35, 0.95, pyl).mul(0.62), ulica), pyl.mul(0.5).add(0.5), pusty), 0, 0.95).toVar();
        // Okno planu sięga 54 km: wcześniej miasto oddaje grunt mapie z orbity.
        const sila = smoothstep(0.02, 0.2, q.t0.w).mul(step(rodzaj, 1.5)).mul(smoothstep(49000, 27000, d)).toVar();
        // Daleki plan bez brył: ciemniejsze kwartały o własnym odcieniu, jaśniejsze dachy.
        const zdala = smoothstep(9000, 14000, d).toVar(), ton = los(k.id.x, k.id.y, q.t2.w.add(3)).toVar();
        const proxy = vec3(0.2, 0.182, 0.16).mul(ton.mul(0.6).add(0.72)).mul(mix(1, 0.78, fract(q.t2.z).mul(2)));
        miasto.assign(mix(miasto, proxy, zdala.mul(zabud).mul(naParceli)));
        kon.assign(mix(1, mix(1, 0.55, zabud.mul(naParceli)).mul(mix(1, smoothstep(-16, 5, wew.negate()).mul(0.28).add(0.72), zabud)), sila.mul(zdala.oneMinus())));
        wynik.assign(mix(barwa, mix(miasto, barwa.mul(n2.g.mul(0.2).add(0.86)), nawiane), sila));
        // Nocą światło mapy idzie na jezdnie (`gruntZOrbity.js`): x — ile świeci to miejsce, y — czy plan ulic tu obowiązuje.
        ulice.assign(vec2(max(ulica.mul(0.5), aleja.mul(1.3)).mul(n2.r.mul(0.8).add(n1.g.mul(0.6)).add(0.3)).mul(los(q.t2.w, 3, 11).mul(1.5).add(0.25)), smoothstep(0.02, 0.2, q.t0.w).mul(step(rodzaj, 1.5)).mul(smoothstep(48000, 38000, d))));
        niebo.assign(kon);

        // ── Plac zakładu stałego: płyty, plamy oleju i jezdnie robotów między modułami ──
        If(rodzaj.greaterThan(1.5).and(max(abs(q.uv.x), abs(q.uv.y)).lessThan(430)), () => {
          const g = min(float(430).sub(abs(q.uv.x)), float(430).sub(abs(q.uv.y))).add(n1.g.sub(0.5).mul(60)).toVar(), plac = smoothstep(18, 34, g).toVar();
          const nrP = vec2(floor(q.uv.div(18))).toVar(), sz = fract(q.uv.div(18)).toVar(), brz = min(min(sz.x, sz.x.oneMinus()), min(sz.y, sz.y.oneMinus())).mul(18).toVar();
          const plytaB = vec3(0.215, 0.203, 0.182).mul(los(nrP.x, nrP.y, 5).mul(0.24).add(0.86)).mul(n2.r.mul(0.4).add(0.8)).toVar();
          plytaB.mulAssign(float(1).sub(linia(brz, float(0.16), px).mul(0.4).mul(smoothstep(4, 1, px))));
          plytaB.assign(mix(plytaB, vec3(0.055, 0.05, 0.046), smoothstep(0.62, 0.74, n2.b.mul(0.6).add(n1.b.mul(0.4))).mul(0.6)));
          const jezd = smoothstep(26, 23, abs(q.uv.y)).toVar();
          plytaB.assign(mix(plytaB, vec3(0.088, 0.085, 0.082).mul(n3.r.mul(0.4).add(0.8)), jezd.mul(0.85)));
          plytaB.assign(mix(plytaB, vec3(0.5, 0.31, 0.04), linia(abs(q.uv.y).sub(24.5), float(0.35), px).mul(step(0.35, fract(q.uv.x.div(8)))).mul(0.8)));
          wynik.assign(mix(wynik, mix(plytaB, barwa.mul(0.9), pyl.mul(0.4)), plac.mul(smoothstep(49000, 27000, d))));
          niebo.assign(mix(niebo, 1, plac));
        });

        // ── Wyschnięte koryto: osad w pasach nurtu, ciemniejsze dno, nabrzeże ──
        If(rz.lessThan(RZEKI.pol + 90), () => {
          const kreta = rz.add(n1.g.sub(0.5).mul(46)).add(n2.b.sub(0.5).mul(9)).toVar(), dno = smoothstep(RZEKI.pol, RZEKI.pol - 26, kreta).toVar();
          const nurt = sin(kreta.div(11).add(n1.b.mul(7))).mul(0.5).add(0.5), osad = mix(vec3(0.33, 0.29, 0.232), vec3(0.2, 0.172, 0.142), smoothstep(110, 10, kreta).mul(0.75).add(nurt.mul(0.18)));
          const mur = smoothstep(9, 3, abs(rz.sub(RZEKI.pol + 8))).mul(blisko).mul(0.7);
          wynik.assign(mix(wynik, osad.mul(n2.r.mul(0.35).add(0.8)), dno.mul(sila)));
          wynik.assign(mix(wynik, vec3(0.36, 0.34, 0.3), mur.mul(sila)));
          niebo.assign(mix(niebo, smoothstep(RZEKI.pol, RZEKI.pol - 60, kreta).mul(0.25).add(0.75), dno));
        });

        // ── Pokos: zgarnięty grunt, fundamenty i odciski gąsienic ──
        If(m.w.greaterThanEqual(0).and(m.z.greaterThan(0.5)), () => {
          const y = m.y.sub(m.w.add(0.5).mul(POKOS.szer)).toVar(), pol = float(POKOS.szer / 2), szev = pol.sub(abs(y)).toVar();
          const czysty = mix(vec3(0.225, 0.183, 0.14), vec3(0.31, 0.26, 0.2), smoothstep(0.32, 0.68, n1.r)).mul(n2.r.mul(0.42).add(n2.b.mul(0.2)).add(n3.g.mul(0.22)).add(0.6)).mul(fract(m.w.mul(0.5)).mul(0.24).add(0.88)).toVar();
          // Bruzdy lemiesza wzdłuż pasa i wał na szwie dwóch pasów.
          const bruzda = sin(y.mul(1.57).add(n2.g.mul(3))).mul(0.5).add(0.5);
          czysty.mulAssign(mix(1, bruzda.mul(0.16).add(0.9), smoothstep(1.2, 0.2, px)));
          const slad = smoothstep(15, 13.5, abs(abs(y).sub(98))).toVar(), ostroga = smoothstep(0.42, 0.3, abs(fract(m.x.div(5.2)).sub(0.5))).toVar();
          czysty.mulAssign(float(1).sub(slad.mul(mix(0.3, ostroga.mul(0.3).add(0.1), smoothstep(2, 0.5, px)))));
          czysty.mulAssign(float(1).sub(smoothstep(9, 2, szev).mul(0.22)).add(smoothstep(3, 0.5, szev).mul(0.16)));
          const plyta = zabud.mul(smoothstep(5, 6, wew)).mul(step(0.12, abs(k.f.x.div(k.pol.x)).sub(0.02))).toVar();
          czysty.assign(mix(czysty, vec3(0.3, 0.262, 0.212).mul(n2.r.mul(0.4).add(0.76)), plyta.mul(smoothstep(0.35, 0.62, n1.g)).mul(0.6)));
          czysty.assign(mix(czysty, asfalt, ulica.mul(0.4).mul(pyl.oneMinus())));
          const wp = smoothstep(0, 0.2, q.t0.w).mul(smoothstep(49000, 30000, d));
          wynik.assign(mix(wynik, czysty, wp));
          niebo.assign(1);
        });
      });
      // Światła z mapy nocy kładą się na samym gruncie. Tam, gdzie stoją bryły, ulice świeciłyby między czarnymi domami.
      swiatlaMapy.assign(mix(1, smoothstep(7000, 26000, d).mul(0.92).add(0.08), smoothstep(0.02, 0.2, q.t0.w)));
      const c = cien(lok).toVar();
      slonce.assign(c);
      niebo.mulAssign(mix(0.82, 1, c));
    });
    // Światło lamp przechodzi w gruncie przez wypełnienie nieba i barwę nocy, więc dzieli się przez nie z góry.
    const lampy = vec3(0).toVar();
    If(T.u.jest.greaterThan(0.5).and(d.lessThan(9000)), () => { lampy.assign(swiatla.probkuj(lok, vec3(0, 0, 1)).div(vec3(0.115, 0.155, 0.22)).div(barwaNocy(smoothstep(-0.14, 0.18, u.sun.z)))); });
    return { barwa: wynik, slonce, niebo: lampy.add(niebo), swiatla: swiatlaMapy, ulice };
  };
}
