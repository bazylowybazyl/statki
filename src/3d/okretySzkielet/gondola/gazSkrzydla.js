// GAZ SILNIKA-SKRZYDŁA MARSA (`brylySkrzydla.js`): plazma w poprzecznej komorze za oknem, płaska wstęga z głębokiego wylotu i dwa arkusze
// gazu wstecznego. Te same wzory liczą krótszy silnik boczny: wymiary przychodzą w `C` (`SK` albo `SB`). Arkusze są cienkie i ślizgają się tuż nad kadłubem, więc promień nie zbiera próbek, tylko trafia w powierzchnię: ostro i tanio.
import { If, Loop, abs, cos, exp, float, max, min, mix, sqrt, vec3, vec4 } from 'three/tsl';
import { lamana, nie, objetosc, pas, prad, szum, wejscie } from './gaz.js';
import { OGIEN } from './gazSzeroki.js';
import { pikselNaOdleglosc } from './piksel.js';
import { SK } from './brylySkrzydla.js';

// głębszy fiolet niż w gondolach: na obrazie wzorcowym struga jest ciemna, a jasne są tylko smugi i brzeg
const FIOLET = vec3(0.27, 0.065, 1.05), JADRO = vec3(1.2, 0.78, 1.6);

const PROBKI_KOMORY = 12;
export function komoraPoprzeczna(U, C = SK) {
  const KOM = C.okno, g = U.gaz, fc = U.fazy.x, fg = U.fazy.y, R = KOM.r;
  return objetosc('okno', KOM.x - R, KOM.x + R, { y: R, z: C.gaz.komora, y0: KOM.y }, ({ O, k, t0, t1, los, wynik, tw }) => {
    // cięciwa walca wzdłuż Z
    const ox = O.x.sub(KOM.x).toVar(), oy = O.y.sub(KOM.y).toVar(), a = max(k.x.mul(k.x).add(k.y.mul(k.y)), 1e-6).toVar(), b = ox.mul(k.x).add(oy.mul(k.y)).toVar(), D = b.mul(b).sub(a.mul(ox.mul(ox).add(oy.mul(oy)).sub(R * R))).toVar();
    If(D.greaterThan(0).and(g.x.greaterThan(0.002)), () => {
      const q = sqrt(D).toVar(), s0 = max(t0, b.negate().sub(q).div(a)).toVar(), s1 = min(t1, b.negate().add(q).div(a)).toVar(), sum = vec3(0).toVar();
      If(s1.greaterThan(s0), () => {
        const ds = s1.sub(s0).div(PROBKI_KOMORY).toVar();
        Loop(PROBKI_KOMORY, ({ i }) => {
          const t = s0.add(ds.mul(float(i).add(los))).toVar(), x = ox.add(k.x.mul(t)).toVar(), y = oy.add(k.y.mul(t)).toVar(), z = O.z.add(k.z.mul(t)).toVar(), az = abs(z).toVar(), r = sqrt(x.mul(x).add(y.mul(y))).toVar();
          // plazma rodzi się w środku komory i biegnie na boki; rozruch zapala ją od środka
          const n = szum(vec3(x.mul(0.03), y.mul(0.03), az.mul(0.011).sub(fg.mul(96 / 1024)))).rg.toVar(), n2 = szum(vec3(x.mul(0.07).add(0.3), y.mul(0.07), az.mul(0.02).sub(fg.mul(160 / 1024)))).r.toVar();
          const zyla = exp(abs(n.x.sub(0.5)).mul(-16)).mul(0.8).add(exp(abs(n2.sub(0.5)).mul(-15)).mul(0.55)).toVar(), cialo = nie(0.72, 1.0, r.div(R).add(n.y.sub(0.5).mul(0.18))).toVar(), ex = x.sub(n.x.sub(0.5).mul(3)).toVar(), ey = y.sub(n.y.sub(0.5).mul(3)).toVar();
          const r2 = ex.mul(ex).add(ey.mul(ey)).toVar(), rdzen = exp(r2.mul(-0.42)).toVar(), aura = exp(r2.mul(-0.055)).toVar(), fala = cos(az.div(27).sub(fc).mul(6.28318)).mul(0.5).add(0.5).pow(4).toVar(), zaplon = exp(az.mul(az).mul(-0.012)).toVar(), czolo = nie(-6, 0, az.sub(g.y.mul(C.gaz.czolo))).toVar();
          const gest = cialo.mul(0.1).add(zyla.mul(cialo).mul(0.34)).add(aura.mul(0.42)).add(rdzen.mul(1.9)).mul(fala.mul(0.75).add(0.7).add(zaplon.mul(0.6))).mul(czolo).mul(g.x).toVar(), goracy = rdzen.mul(1.05).add(zyla.mul(0.2)).add(zaplon.mul(rdzen).mul(0.3)).add(g.w.mul(0.2)).clamp(0, 1.15).toVar();
          sum.addAssign(mix(FIOLET, JADRO, goracy).mul(gest));
          wejscie(tw, t, gest, min(ds.mul(los.mul(0.8)), 0.6));
        });
        wynik.assign(vec4(sum.mul(ds).mul(0.2).mul(U.moc), 0));
      });
    });
  }, 5, 0.2);
}

const PROBKI_CIALA = 10;
/**
 * Wstęga ma kilka metrów grubości przy dwustu szerokości, więc próbki wzdłuż promienia nie trafiałyby w jej smugi. Składa się z trzech części:
 * warstwy smug liczone w miejscu, gdzie promień przebija ich płaszczyznę, miękkie ciało z kilku próbek i jasna listwa plazmy przy krawędzi wylotu.
 */
export function wstegaSkrzydla(U, C = SK) {
  const X0 = C.gardziel.x + 1, RUFA = C.rufa, HZ = C.gaz.hz, g = U.gaz, H = U.gaz2, Q = U.struga, V = U.bieg, dl = float(80).add(Q.z.mul(340)).add(g.w.mul(280)).mul(V.z.mul(0.4).add(1));
  return objetosc('wstega', X0, float(RUFA).add(dl), { y: 24, z: C.gaz.pudlo }, ({ O, k, t0, t1, los, wynik, tw }) => {
    const DL = dl.toVar(), sum = vec3(0).toVar(), mocS = Q.z.mul(g.w.mul(0.55).add(1)).mul(V.z.mul(1.1).add(V.w.mul(0.15)).add(1)).toVar(), mocW = g.z.mul(g.w.mul(0.4).add(1)).mul(V.z.mul(0.8).add(1)).toVar();
    const ky = max(abs(k.y), 0.03).mul(k.y.lessThan(0).select(float(-1), float(1))).toVar(), gr = min(float(1).div(max(abs(k.y), 0.03)), 6).toVar();
    // struga istnieje między czołem, które wylatuje z dyszy, a ogonem, który odrywa się po zgaszeniu
    const zyje = (d, strz) => nie(-60, 0, d.sub(Q.x).add(strz)).mul(pas(-60, 0, d.sub(Q.y).add(strz.mul(0.6)))), zanik = (f) => f.oneMinus().pow(1.15).mul(exp(f.mul(-0.7)));
    If(mocS.add(mocW).greaterThan(0.002), () => {
      for (const [w, waga] of [[-1, 0.2], [-0.35, 0.3], [0.35, 0.3], [1, 0.2]]) {
        const t = float(w * 3).sub(O.y).div(ky).toVar(), hs = (tt) => { const d = O.x.add(k.x.mul(tt)).sub(RUFA); return d.lessThan(0).select(float(2.2), min(d.mul(0.022).add(2.6), 9)); };
        t.assign(hs(t).mul(w).sub(O.y).div(ky)); t.assign(hs(t).mul(w).sub(O.y).div(ky));
        const p = O.add(k.mul(t)).toVar(), d = p.x.sub(RUFA).toVar(), f = d.div(DL).clamp(0, 1).toVar(), wSrodku = d.lessThan(0).toVar(), az = abs(p.z).toVar(), jest = pas(-0.5, 0.5, t.sub(t0)).mul(pas(-0.5, 0.5, t1.sub(t))).toVar();
        const hz = wSrodku.select(mix(float(C.gardziel.hz), float(HZ), p.x.sub(X0).div(RUFA - X0).clamp(0, 1)), float(HZ).mul(f.mul(-0.07).add(1))).toVar(), z = p.z.mul(float(HZ).div(hz)).toVar();
        const n = szum(vec3(z.mul(0.012), w * 0.2 + 0.3, prad(d, V.x, 2))).rg.toVar(), n2 = szum(vec3(z.mul(0.055).add(n.x.mul(0.02)), w * 0.31 + 0.5, prad(d, V.x, 1))).r.toVar(), n3 = szum(vec3(z.mul(0.16).add(0.37), w * 0.23 + 0.1, prad(d, V.x, 1))).g.toVar(), px = max(t, 1).mul(pikselNaOdleglosc()).toVar(), pk = szum(vec3(z.mul(0.004), 0.71, prad(d, V.x, 3))).g.toVar();
        const linie = mix(float(0.14), exp(abs(n2.sub(0.5)).mul(-24)), nie(0.35, 1.5, px)).toVar(), igly = mix(float(0.1), pas(0.6, 0.8, n3), nie(0.15, 0.7, px)).toVar(), smugi = linie.mul(pas(0.38, 0.66, n.x).mul(1.25).add(0.12)).add(igly.mul(pas(0.45, 0.7, n.y).mul(1.1).add(0.1))).add(0.075).mul(pas(0.42, 0.75, pk).mul(0.7).add(0.72)).toVar();
        const bok = nie(-3, 0.5, az.sub(hz)).toVar(), brzeg = exp(az.sub(hz.mul(0.985)).div(1.7).pow2().negate()).mul(nie(0, 0.8, f)).toVar();
        const przedSciana = mix(float(1), nie(62, 65.5, p.x), pas(0.35, 0.8, H.z)).toVar(), wG = exp(p.x.sub(28).pow2().mul(-0.012)).toVar();
        const sila = wSrodku.select(mocW.mul(wG.mul(1.2).add(0.24)).mul(przedSciana), mocS.mul(zanik(f)).mul(zyje(d, n.x.sub(0.5).mul(80).add(n3.sub(0.5).mul(60)))).mul(exp(d.max(0).mul(-0.03)).mul(0.5).add(1))).toVar();
        const gest = smugi.mul(bok).add(brzeg.mul(1.5)).mul(sila).mul(waga).mul(jest).toVar(), goracy = exp(d.max(0).mul(-0.03)).mul(0.3).add(linie.mul(0.5)).add(igly.mul(0.4)).add(brzeg.mul(0.3)).clamp(0, 1.1).toVar();
        const chlod = mix(FIOLET, OGIEN, pas(0.35, 0.95, f).mul(0.28)).toVar();
        sum.addAssign(mix(chlod, JADRO, goracy).mul(gest).mul(gr).mul(0.62));
        wejscie(tw, t, gest);
      }
      // miękkie ciało: grubość widoczna przy patrzeniu wzdłuż wstęgi
      const ds = t1.sub(t0).div(PROBKI_CIALA).toVar();
      Loop(PROBKI_CIALA, ({ i }) => {
        const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), d = p.x.sub(RUFA).toVar(), f = d.div(DL).clamp(0, 1).toVar(), hy = min(d.max(0).mul(0.02).add(4.5), 11).toVar();
        const gest = exp(p.y.div(hy).pow2().negate()).mul(nie(-10, 2, abs(p.z).sub(HZ))).mul(pas(-14, 4, d)).mul(zanik(f)).mul(zyje(d, float(0))).mul(mocS).toVar();
        sum.addAssign(mix(FIOLET, JADRO, exp(d.max(0).mul(-0.04)).mul(0.3)).mul(gest).mul(min(ds, 40)).mul(0.0045));
        wejscie(tw, t, gest.mul(0.2), ds.mul(los.mul(0.8)));
      });
      // listwa plazmy na krawędzi wylotu: najkrótsza odległość promienia od osi
      const ox = O.x.sub(RUFA - 4).toVar(), k2 = max(k.x.mul(k.x).add(k.y.mul(k.y)), 1e-4).toVar(), ts = ox.mul(k.x).add(O.y.mul(k.y)).div(k2).negate().toVar(), D = ox.mul(k.y).sub(O.y.mul(k.x)).toVar(), D2 = D.mul(D).div(k2).toVar(), az = abs(O.z.add(k.z.mul(ts))).toVar();
      const koniec = nie(...C.gaz.listwa, az).toVar(), listwa = exp(D2.mul(-0.24).div(koniec.mul(0.8).add(0.2))).mul(1.7).add(exp(D2.mul(-0.025)).mul(0.26)).mul(koniec).mul(mocW).mul(min(float(1).div(sqrt(k2)), 3)).mul(pas(-0.5, 0.5, ts.sub(t0))).toVar();
      sum.addAssign(mix(FIOLET, JADRO, exp(D2.mul(-0.2)).mul(1.05)).mul(listwa).mul(1.5));
      wejscie(tw, ts, listwa.mul(0.3));
    });
    // hamowanie: gaz kłębi się przed zamkniętą ścianą i ucieka do szczelin
    If(H.x.greaterThan(0.002), () => {
      const ds = t1.sub(t0).div(PROBKI_CIALA).toVar();
      Loop(PROBKI_CIALA, ({ i }) => {
        const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), n = szum(vec3(p.z.mul(0.018), p.y.mul(0.04), prad(p.x, V.x, 4))).r.toVar(), gest = nie(52, 64, p.x).mul(nie(8, 20, abs(p.y))).mul(nie(-10, 0, abs(p.z).sub(HZ - 6))).mul(exp(abs(n.sub(0.5)).mul(-13)).mul(0.8).add(0.35)).mul(H.x).toVar();
        sum.addAssign(mix(FIOLET, JADRO, float(0.35)).mul(gest).mul(ds).mul(0.018)); wejscie(tw, t, gest, min(ds.mul(los.mul(0.8)), 1.5));
      });
    });
    wynik.assign(vec4(sum.mul(U.moc), 0));
  }, 6, 0.22);
}

/** Dolna krawędź brody przy szczelinie [z, −y]. */
const BRODA = [[0, 48], [58, 46.4], [109, 43]];
/**
 * Pokład, nad którym leci gaz, za brzegami szczeliny (odczyt z płyt Olimpu, metry silnika): rowek przy gondoli i jej barki. Smuga skacze nad rowkiem,
 * zamiast do niego wpadać.
 */
const POKLAD = [[0, 84], [33, 87.6], [53, 90.6], [87, 96], [107, 90], [133, 82], [150, 79], [175, 81], [205, 85], [240, 88]];
export function arkuszeSkrzydla(U, C = SK) {
  const Q = C.szczelina, ZAS = 135, XG = Q.gora[0] + 1, XD = Q.dol ? Q.dol[0] + 1 : XG, DACH = C === SK ? POKLAD : C.gora, [sa, sb] = Q.skos, wznos = Q.burta || 0.12;
  // zewnętrzny brzeg smugi po całej drodze i wierzch pudła
  const zMax = Q.brzeg + ZAS * (sa + sb * Q.brzeg) / Math.sqrt(1 + (sa + sb * Q.brzeg) ** 2) + 12, yMax = Math.max(...DACH.map((p) => p[1])) + 8 + ZAS * wznos, yMin = Q.dol ? -118 : Math.min(...DACH.map((p) => p[1])) - 6;
  return objetosc('arkusze', XG - ZAS, XD + 2, { y: (yMax - yMin) / 2, z: zMax, y0: (yMax + yMin) / 2 }, ({ O, k, t0, t1, los, wynik, tw }) => {
    const w = U.gaz2.x, L = U.bieg.y, kop = U.struga.w;
    If(w.greaterThan(0.002), () => {
      const front = float(ZAS).mul(w.oneMinus().mul(w.oneMinus()).oneMinus()).add(1).toVar();
      // odległość od powierzchni arkusza: górny leży nad pokładem, dolny pod brodą, oba lekko odchodzą od kadłuba
      const F = (dol) => (t) => { const p = O.add(k.mul(t)), az = abs(p.z); return dol ? p.y.negate().sub(lamana(BRODA, az).add(4)).sub(float(XD).sub(p.x).mul(0.52)) : p.y.sub(lamana(DACH, az).add(4.4)).sub(float(XG).sub(p.x).mul(wznos)); };
      const arkusz = (dol) => {
        const f = F(dol), t = t0.add(t1).mul(0.5).toVar(), n1 = float(1).toVar();
        for (let i = 0; i < 5; i++) { const a = f(t).toVar(); n1.assign(f(t.add(1.5)).sub(a).div(1.5)); const m = max(abs(n1), 0.02).mul(n1.lessThan(0).select(float(-1), float(1))); t.assign(t.sub(a.div(m)).clamp(t0, t1)); }
        const blad = abs(f(t)).toVar(), gr = min(float(1).div(max(abs(n1), 0.02)), 7).toVar(), sum = vec3(0).toVar(), ile = float(0).toVar();
        for (const [warstwa, waga] of [[-0.8, 0.28], [0, 0.5], [1, 0.3]]) {
          const p = O.add(k.mul(t)).toVar(), dx = float(dol ? XD : XG).sub(p.x).toVar(), az = abs(p.z).toVar(), brzeg = az.sub(dx.mul(0.03));
          let bok, d = dx, zz = p.z.add(k.z.mul(gr).mul(warstwa * 1.6)).toVar();
          if (!dol && sa) {
            // skos na boki: `z0` — miejsce w szczelinie, z którego przyleciał gaz, `d` — droga wzdłuż strugi; szumy obu burt są przesunięte, żeby nie były lustrem
            const poprzek = dx.max(0).mul(sb).add(1).toVar(), z0 = az.sub(dx.max(0).mul(sa)).div(poprzek).toVar(), T = z0.clamp(0, Q.brzeg + 6).mul(sb).add(sa).toVar();
            zz = abs(zz).sub(dx.max(0).mul(sa)).div(poprzek).add(p.z.lessThan(0).select(float(61.7), float(0))).toVar();
            d = dx.mul(sqrt(T.mul(T).add(1))).toVar();
            bok = pas(Q.srodek - 1, Q.srodek + 5, z0.add(d.max(0).mul(0.02))).mul(nie(Q.brzeg - 7, Q.brzeg + 3, z0)).toVar();
          } else bok = (dol ? nie(100, 110, brzeg) : nie(Q.brzeg - 7, Q.brzeg + 2, brzeg)).toVar();
          const n = szum(vec3(zz.mul(0.011), warstwa * 0.21 + 0.4, prad(d, L, 2))).rg.toVar(), n2 = szum(vec3(zz.mul(0.052), warstwa * 0.33 + 0.1, prad(d, L, 3))).r.toVar(), n3 = szum(vec3(zz.mul(0.13), warstwa * 0.17 + 0.7, prad(d, L, 2))).g.toVar(), px = max(t, 1).mul(pikselNaOdleglosc()).toVar();
          const smugi = mix(float(0.2), exp(abs(n2.sub(0.5)).mul(-15)), nie(0.4, 1.6, px)).mul(0.9).add(mix(float(0.2), pas(0.52, 0.72, n3), nie(0.2, 0.8, px)).mul(0.8)).add(0.2).toVar(), zanik = exp(d.mul(-0.019)).mul(nie(front.mul(0.6).add(n.x.mul(front).mul(0.2)), front.mul(0.86).add(n.x.mul(front).mul(0.14)), d)).mul(pas(-1.5, 1, d)).toVar();
          const kreska = exp(d.mul(d).mul(-0.05)).mul(1.5).toVar(), gest = smugi.mul(zanik).add(kreska.mul(pas(-1.5, 0.5, d))).mul(bok).mul(waga).mul(w).mul(kop.mul(1.3).add(U.bieg.w.mul(0.12)).add(1)).toVar();
          const goracy = exp(d.mul(-0.05)).mul(0.85).add(smugi.mul(0.16)).clamp(0, 1.1).toVar();
          sum.addAssign(mix(FIOLET, JADRO, goracy).mul(gest).mul(gr)); ile.addAssign(gest);
        }
        const jest = nie(0.6, 1.6, blad).toVar();
        return { sum: sum.mul(jest).toVar(), ile: ile.mul(jest).toVar(), t };
      };
      const A = arkusz(false);
      if (!Q.dol) { wynik.assign(vec4(A.sum.mul(0.36).mul(U.moc), 0)); wejscie(tw, A.t, A.ile); return; }
      // między arkuszami stoi kadłub: liczy się tylko bliższy
      const B = arkusz(true), aBlizej = A.t.lessThan(B.t).toVar(), pA = A.ile.greaterThan(0.004).and(aBlizej.or(B.ile.lessThan(0.004))).toVar();
      wynik.assign(vec4(pA.select(A.sum, B.sum).mul(0.36).mul(U.moc), 0));
      wejscie(tw, pA.select(A.t, B.t), pA.select(A.ile, B.ile));
    });
  }, 7, 0.24);
}
