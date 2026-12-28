// Generator lądu na karcie: ten sam wzór co `src/game/ringSzeroki/teren.js` (tam opis), adresy w całkowitych jednostkach
// siatki, więc szum trafia w te same komórki co w double na procesorze. Zmiana tam = zmiana tutaj.
import { Fn, If, Loop, abs, clamp, cos, exp, float, floor, instancedArray, int, ivec2, max, min, mix, sin, smoothstep, sqrt, textureLoad, uint, vec2, vec4 } from 'three/tsl';
import { ILE_JEDN, WEZEL, KROK_H, ZERO_H, KRATKA_RZEK } from '../../game/ringSzeroki/mapa.js';
import { ZLEBY, FALDY, POLKI, RZEKA, PLAC, PROMIEN2, CZEST } from '../../game/ringSzeroki/teren.js';
import { D_TORU, PROBEK_TORU, TUNEL_LADU as T_, portaleToru, tabelaToru } from '../../game/tor21/profilToru.js';
import { APRON, NABRZEZE as NAB, SKARPA, W_DOKU, ZEJSCIE, tabelaDokow } from '../../game/ringSzeroki/doki.js';
import { DOL, S_RONDA, TARAS, Z_RONDA } from '../../game/ringSzeroki/wymiary.js';

const TAU = Math.PI * 2, LOG_WEZLA = Math.log2(WEZEL);
/** Mapa węzłów jest dłuższa niż największa tekstura: pasy po `BOK_MAPY` węzłów leżą jeden nad drugim. */
export const BOK_MAPY = 8192;

// AGENT: zmienna o typie ze stałej przecina wykładnicze pytania o typ (pułapka 40 w regule webgpu-tsl).
export const lf = (e) => { const v = float(0).toVar(); v.assign(e); return v; };
export const li = (e) => { const v = int(0).toVar(); v.assign(e); return v; };
export const l2 = (e) => { const v = vec2(0).toVar(); v.assign(e); return v; };
export const gladko = (t) => smoothstep(0, 1, t);

export function skrot(i, j, sol) {
  const k = uint(0).toVar();
  k.assign(uint(i).mul(uint(1597334677)).bitXor(uint(j).mul(uint(3812015801))).bitXor(uint(sol >>> 0)));
  k.assign(k.bitXor(k.shiftRight(uint(16))).mul(uint(0x7feb352d)));
  k.assign(k.bitXor(k.shiftRight(uint(15))).mul(uint(0x846ca68b)));
  k.assign(k.bitXor(k.shiftRight(uint(16))));
  return k;
}

/** Szum gradientowy −1…1 w komórkach 2^l jednostek. X, D — liczby całkowite (int). */
export function szumTSL(X, D, l, sol) {
  const maska = (1 << l) - 1, okres = ILE_JEDN / (1 << l) - 1;
  const i = li(X.shiftRight(uint(l))), j = li(D.shiftRight(uint(l)));
  const a = lf(float(X.bitAnd(int(maska))).div(1 << l)), b = lf(float(D.bitAnd(int(maska))).div(1 << l));
  const u = lf(a.mul(a).mul(a).mul(a.mul(a.mul(6).sub(15)).add(10))), v = lf(b.mul(b).mul(b).mul(b.mul(b.mul(6).sub(15)).add(10)));
  const w = float(0).toVar();
  for (let k = 0; k < 4; k++) {
    const p = k & 1, r = k >> 1, h = skrot(i.add(int(p)).bitAnd(int(okres)), j.add(int(r)), sol);
    const z = (bit) => float(h.shiftRight(uint(bit)).bitAnd(uint(1)));
    const zx = z(0).mul(2).sub(1), zy = z(1).mul(2).sub(1), t = lf(z(2));
    const gx = zx.mul(mix(.4142135, 1, t)), gy = zy.mul(mix(1, .4142135, t));
    w.addAssign(gx.mul(a.sub(p)).add(gy.mul(b.sub(r))).mul(p ? u : u.oneMinus()).mul(r ? v : v.oneMinus()));
  }
  return w.mul(1.35);
}

/** Wysokość osi toru głównego i ile w tym miejscu jest tunelu. Bufor powstaje raz, liczby jak w `profilToru.js`. */
let torTSL = null;
export function torWTerenie(jednostka) {
  if (torTSL) return torTSL;
  // Jeden bufor: wysokości osi, za nimi portale parami, a na końcu tabela doków. Granica wiązań uniformów w materiale lądu jest już blisko.
  const P = portaleToru(jednostka), ile = Math.max(1, P.length / 2), K = tabelaDokow(jednostka), DOKI = PROBEK_TORU + 2 * ile, dane = new Float32Array(DOKI + K.t.length).fill(-1e8); dane.set(tabelaToru()); dane.set(P, PROBEK_TORU); dane.set(K.t, DOKI);
  const osie = instancedArray(dane, 'float').setName('ladTor');
  const LOG = Math.log2(ILE_JEDN / PROBEK_TORU), wsk = (i) => osie.element(i.bitAnd(int(PROBEK_TORU - 1)));
  torTSL = {
    os(X) {
      const i = li(X.shiftRight(uint(LOG))), t = lf(float(X.bitAnd(int((1 << LOG) - 1))).div(1 << LOG)), a = lf(wsk(i.sub(int(1)))), b = lf(wsk(i)), c = lf(wsk(i.add(int(1)))), d = lf(wsk(i.add(int(2))));
      return lf(b.add(t.mul(.5).mul(c.sub(a).add(t.mul(a.mul(2).sub(b.mul(5)).add(c.mul(4)).sub(d).add(t.mul(b.sub(c).mul(3).add(d).sub(a))))))));
    },
    /** Doki miasta wojskowego, jak `doki` w teren.js: ściana nabrzeża po stronie `gora` (0/1), wysokość tarasu i stan. Poza miastem stan 0. */
    doki(X, gora) {
      const u = li(X.sub(int(K.i0))), jest = lf(u.greaterThanEqual(int(0)).and(u.lessThan(int((K.n - 1) * K.krok))).select(float(1), float(0))), i = li(clamp(u.shiftRight(uint(Math.log2(K.krok))), int(0), int(K.n - 2))), t = lf(float(u.bitAnd(int(K.krok - 1))).div(K.krok)), o = li(i.mul(int(W_DOKU)).add(int(DOKI)));
      const w = (k) => mix(osie.element(o.add(k)), osie.element(o.add(k).add(int(W_DOKU))), t);
      return { sciana: lf(w(gora)), taras: lf(mix(float(TARAS.h), w(int(2)), jest)), stan: lf(w(gora.add(int(3))).mul(jest)) };
    },
    /** Metry w głąb najbliższego tunelu, ujemne przed portalem. */
    wTunelu(X) {
      const naj = float(-1e9).toVar();
      Loop(ile, ({ i }) => { const a = li(int(osie.element(i.mul(int(2)).add(int(PROBEK_TORU))))), b = li(int(osie.element(i.mul(int(2)).add(int(PROBEK_TORU + 1))))); naj.assign(max(naj, min(float(X.sub(a)), float(b.sub(X))).mul(jednostka))); });
      return naj;
    }
  };
  return torTSL;
}

/**
 * m = { wys: tekstura rg8 (starszy, młodszy bajt), bajt: r8, nx, ny, poziomy: uniformArray, kratki, odnosniki, xy, wz: bufory storage, kx, ky }.
 * Zwraca funkcję (X, D, oczko) → { h, lustro, rzeka, szer, strome, blisko, h0, nr }.
 */
export function generatorLadu(m, stale) {
  const { jednostka: JED, seed } = stale, WEZ = JED * WEZEL;
  const adres = (ii, jj) => ivec2(ii.bitAnd(int(BOK_MAPY - 1)), jj.add(ii.shiftRight(uint(Math.log2(BOK_MAPY))).mul(int(m.ny))));
  const wezel = (ii, jj) => { const t = textureLoad(m.wys, adres(ii, jj)); return t.r.mul(255 * 256).add(t.g.mul(255)); };

  function zMapy(X, D) {
    const i = li(X.shiftRight(uint(LOG_WEZLA))), y = max(D, int(0)), j = li(min(y.shiftRight(uint(LOG_WEZLA)), int(m.ny - 3)));
    const a = lf(float(X.bitAnd(int(WEZEL - 1))).div(WEZEL)), b = lf(float(y.sub(j.shiftLeft(uint(LOG_WEZLA)))).div(WEZEL));
    const A = lf(a.oneMinus()), B = lf(b.oneMinus());
    const wagi = (q, Q) => [Q.mul(Q).mul(Q).div(6), q.mul(q).mul(q.sub(2)).mul(.5).add(2 / 3), Q.mul(Q).mul(Q.sub(2)).mul(.5).add(2 / 3), q.mul(q).mul(q).div(6)].map(lf);
    const poch = (q, Q) => [Q.mul(Q).mul(-.5), q.mul(q.mul(1.5).sub(2)), Q.mul(Q.mul(1.5).sub(2)).negate(), q.mul(q).mul(.5)].map(lf);
    const wx = wagi(a, A), gx = poch(a, A), wy = wagi(b, B), gy = poch(b, B), h = float(0).toVar(), g = vec2(0).toVar();
    for (let r = 0; r < 4; r++) {
      const jj = li(max(j.add(int(r - 1)), int(0))), s = float(0).toVar(), t = float(0).toVar();
      for (let k = 0; k < 4; k++) {
        const z = lf(wezel(i.add(int(k - 1)).add(int(m.nx)).mod(int(m.nx)), jj));
        s.addAssign(z.mul(wx[k])); t.addAssign(z.mul(gx[k]));
      }
      h.addAssign(s.mul(wy[r])); g.addAssign(vec2(t.mul(wy[r]), s.mul(gy[r])));
    }
    return { h: lf(h.mul(KROK_H).add(ZERO_H)), g: l2(g.mul(KROK_H / WEZ)) };
  }

  /** cos i sin jednej skali żlebów; `T` — kierunek w poprzek spadku. */
  function zleb(X, D, T, l, sol) {
    const maska = (1 << l) - 1, okres = ILE_JEDN / (1 << l) - 1;
    const i = li(X.shiftRight(uint(l))), j = li(D.shiftRight(uint(l)));
    const f = l2(vec2(float(X.bitAnd(int(maska))), float(D.bitAnd(int(maska)))).div(1 << l));
    const cs = vec2(0).toVar(), w = float(1e-5).toVar();
    Loop(9, ({ i: k }) => {
      const p = li(k.mod(int(3)).sub(int(1))), r = li(k.div(int(3)).sub(int(1))), h = skrot(i.add(p).bitAnd(int(okres)), j.add(r), sol);
      const los = vec2(float(h.bitAnd(uint(1023))), float(h.shiftRight(uint(10)).bitAnd(uint(1023)))).mul(.7 / 1023);
      const v = l2(f.sub(vec2(float(p), float(r))).sub(.15).sub(los));
      const t = lf(max(v.dot(v).div(PROMIEN2).oneMinus(), 0)), k3 = lf(t.mul(t).mul(t)), faza = lf(v.dot(T).mul(TAU * CZEST));
      cs.addAssign(vec2(cos(faza), sin(faza)).mul(k3)); w.addAssign(k3);
    });
    return l2(cs.div(w));
  }

  return function (X, D, oczko) {
    const { h: h0, g: g0 } = zMapy(X, D);
    const pol = WEZEL / 2, ix = li(X.add(int(pol)).shiftRight(uint(LOG_WEZLA)).mod(int(m.nx))), iy = li(clamp(D.add(int(pol)).shiftRight(uint(LOG_WEZLA)), int(0), int(m.ny - 1)));
    const bajt = li(int(textureLoad(m.bajt, adres(ix, iy)).r.mul(255).add(.5))), nr = li(bajt.bitAnd(int(15)));
    const lustro = lf(m.poziomy.element(nr));
    const wi = li(X.shiftRight(uint(LOG_WEZLA))), wj = li(min(max(D, int(0)).shiftRight(uint(LOG_WEZLA)), int(m.ny - 2)));
    const wa = lf(float(X.bitAnd(int(WEZEL - 1))).div(WEZEL)), wb = lf(float(max(D, int(0)).sub(wj.shiftLeft(uint(LOG_WEZLA)))).div(WEZEL));
    const wyzszy = (p, r) => lf(floor(textureLoad(m.bajt, adres(wi.add(int(p)).mod(int(m.nx)), wj.add(int(r)))).r.mul(255).add(.5).div(16)));
    const blisko = lf(mix(mix(wyzszy(0, 0), wyzszy(1, 0), wa), mix(wyzszy(0, 1), wyzszy(1, 1), wa), wb).div(15));
    const dM = lf(float(D).mul(JED)), gora = li(dM.greaterThan(75000).select(int(1), int(0))), dok = torWTerenie(JED).doki(X, gora), wies = lf(dok.stan.lessThan(.5).select(float(1), float(0)));      // pod miastem wojskowym sama gładka mapa, jak w teren.js
    const przyWodzie = lf(gladko(blisko.mul(1.5)).mul(gladko(abs(h0.sub(lustro)).div(90)).oneMinus()).mul(-.93).add(1).mul(min(dok.stan, 1).oneMinus()));
    const strome = lf(gladko(g0.length().sub(.035).div(.30)));
    const g = l2(g0), suma = float(0).toVar(), T = vec2(0).toVar();
    If(strome.greaterThan(0), () => {
      ZLEBY.forEach(([l, sila], k) => {
        const bok = JED * (1 << l), waga = lf(gladko(oczko.mul(2.4 / bok).sub(.5).mul(2)).oneMinus());
        If(waga.greaterThan(0), () => {
          const sp = lf(g.length().add(1e-6));
          T.assign(vec2(g.y.negate(), g.x).div(sp));
          const cs = zleb(X, D, T, l, (seed + 101 * k) | 0), mo = lf(cs.length().add(.12)), cn = lf(cs.x.div(mo)), sn = lf(cs.y.div(mo));
          const A = lf(strome.mul(waga).mul(min(sp, .95)).mul(sila * bok / (TAU * CZEST)));
          const dodatnie = lf(cn.greaterThan(0).select(float(1), float(0)));
          suma.addAssign(A.mul(cn).mul(mix(1, abs(sn).oneMinus().mul(.45).add(.55), dodatnie)));
          g.addAssign(T.mul(sn.negate().mul(A).mul(TAU * CZEST / bok).mul(dodatnie.mul(.25).add(1))));
        });
      });
    });
    const faldy = float(0).toVar();
    FALDY.forEach(([l, wys], k) => {
      const waga = lf(gladko(oczko.mul(2.4 / (JED * (1 << l))).sub(.5).mul(2)).oneMinus());
      If(waga.greaterThan(0), () => { faldy.addAssign(szumTSL(X, D, l, (seed + 977 + 31 * k) | 0).mul(waga).mul(wys)); });
    });
    const h = lf(h0.add(suma.add(faldy.mul(strome.mul(2.2).add(1))).mul(przyWodzie)));
    // Półki skalne, jak w teren.js.
    const skalne = lf(gladko(g0.length().sub(.40).div(.38)).mul(przyWodzie));
    If(skalne.greaterThan(0).and(oczko.lessThan(2 * POLKI[0][2])), () => {
      const lom = lf(szumTSL(X, D, 10, (seed + 5077) | 0)), upad = lf(szumTSL(X, D, 14, (seed + 5011) | 0).mul(300).add(lom.mul(70)));
      POLKI.forEach(([L, sila, do_]) => {
        const waga = lf(gladko(oczko.div(do_).sub(1)).oneMinus());
        If(waga.greaterThan(0), () => {
          const y = lf(h.add(upad).div(L)), f = lf(y.add(sin(y.mul(2.23)).mul(.30)).add(sin(y.mul(5.11)).mul(.16))), t = lf(f.sub(floor(f)));
          h.addAssign(waga.mul(skalne).mul(mix(.12, 1, gladko(lom.mul(1.6).add(.5)))).mul(gladko(t.sub(.42).div(.5)).sub(t).add(.27)).mul(L * sila));
        });
      });
    });

    // Rzeki.
    const naj = float(1e5).toVar(), lust = float(-1e4).toVar(), sz = float(0).toVar(), zlew = vec2(1e-9, 0).toVar(), moc = float(0).toVar();
    const logK = Math.log2(WEZEL * KRATKA_RZEK), kr = li(min(max(D, int(0)).shiftRight(uint(logK)), int(m.ky - 1)).mul(int(m.kx)).add(X.shiftRight(uint(logK)).mod(int(m.kx))));
    const gorska = lf(gladko(h.sub(190).div(330))), kier = vec2(0).toVar();
    const zm = lf(max(szumTSL(X, D, 10, (seed + 6007) | 0).mul(RZEKA.szer * 1.6).add(szumTSL(X, D, 8, (seed + 6029) | 0).mul(RZEKA.drobna * 1.6)).add(1), .45).mul(gorska.mul(.55).add(1)));
    const od = li(int(m.kratki.element(kr))), ile = li(int(m.kratki.element(kr.add(int(1)))).sub(od).mul(int(wies)));
    lustro.assign(mix(float(-1e4), lustro, wies));
    Loop(ile, ({ i: k }) => {
      const n = li(int(m.odnosniki.element(od.add(k)))), P = m.xy.element(n).toVar(), W = m.wz.element(n).toVar();
      const px = li(X.sub(P.x).add(int(ILE_JEDN / 2)).bitAnd(int(ILE_JEDN - 1)).sub(int(ILE_JEDN / 2))), p = l2(vec2(float(px), float(D.sub(P.y)))), o = l2(vec2(float(P.z), float(P.w)));
      const t = lf(clamp(p.dot(o).div(o.dot(o)), 0, 1)), e = lf(p.sub(o.mul(t)).length().mul(JED));
      const w = lf(mix(W.x, W.y, t).mul(zm)), z = lf(mix(W.z, W.w, t)), b = lf(e.sub(w)), dolina = lf(w.mul(5.5).add(260)), v = lf(gladko(b.sub(w.mul(.4)).div(dolina)).oneMinus());
      If(b.lessThan(naj), () => { naj.assign(b); lust.assign(z); sz.assign(w); });
      // Kierunek nurtu: odcinki leżą z biegiem, bliższe ważą więcej, więc na zakolu obraca się płynnie.
      kier.addAssign(o.div(max(o.length(), 1)).mul(exp(max(b, w.negate()).div(max(w, 20).negate()).min(6))));
      If(v.greaterThan(0), () => {
        const om = lf(v.mul(v).div(float(1.0005).sub(v)));
        const profil = b.lessThan(0).select(max(w.mul(-.035).sub(1.6), b.mul(.11)), min(b.mul(.10), 2.4).add(min(b.mul(b).div(dolina.mul(34)), 60)));
        zlew.addAssign(vec2(om, om.mul(z.add(profil)))); moc.assign(max(moc, v));
      });
    });
    If(moc.greaterThan(0), () => {
      const cel = lf(zlew.y.div(zlew.x));
      h.assign(mix(h, min(cel, max(h, cel.sub(40))), moc));
    });
    If(naj.lessThan(0), () => {
      // Łachy i odnogi, jak w teren.js.
      const n = lf(szumTSL(X, D, 7, (seed + 6043) | 0).add(szumTSL(X, D, 8, (seed + 6067) | 0)).mul(.62));
      naj.assign(max(naj, n.sub(mix(RZEKA.prog, RZEKA.progGor, gorska)).mul(min(sz.mul(1.9), 150)).sub(gladko(naj.div(26).add(1)).mul(14)).sub(gladko(oczko.div(40).sub(.5)).mul(200))));
      h.assign(lust.add(naj.lessThan(0).select(max(sz.mul(-.035).sub(1.6), naj.mul(.11)), min(naj.mul(.06), 1.5))));
      lustro.assign(naj.lessThan(0).select(max(lustro, lust), lustro));
    });
    // Wykop i nasyp pod torem głównym, jak w teren.js.
    const bok = lf(abs(float(D).mul(JED).sub(D_TORU)));
    If(bok.lessThan(7000), () => {
      const tor = torWTerenie(JED), os = tor.os(X), kryty = lf(clamp(tor.wTunelu(X).div(120), 0, 1)), przed = lf(h);
      const otwarty = lf(min(przed, max(bok.sub(T_.pol), 0).mul(T_.zbocze).add(os).add(T_.dno))), dach = lf(max(przed, os.add(T_.strop + T_.nadklad).sub(max(bok.sub(T_.pol + 250), 0).mul(.55))));
      h.assign(mix(otwarty, dach, kryty));
      If(abs(h.sub(przed)).greaterThan(.5), () => { naj.assign(max(naj, 4000)); lustro.assign(-1e4); });
    });
    // Płaski plac pod rondem.
    const rp = l2(vec2(float(X.sub(int(Math.round(S_RONDA / JED)))), float(D.sub(int(Math.round((Z_RONDA - DOL) / JED))))).mul(JED)), plac = lf(gladko(rp.length().sub(PLAC[0]).div(PLAC[1])).oneMinus());
    If(plac.greaterThan(0), () => { h.assign(mix(h, PLAC[2], plac)); naj.assign(max(naj, plac.mul(4000))); lustro.assign(-1e4); });
    // Taras przy dolnej ścianie, jak w teren.js.
    If(dM.lessThan(TARAS.do), () => {
      const t = lf(gladko(dM.sub(TARAS.od).div(TARAS.do - TARAS.od)));
      h.assign(mix(dok.taras, h, t));
      If(lustro.greaterThan(65), () => { lustro.assign(mix(dok.taras, lustro, t).sub(t.oneMinus().mul(12))); });
      If(naj.lessThan(1e4), () => { naj.addAssign(t.oneMinus().mul(400)); });
    });
    // Baseny i nabrzeża miasta wojskowego, jak w teren.js.
    If(dok.stan.greaterThan(0), () => {
      const g = lf(float(gora)), od = lf(mix(dM.sub(dok.sciana), dok.sciana.sub(dM), g)), w = lf(min(dok.stan, 1).mul(gladko(od.sub(APRON).div(ZEJSCIE - APRON)).oneMinus()));
      h.assign(mix(h, mix(NAB.dol, NAB.gora, g), w)); h.assign(mix(h, mix(NAB.dnoDol, NAB.dnoGora, g), gladko(od.div(-SKARPA)).mul(max(dok.stan.sub(1), 0))));
      If(w.greaterThan(.02), () => { naj.assign(max(naj, 4000)); lustro.assign(-1e4); });
    });
    return { h, lustro, rzeka: naj, szer: sz, kier, strome, blisko, h0, nr };
  };
}

export { Fn, floor, sqrt, vec4 };
