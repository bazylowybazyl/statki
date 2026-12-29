// GAZ SZEROKIEGO SILNIKA MARSA — płaska plazma w kanale, wstęga za wylotem z falami w kształcie V, a przy hamowaniu gaz uderzający
// w szczęki i dwie zasłony wychodzące górą i dołem do przodu. Zasady jak w `gaz.js`; barwy ARES: fiolet, na końcach pomarańcz.
import { Break, If, Loop, abs, cos, exp, float, fract, length, max, min, mix, sin, vec2, vec3, vec4 } from 'three/tsl';
import { lamana, nie, objetosc, pas, prad, szum, wejscie } from './gaz.js';
import { KANAL, KLIN, S } from './brylySzerokiego.js';

const GORA = KANAL.map((q) => [q[0], q[1]]), RUFA = 123, HY = 47, HZ = 122;
export const FIOLET = vec3(0.42, 0.11, 1.25), JADRO = vec3(1.45, 0.92, 1.6), OGIEN = vec3(1.7, 0.5, 0.07);

const PROBKI_KOMORY = 28;
export function plazmaKanalu(U) {
  const X0 = 29, X1 = 83;
  return objetosc('kanal', X0, X1, { y: 26, z: 119 }, ({ O, k, t0, t1, los, wynik, tw }) => {
    const g = U.gaz, fc = U.fazy.x, fg = U.fazy.y, ds = t1.sub(t0).div(PROBKI_KOMORY).toVar(), czolo = float(X0).add(g.y.mul(X1 - X0 + 8)).toVar(), sum = vec3(0).toVar();
    Loop(PROBKI_KOMORY, ({ i }) => {
      const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), y = abs(p.y).toVar(), klin = lamana(KLIN, p.x.sub(U.fazy.w));
      If(y.lessThan(klin).and(p.x.greaterThan(KLIN[0][0])), () => { Break(); });
      const w = cos(p.x.sub(S.cewki[0]).mul(6.28318 / 10.5)).toVar(), H = min(float(22.5).sub(w.mul(1.8)), lamana(GORA, p.x).sub(1)).toVar(), q = y.div(H).toVar(), bok = nie(106, 117, abs(p.z)).toVar();
      const n = szum(vec3(p.z.mul(0.0085), p.y.mul(0.018), p.x.mul(0.006).sub(fg.mul(160 / 1024)))).rg.toVar(), n2 = szum(vec3(p.z.mul(0.026).add(0.4), p.y.mul(0.045), p.x.mul(0.012).sub(fg.mul(320 / 1024)))).r.toVar();
      const zyla = exp(abs(n.x.sub(0.5)).mul(-16)).mul(0.8).add(exp(abs(n2.sub(0.5)).mul(-14)).mul(0.5)).toVar(), cialo = nie(0.6, 1.0, q.add(n.y.sub(0.5).mul(0.2))).mul(bok).toVar();
      const fala = cos(p.x.div(27).sub(fc).mul(6.28318)).mul(0.5).add(0.5).pow(5).toVar(), arkusz = exp(p.y.add(n.y.sub(0.5).mul(16)).div(6).pow2().negate()).toVar(), przod = nie(-7, 0, p.x.sub(czolo)).toVar();
      const gest = cialo.mul(0.07).add(zyla.mul(cialo).mul(0.4)).add(arkusz.mul(cialo).mul(0.34)).mul(fala.mul(1.1).add(0.6)).mul(przod).mul(g.x).toVar();
      const goracy = arkusz.mul(0.7).add(zyla.mul(0.35)).add(fala.mul(0.25)).add(pas(68, 82, p.x).mul(0.45)).add(g.w.mul(0.25)).clamp(0, 1.15).toVar();
      sum.addAssign(mix(FIOLET, JADRO, goracy).mul(gest));
      wejscie(tw, t, gest, ds.mul(los.mul(0.8)));
    });
    wynik.assign(vec4(sum.mul(ds).mul(0.062).mul(U.moc), 0));
  }, 4, 0.2);
}

const PROBKI_DZWONU = 18, PROBKI_WSTEGI = 26;
/**
 * Płaska wstęga gazu za wylotem, wspólna dla obu poprzecznych silników. `K`: x0 — początek objętości, RUFA, HY, HZ — wylot (połowy boków),
 * pudlo — połowy pudła, krok — odstęp żeber dzielących gaz, moc — jasność na jednostkę drogi, ogien — udział pomarańczu na końcu, gest — zagęszczenie smug w poprzek, krawedz — jasny brzeg wstęgi, cialo i jadro — barwy, wnetrzeDo — dokąd sięga część przed wylotem;
 * `wnetrze` dostaje odcinek promienia w silniku.
 */
export function wstega(U, K, wnetrze) {
  const { RUFA, HY, HZ } = K, fz = K.gest ?? 1, CIALO = K.cialo ?? FIOLET, SRODEK = K.jadro ?? JADRO, g = U.gaz, Q = U.struga, V = U.bieg, dl = float(72).add(Q.z.mul(300)).add(g.w.mul(270)).mul(V.z.mul(0.4).add(1));
  return objetosc('wstega', K.x0, float(RUFA).add(dl), K.pudlo, ({ O, k, t0, t1, los, wynik, tw }) => {
    const DL = dl.toVar(), sum = vec3(0).toVar(), XG = float(K.wnetrzeDo).toVar(), kx = mix(float(-1), float(1), pas(-1e-9, 1e-9, k.x)).mul(max(abs(k.x), 1e-6)).toVar();
    const przejrzysta = k.x.mul(k.x).mul(-0.72).add(1).toVar(), odRufy = k.x.lessThan(0).toVar(), tp = float(RUFA).sub(O.x).div(kx).clamp(t0, t1).toVar();
    const s0 = odRufy.select(t0, tp).toVar(), s1 = odRufy.select(tp, t1).toVar();
    If(Q.z.greaterThan(0.002).and(s1.sub(s0).greaterThan(0.01)), () => {
      const ds = s1.sub(s0).div(PROBKI_WSTEGI).toVar(), moc = Q.z.mul(g.w.mul(0.55).add(1)).mul(V.z.mul(1.1).add(V.w.mul(0.17)).add(1)).toVar();
      Loop(PROBKI_WSTEGI, ({ i }) => {
        const t = s0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), d = p.x.sub(RUFA).max(0).toVar(), f = d.div(DL).clamp(0, 1).toVar(), az = abs(p.z).toVar();
        const n = szum(vec3(p.z.mul(0.0062), p.y.mul(0.0125), prad(d, V.x, 2))).rg.toVar(), n2 = szum(vec3(p.z.mul(0.03 * fz).add(0.61), p.y.mul(0.05), prad(d, V.x, 1))).r.toVar(), n3 = szum(vec3(p.z.mul(0.0125 * fz).add(0.27), p.y.mul(0.0165), prad(d, V.x, 1))).g.toVar(), pk = szum(vec3(p.z.mul(0.0021).add(0.13), 0.71, prad(d, V.x, 3))).g.toVar();
        const smuga = exp(abs(n2.sub(0.5)).mul(-17)).toVar(), igla = pas(0.56, 0.74, n3).toVar(), paczka = pas(0.5, 0.74, pk).toVar();
        const wir = n.x.sub(0.5).mul(1.25).add(n2.sub(0.5).mul(0.4)).mul(pas(0, 0.45, f).mul(0.9).add(0.22)).toVar();
        const Rp = float(HY).mul(mix(float(0.97), float(0.36), f.mul(f.oneMinus().mul(0.35).add(0.65))).add(sin(d.div(HY * 1.9).min(1).mul(3.1416)).mul(V.z.mul(0.32).add(0.16))).add(paczka.mul(0.08))).mul(wir.mul(0.5).add(1)).toVar(), q = abs(p.y).div(max(Rp, 1)).toVar();
        const Rz = float(HZ).mul(f.mul(-0.2).add(1.02)).mul(wir.mul(0.1).add(1)).toVar(), qz = az.div(max(Rz, 1)).toVar(), bok = nie(0.84, 1.04, qz).toVar();
        // fale w kształcie V stoją i drżą, środek wstęgi wyprzedza boki; smugi i paczki gazu pędzą przez nie
        const krok = float(HY).mul(mix(float(1.2), float(1.6), g.w)).toVar(), faz = d.div(krok).add(az.mul(0.0052)).add(V.w.mul(0.035)).toVar(), kom = exp(fract(faz.add(0.02)).mul(-1.1)).mul(1.35).toVar(), tr = abs(fract(faz.add(0.02)).sub(0.5)).mul(2).toVar(), gas = exp(d.div(krok).mul(-0.3)).toVar();
        const brz = q.sub(tr.mul(0.62)).toVar(), romb = nie(-0.16, 0.03, brz).mul(exp(q.mul(q).mul(-7)).mul(0.8).add(0.2)).mul(kom).mul(gas).toVar(), fala = exp(brz.mul(brz).mul(-300)).mul(gas).mul(kom).toVar(), tarcza = exp(tr.oneMinus().mul(-11)).mul(nie(0.25, 0.6, q)).mul(gas).toVar();
        // osiem żeber wylotu dzieli gaz na strugi, które dalej się zlewają
        const strugi = mix(cos(p.z.mul(6.28318 / K.krok)).mul(K.srodekPelny === false ? -0.4 : 0.4).add(0.6), float(1), pas(0.05, 0.6, f)).toVar(), wejsc = pas(0, 40, d).mul(0.9).add(0.1).toVar();
        const cialo = exp(q.mul(q).mul(-2.3)).mul(nie(0.85, 1.25, q)).toVar(), kon = f.oneMinus().pow(1.3).mul(exp(f.mul(-0.35))).toVar(), otoczka = exp(q.sub(0.86).pow2().mul(-24)).mul(smuga).toVar();
        // czoło spiczaste i postrzępione, ogon urywa się na brzegu wcześniej niż w rdzeniu
        const poszarp = n.x.sub(0.5).mul(90).add(n3.sub(0.5).mul(70)).toVar(), doCzola = d.sub(Q.x).add(q.mul(q).mul(62)).add(poszarp).toVar(), jest = nie(-70, 0, doCzola).mul(pas(-20, 90, d.sub(Q.y).sub(q.mul(34)).add(poszarp.mul(0.6)))).toVar();
        const rdzen = exp(q.mul(q).mul(-15)).mul(f.oneMinus().pow(1.1)).mul(igla.mul(1.1).add(smuga.mul(0.4)).add(0.4)).toVar(), glowa = exp(doCzola.add(40).div(34).pow2().negate()).mul(nie(-60, 0, Q.x.sub(DL))).mul(cialo).toVar();
        const gest = cialo.mul(igla.mul(2.5).add(smuga.mul(0.3)).add(0.1)).mul(paczka.mul(0.95).add(0.68)).add(otoczka.mul(0.5)).add(rdzen.mul(2.3)).add(romb.mul(0.65)).add(fala.mul(0.7)).add(tarcza.mul(1.4)).mul(kon).mul(strugi).mul(wejsc).add(glowa.mul(igla.mul(0.7).add(0.5))).mul(bok).add(K.krawedz ? exp(qz.sub(0.95).mul(34).pow2().negate()).mul(exp(q.mul(q).mul(-1.5))).mul(kon).mul(K.krawedz) : 0).mul(jest).toVar();
        const goracy = rdzen.mul(1.15).add(romb.mul(0.42)).add(fala.mul(0.45)).add(tarcza.mul(0.9)).add(igla.mul(cialo).mul(0.55)).add(paczka.mul(cialo).mul(0.2)).add(glowa.mul(0.8)).clamp(0, 1.15).toVar();
        const chlod = mix(CIALO, OGIEN, pas(0.2, 0.82, f.add(q.mul(0.14))).mul(K.ogien ?? 1)).toVar();
        sum.addAssign(mix(chlod, SRODEK, goracy).mul(gest).mul(ds).mul(moc).mul(przejrzysta).mul(K.moc));
        wejscie(tw, t, gest.mul(moc), ds.mul(los.mul(0.8)));
      });
    });
    const tq = XG.sub(O.x).div(kx).clamp(t0, t1).toVar();
    wnetrze({ O, k, d0: odRufy.select(tq, t0).toVar(), d1: odRufy.select(t1, tq).toVar(), los, sum, tw, przejrzysta });
    wynik.assign(vec4(sum.mul(U.moc), 0));
  }, 6, 0.22);
}

export function wstegaGazu(U) {
  const g = U.gaz, H = U.gaz2, Q = U.struga, V = U.bieg;
  return wstega(U, { x0: 81, RUFA, HY, HZ, pudlo: { y: 66, z: 138 }, krok: 30, srodekPelny: false, moc: 0.0175, wnetrzeDo: RUFA + 57 }, ({ O, k, d0, d1, los, sum, tw, przejrzysta }) => {
    // wylot między gardzielą a ramą i wnętrze zamkniętych szczęk
    const praca = max(g.z, H.x).toVar();
    If(praca.greaterThan(0.002).and(d1.sub(d0).greaterThan(0.01)), () => {
      const ds = d1.sub(d0).div(PROBKI_DZWONU).toVar();
      Loop(PROBKI_DZWONU, ({ i }) => {
        const t = d0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), y = abs(p.y).toVar(), xi = p.x.sub(U.fazy.w).toVar(), klin = lamana(KLIN.slice(2), xi).mul(nie(117.5, 118.5, xi)).toVar();
        If(y.lessThan(klin).and(abs(p.z).lessThan(115)), () => { Break(); });
        const mur = lamana(GORA.slice(3), p.x).toVar(), n = szum(vec3(p.z.mul(0.014), p.y.mul(0.024), prad(p.x, V.x, 4))).rg.toVar(), wl = exp(abs(n.x.sub(0.5)).mul(-13)).mul(0.8).add(0.35).toVar(), bok = nie(114, 122, abs(p.z)).toVar();
        const warstwa = exp(y.sub(klin).div(p.x.sub(82).max(0).mul(0.16).add(4.5)).pow2().negate()).toVar(), wG = exp(p.x.sub(83).pow2().mul(-0.012)).toVar(), wDzwonie = nie(120, 126, p.x).toVar();
        const doTylu = warstwa.mul(0.62).mul(wl).mul(g.z).mul(wDzwonie).toVar();
        // gaz w szczękach: fala odbita pod ich wnętrzem i kłębiący się środek
        const dp = length(vec2(p.x.sub(S.piasta), p.y)).toVar(), wSzczekach = nie(63, 66, dp).mul(pas(96, 112, p.x)).toVar(), odbity = exp(float(62).sub(dp).div(8).pow2().negate()).mul(1.1).add(wl.mul(0.42)).mul(wSzczekach).mul(H.x).mul(Q.w.mul(1.3).add(1)).toVar();
        const gest = doTylu.add(warstwa.mul(0.5).mul(wl).mul(H.x).mul(wDzwonie)).add(odbity).add(wG.mul(1.2).mul(praca)).mul(nie(0.98, 1.03, y.div(max(mur, 1)).mul(wDzwonie))).mul(bok).toVar();
        const goracy = wG.mul(0.8).add(warstwa.mul(0.35)).add(odbity.mul(0.55)).add(g.w.mul(0.2)).clamp(0, 1.1).toVar();
        sum.addAssign(mix(mix(FIOLET, OGIEN, odbity.mul(0.6).clamp(0, 0.7)), JADRO, goracy).mul(gest).mul(ds).mul(g.w.mul(0.4).add(1)).mul(przejrzysta).mul(0.0135));
        wejscie(tw, t, gest, ds.mul(los.mul(0.8)));
      });
    });
  });
}

const PROBKI_ZASLONY = 32;
export function zaslonyWsteczne(U) {
  const ZAS = 104;
  return objetosc('zaslony', -24, 150, { y: 58 + ZAS, z: 146 }, ({ O, k, t0, t1, los, wynik, tw }) => {
    const w = U.gaz2.x, L = U.bieg.y, para = U.para, kop = U.struga.w;
    If(w.add(para).greaterThan(0.002), () => {
      const ds = t1.sub(t0).div(PROBKI_ZASLONY).toVar(), sum = vec3(0).toVar(), front = float(ZAS).mul(w.oneMinus().mul(w.oneMinus()).oneMinus()).add(1).toVar();
      Loop(PROBKI_ZASLONY, ({ i }) => {
        const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), y = abs(p.y).toVar(), az = abs(p.z).toVar(), dp = length(vec2(p.x.sub(S.piasta), p.y)).toVar();
        // bryła silnika i zamknięte szczęki: dalej promień jest w maszynie
        If(az.lessThan(133).and(y.lessThan(63).and(p.x.lessThan(121)).or(dp.lessThan(76).and(p.x.greaterThan(145)))), () => { Break(); });
        const s = y.sub(56).max(0).toVar(), xc = float(133).sub(s.mul(s.div(s.add(26))).mul(1.5)).toVar(), h = float(11.5).add(s.mul(0.09)).toVar();
        const n = szum(vec3(p.z.mul(0.0095), prad(s, L, 4), p.x.mul(0.003))).rg.toVar(), n2 = szum(vec3(p.z.mul(0.036).add(0.3), prad(s, L, 6), p.x.mul(0.006))).r.toVar(), pk = szum(vec3(p.z.mul(0.006).add(0.5), prad(s, L, 8), 0.4)).g.toVar();
        const poprz = p.x.sub(xc).add(n.x.sub(0.5).mul(s.mul(0.34))).div(h).toVar(), arkusz = exp(poprz.mul(poprz).mul(-2.6)).toVar(), wlokno = exp(abs(n2.sub(0.5)).mul(-15)).mul(1.35).add(pas(0.5, 0.74, pk).mul(0.5)).add(0.14).toVar();
        const okna = mix(cos(p.z.mul(6.28318 / 36)).mul(0.4).add(0.6), float(0.8), pas(10, 80, s)).mul(nie(s.mul(0.08).add(112), s.mul(0.12).add(130), az)).toVar();
        const zanik = exp(s.mul(-0.026)).mul(nie(front.mul(0.3).add(n.y.mul(front).mul(0.35)), front.mul(0.72).add(n.y.mul(front).mul(0.28)), s)).mul(pas(0, 4, s)).toVar();
        // para z rygli, gdy puszczają
        const pioro = cos(p.z.mul(3.14159 / 36)).abs().pow(16).mul(exp(p.x.sub(66).add(s.mul(0.2)).pow2().mul(-0.03))).mul(exp(s.mul(-0.08))).mul(pas(11, 15, s)).mul(n2.mul(1.4).add(0.3)).mul(nie(120, 128, az)).mul(para).toVar();
        const gest = arkusz.mul(okna).mul(wlokno).mul(zanik).mul(w).mul(kop.mul(1.4).add(U.bieg.w.mul(0.14)).add(1)).toVar(), goracy = exp(s.mul(-0.06)).mul(0.85).add(wlokno.mul(0.18)).clamp(0, 1).toVar();
        sum.addAssign(mix(mix(OGIEN, FIOLET, exp(s.mul(-0.028))), JADRO, goracy).mul(gest).add(vec3(0.85, 0.82, 0.86).mul(pioro).mul(2.4)));
        wejscie(tw, t, gest.add(pioro), ds.mul(los.mul(0.8)));
      });
      wynik.assign(vec4(sum.mul(ds).mul(0.034).mul(U.moc), 0));
    });
  }, 7, 0.24);
}
