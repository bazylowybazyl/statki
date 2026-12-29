// GAZ POPRZECZNEGO SILNIKA MARSA (`brylyLamel.js`) — plazma w pierścieniach pola, płaska wstęga za lamelami i dwa arkusze gazu wstecznego
// ze szczelin nad i pod komorą. Zasady jak w `gaz.js`; barwy ARES: fiolet, na końcach pomarańcz.
import { Break, If, Loop, abs, cos, exp, float, max, min, mix, vec3, vec4 } from 'three/tsl';
import { nie, lamana, objetosc, pas, prad, szum, wejscie } from './gaz.js';
import { FIOLET, JADRO, OGIEN, wstega } from './gazSzeroki.js';
import { KANAL_L, SL } from './brylyLamel.js';

const GORA = [[16, 14.6], [60, 14.6], [68, 15], ...KANAL_L.map((q) => [q[0], q[1] - 0.6])], POL_SZER = 86;

const PROBKI_KOMORY = 26;
export function plazmaPierscieni(U) {
  const X0 = 16, X1 = 66;
  return objetosc('kanal', X0, X1, { y: 16, z: POL_SZER }, ({ O, k, t0, t1, los, wynik, tw }) => {
    const g = U.gaz, fc = U.fazy.x, fg = U.fazy.y, ds = t1.sub(t0).div(PROBKI_KOMORY).toVar(), czolo = float(X0).add(g.y.mul(X1 - X0 + 8)).toVar(), sum = vec3(0).toVar();
    Loop(PROBKI_KOMORY, ({ i }) => {
      const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), y = abs(p.y).toVar();
      // pole ściska plazmę w każdym pierścieniu
      const w = cos(p.x.sub(SL.pierscienie[0]).mul(6.28318 / 9)).toVar(), Hh = float(12.4).sub(w.mul(2.1)).toVar(), q = y.div(Hh).toVar(), bok = nie(78, POL_SZER, abs(p.z)).toVar();
      const n = szum(vec3(p.z.mul(0.0095), p.y.mul(0.028), p.x.mul(0.007).sub(fg.mul(160 / 1024)))).rg.toVar(), n2 = szum(vec3(p.z.mul(0.03).add(0.4), p.y.mul(0.07), p.x.mul(0.013).sub(fg.mul(320 / 1024)))).r.toVar();
      const zyla = exp(abs(n.x.sub(0.5)).mul(-16)).mul(0.8).add(exp(abs(n2.sub(0.5)).mul(-14)).mul(0.5)).toVar(), cialo = nie(0.62, 1.0, q.add(n.y.sub(0.5).mul(0.2))).mul(bok).toVar();
      const fala = cos(p.x.div(27).sub(fc).mul(6.28318)).mul(0.5).add(0.5).pow(5).toVar(), arkusz = exp(p.y.add(n.y.sub(0.5).mul(9)).div(3.4).pow2().negate()).toVar(), przod = nie(-7, 0, p.x.sub(czolo)).toVar();
      const gest = cialo.mul(0.09).add(zyla.mul(cialo).mul(0.46)).add(arkusz.mul(cialo).mul(0.42)).mul(fala.mul(1.1).add(0.6)).mul(przod).mul(g.x).toVar();
      const goracy = arkusz.mul(0.72).add(zyla.mul(0.35)).add(fala.mul(0.25)).add(pas(52, 64, p.x).mul(0.35)).add(g.w.mul(0.25)).clamp(0, 1.15).toVar();
      sum.addAssign(mix(FIOLET, JADRO, goracy).mul(gest));
      wejscie(tw, t, gest, min(ds.mul(los.mul(0.8)), 1.5));
    });
    wynik.assign(vec4(sum.mul(ds).mul(0.085).mul(U.moc), 0));
  }, 4, 0.2);
}

const PROBKI_WYLOTU = 16;
export function wstegaLamel(U) {
  const g = U.gaz, H = U.gaz2, V = U.bieg;
  return wstega(U, { x0: 62, RUFA: SL.rufa, HY: 22.5, HZ: POL_SZER, pudlo: { y: 40, z: 104 }, krok: SL.krok, moc: 0.034, wnetrzeDo: SL.rufa }, ({ O, k, d0, d1, los, sum, tw, przejrzysta }) => {
    const praca = max(g.z, H.x).toVar();
    If(praca.greaterThan(0.002).and(d1.sub(d0).greaterThan(0.01)), () => {
      const ds = d1.sub(d0).div(PROBKI_WYLOTU).toVar();
      Loop(PROBKI_WYLOTU, ({ i }) => {
        const t = d0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), y = abs(p.y).toVar(), mur = lamana(GORA, p.x).toVar();
        const n = szum(vec3(p.z.mul(0.016), p.y.mul(0.035), prad(p.x, V.x, 4))).rg.toVar(), wl = exp(abs(n.x.sub(0.5)).mul(-13)).mul(0.8).add(0.35).toVar(), bok = nie(80, POL_SZER, abs(p.z)).toVar();
        const srodek = exp(y.div(p.x.sub(62).max(0).mul(0.13).add(4)).pow2().negate()).toVar(), wG = exp(p.x.sub(66).pow2().mul(-0.02)).toVar(), miedzy = cos(p.z.mul(6.28318 / SL.krok)).mul(0.5).add(0.5).mul(pas(94, 104, p.x)).toVar();
        // zamykane lamele odcinają gaz: przed ścianą kłębi się dalej, za nią już go nie ma
        const przedSciana = mix(float(1), nie(102, 105, p.x), pas(0.35, 0.8, H.z)).toVar();
        const doTylu = srodek.mul(0.75).mul(wl).add(miedzy.mul(0.4)).mul(g.z).toVar(), wBok = nie(92, 104, p.x).mul(pas(58, 66, p.x)).mul(wl).mul(0.8).mul(H.x).toVar();
        const gest = doTylu.add(wBok).add(wG.mul(1.1).mul(praca)).mul(nie(0.94, 1.02, y.div(mur))).mul(bok).mul(przedSciana).toVar();
        const goracy = wG.mul(0.75).add(srodek.mul(0.35)).add(miedzy.mul(0.25)).add(g.w.mul(0.2)).clamp(0, 1.1).toVar();
        sum.addAssign(mix(FIOLET, JADRO, goracy).mul(gest).mul(ds).mul(g.w.mul(0.4).add(1)).mul(przejrzysta).mul(0.024));
        wejscie(tw, t, gest, min(ds.mul(los.mul(0.8)), 1.5));      // cofnięcie mniejsze niż ścianka wylotu, inaczej gaz przez nią przecieka
      });
    });
  });
}

const PROBKI_ARKUSZY = 30;
export function arkuszeWsteczne(U) {
  const ZAS = 112;
  return objetosc('arkusze', -96, 92, { y: 34 + ZAS, z: 110 }, ({ O, k, t0, t1, los, wynik, tw }) => {
    const w = U.gaz2.x, L = U.bieg.y, kop = U.struga.w;
    If(w.greaterThan(0.002), () => {
      const ds = t1.sub(t0).div(PROBKI_ARKUSZY).toVar(), sum = vec3(0).toVar(), front = float(ZAS).mul(w.oneMinus().mul(w.oneMinus()).oneMinus()).add(1).toVar();
      Loop(PROBKI_ARKUSZY, ({ i }) => {
        const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), y = abs(p.y).toVar(), az = abs(p.z).toVar();
        // kadłub silnika: dalej promień jest w maszynie
        If(az.lessThan(103).and(y.lessThan(31)), () => { Break(); });
        const s = y.sub(30).max(0).toVar(), xc = float(61.5).sub(s.mul(s.div(s.add(12))).mul(1.45)).toVar(), h = float(6.4).add(s.mul(0.11)).toVar();
        const n = szum(vec3(p.z.mul(0.0105), prad(s, L, 3), p.x.mul(0.004))).rg.toVar(), n2 = szum(vec3(p.z.mul(0.04).add(0.3), prad(s, L, 4), p.x.mul(0.007))).r.toVar(), pk = szum(vec3(p.z.mul(0.007).add(0.5), prad(s, L, 7), 0.4)).g.toVar();
        // uniesiona warga stoi za arkuszem i kieruje go do przodu
        const W = SL.warga, zaWarga = p.x.sub(W.x).mul(Math.sin(W.kat)).add(y.sub(W.r).mul(Math.cos(W.kat))).toVar(), przedWarga = mix(nie(-4.5, -1.2, zaWarga), float(1), pas(45, 50, y)).toVar();
        const poprz = p.x.sub(xc).add(n.x.sub(0.5).mul(s.mul(0.3))).div(h).toVar(), arkusz = exp(poprz.mul(poprz).mul(-2.6)).toVar(), wlokno = exp(abs(n2.sub(0.5)).mul(-15)).mul(1.6).add(pas(0.5, 0.74, pk).mul(0.7)).add(0.3).toVar();
        const okna = mix(cos(p.z.sub(14).mul(6.28318 / 28)).mul(0.35).add(0.65), float(0.85), pas(6, 50, s)).mul(nie(s.mul(0.06).add(80), s.mul(0.1).add(90), az)).toVar();
        const zanik = exp(s.mul(-0.021)).mul(nie(front.mul(0.5).add(n.y.mul(front).mul(0.2)), front.mul(0.84).add(n.y.mul(front).mul(0.16)), s)).mul(pas(0, 3, s)).mul(przedWarga).toVar();
        const gest = arkusz.mul(okna).mul(wlokno).mul(zanik).mul(w).mul(kop.mul(1.4).add(U.bieg.w.mul(0.14)).add(1)).toVar(), goracy = exp(s.mul(-0.045)).mul(1.05).add(wlokno.mul(0.2)).clamp(0, 1.1).toVar();
        sum.addAssign(mix(mix(OGIEN, FIOLET, exp(s.mul(-0.03))), JADRO, goracy).mul(gest));
        wejscie(tw, t, gest, ds.mul(los.mul(0.8)));
      });
      wynik.assign(vec4(sum.mul(ds).mul(0.105).mul(U.moc), 0));
    });
  }, 7, 0.24);
}
