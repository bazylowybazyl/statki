// Ulice, place, drogi i światła osad w kernelu wyglądu. Wzory kwartałów i dróg jak w `src/game/ringSzeroki/osady.js`.
import { If, Loop, abs, clamp, cos, float, int, max, min, mix, sin, smoothstep, uint, vec2, vec3, vec4 } from 'three/tsl';
import { DROGA, KIERUNKI, KOLUMN, KRATKA, KW, KWARTAL, LOG_KRATKI, POL_ULICY, RZEDOW, UGIECIE } from '../../game/ringSzeroki/osady.js';
import { lf, li, l2 } from './terenTSL.js';

const { PI } = Math;

/**
 * `osady` — bufor vec4 po dwa na kratkę. Zwraca { kolor, krycie, swiatlo, zabudowa } w punkcie (X, D).
 * Pokrycie ulic narzuca się na teren, `swiatlo` 0…1 to latarnie i okna uśrednione do oczka.
 */
export function osadyTSL(osady, X, D, oczko, jednostka, szumy) {
  const kolor = vec3(0).toVar(), krycie = float(0).toVar(), swiatlo = float(0).toVar(), zabudowa = float(0).toVar();
  const ci = li(X.shiftRight(uint(LOG_KRATKI))), cj = li(D.shiftRight(uint(LOG_KRATKI)));
  const lok = l2(vec2(float(X.bitAnd(int(KRATKA - 1))), float(D.bitAnd(int(KRATKA - 1)))));
  const adres = (i, j) => j.mul(int(KOLUMN)).add(i.bitAnd(int(KOLUMN - 1))).mul(int(2));
  const naj = float(9e9).toVar(), wsp = vec2(0).toVar(), A0 = vec4(0).toVar(), B0 = vec4(0).toVar();
  const droga = float(9e9).toVar(), szer = float(0).toVar(), wzdluz = float(0).toVar();
  Loop(9, ({ i: k }) => {
    const p = li(k.mod(int(3)).sub(int(1))), r = li(k.div(int(3)).sub(int(1))), i = li(ci.add(p)), j = li(cj.add(r));
    If(j.greaterThanEqual(int(0)).and(j.lessThan(int(RZEDOW))), () => {
      const A = osady.element(adres(i, j)).toVar();
      If(A.z.greaterThan(0), () => {
        const B = osady.element(adres(i, j).add(int(1))).toVar(), bity = li(int(B.x)), m = l2(lok.sub(vec2(float(p), float(r)).mul(KRATKA)).sub(A.xy));
        const od = lf(m.length().mul(jednostka).div(A.z));
        If(od.lessThan(naj), () => { naj.assign(od); wsp.assign(m.mul(jednostka)); A0.assign(A); B0.assign(B); });
        KIERUNKI.forEach(([di, dj], n) => {
          If(bity.bitAnd(int(1 << n)).greaterThan(int(0)), () => {
            const C = osady.element(adres(i.add(int(di)), j.add(int(dj)))).toVar(), v = l2(C.xy.add(vec2(di * KRATKA, dj * KRATKA)).sub(A.xy)), l = lf(v.length());
            const t = lf(m.dot(v).div(l.mul(l)));
            If(t.greaterThan(0).and(t.lessThan(1)), () => {
              const reszta = (a, b) => lf(B.z.mul(a).mod(b).div(b - 1).sub(.5));
              const f = lf(reszta(n + 1, 97).mul(.22).mul(sin(t.mul(PI))).add(reszta(n + 3, 89).mul(.13).mul(sin(t.mul(2 * PI)))));
              const w = lf(float(bity.shiftRight(uint(4 + n)).bitAnd(int(1))).mul(DROGA[1] - DROGA[0]).add(DROGA[0]).mul(.5)), e = lf(abs(m.x.mul(v.y.negate()).add(m.y.mul(v.x)).div(l).sub(f.mul(l))).mul(jednostka).sub(w));
              If(e.lessThan(droga), () => { droga.assign(e); szer.assign(w); wzdluz.assign(t.mul(l).mul(jednostka)); });
            });
          });
        });
      });
    });
  });

  // Drogi: jasny asfalt, pobocze, na głównych pas zieleni. Lampy stoją co 90 m po obu stronach.
  const pokrywa = (e, w) => clamp(oczko.mul(.5).sub(e).div(oczko), 0, 1).mul(clamp(w.mul(2).div(oczko), 0, 1).mul(.6).add(.4));
  If(droga.lessThan(oczko.mul(2)), () => {
    const c = lf(pokrywa(droga, szer)), glowna = lf(smoothstep(10, 14, szer));
    kolor.assign(mix(vec3(.155, .150, .142), vec3(.090, .115, .055), glowna.mul(smoothstep(4.5, 2, droga.add(szer))).mul(smoothstep(14, 6, oczko))));
    krycie.assign(c);
    const lampa = lf(mix(cos(wzdluz.mul(2 * PI / 64)).mul(.5).add(.5).pow(10).mul(1.9).add(.35), 1, smoothstep(5, 14, oczko)));
    swiatlo.assign(c.mul(glowna.mul(.15).add(.03)).mul(lampa));
  });

  // Osada: kwartały z ulicami. Z daleka zlewają się w jasną plamę dachów.
  If(naj.lessThan(1.25), () => {
    const c = lf(cos(A0.w)), s = lf(sin(A0.w)), q = l2(vec2(wsp.x.mul(c).add(wsp.y.mul(s)), wsp.y.mul(c).sub(wsp.x.mul(s)))), K = vec2(...KWARTAL), fz = lf(B0.z.mod(7));
    q.addAssign(vec2(sin(q.y.mul(2 * PI / UGIECIE[0][1]).add(UGIECIE[0][2]).add(fz)).mul(UGIECIE[0][0]), sin(q.x.mul(2 * PI / UGIECIE[1][1]).add(UGIECIE[1][2]).add(fz.mul(2))).mul(UGIECIE[1][0])));
    const uv = l2(q.div(K).floor()), f = l2(q.sub(uv.mul(K))), rr = lf(uv.add(.5).mul(K).length().div(A0.z));
    const h = skrotZ(int(uv.x), int(uv.y), uint(B0.z)), l0 = lf(float(h.bitAnd(uint(1023))).div(1023)), l = lf(float(h.shiftRight(uint(10)).bitAnd(uint(1023))).div(1023));
    const jest = rr.add(l0.sub(.5).mul(.42)).lessThanEqual(.86), r = lf(rr.add(l.sub(.5).mul(.3))), rodz = B0.y;
    const kw = float(KW.domy).toVar();
    If(rodz.lessThan(1.5), () => { kw.assign(l.lessThan(.10).select(float(KW.park), float(KW.domy))); })
      .ElseIf(l.greaterThan(.90), () => { kw.assign(KW.park); })
      .ElseIf(rodz.lessThan(2.5), () => { kw.assign(r.lessThan(.24).select(l.lessThan(.30).select(float(KW.blok), float(KW.pierzeje)), r.lessThan(.52).select(float(KW.pierzeje), float(KW.domy)))); })
      .Else(() => { kw.assign(r.lessThan(.26).select(l.lessThan(.55).select(float(KW.wieze), float(KW.blok)), r.lessThan(.60).select(l.lessThan(.16).select(float(KW.blok), float(KW.pierzeje)), r.lessThan(.74).select(float(KW.pierzeje), float(KW.domy))))); });
    If(jest, () => {
      const doUlicy = lf(min(min(f.x, K.x.sub(f.x)), min(f.y, K.y.sub(f.y))).sub(POL_ULICY)), ulica = lf(pokrywa(doUlicy, float(POL_ULICY * .5)));
      const domki = kw.equal(KW.domy), park = kw.equal(KW.park);
      const plac = park.select(vec3(.060, .098, .034), domki.select(mix(vec3(.105, .135, .052), vec3(.15, .14, .10), clamp(szumy.x.add(.4), 0, 1)), vec3(.200, .186, .165)));
      // Dachy pod prawdziwymi domami: widać je tam, gdzie domów już nie rysujemy.
      const dach = lf(domki.select(prost(f, K, 43, 3, 27, [16, 13]), kw.equal(KW.pierzeje).select(prost(f, K, 32.5, 4, 31, [15, 12]), smoothstep(6, -6, max(abs(f.x.sub(K.x.mul(.5))).sub(50), abs(f.y.sub(K.y.mul(.5))).sub(34))))).mul(park.select(float(0), float(1))));
      const barwaDachu = mix(vec3(.275, .245, .215), vec3(.30, .165, .115), domki.select(smoothstep(.35, .5, l), float(0)));
      const blisko = lf(smoothstep(70, 30, oczko)), srednio = mix(plac, barwaDachu, domki.select(float(.22), park.select(float(0), float(.48)))).mul(.9);
      const wzor = mix(mix(plac, barwaDachu, dach), vec3(.118, .116, .114), ulica);
      kolor.assign(mix(srednio, wzor, blisko)); krycie.assign(max(krycie, 1)); zabudowa.assign(1);
      // Latarnie co 38 m przy krawężniku, z daleka średnia ulicy i okien.
      const na = lf(min(f.x, K.x.sub(f.x)).lessThan(min(f.y, K.y.sub(f.y))).select(f.y, f.x)), rytm = lf(cos(na.sub(19).mul(2 * PI / 38)).mul(.5).add(.5).pow(5));
      const lampy = lf(ulica.mul(rytm.mul(.95).add(.05))), gesto = lf(domki.select(float(.11), park.select(float(.05), float(.24))));
      swiatlo.assign(max(swiatlo, mix(gesto, lampy, blisko).mul(rodz.mul(.12).add(.50))));
    });
  });
  return { kolor, krycie, swiatlo, zabudowa };
}

/** Rząd prostokątów dachów: `n` co `krok` m po obu stronach środka w odległości `y`. */
function prost(f, K, krok, n, y, [px, py]) {
  const x = f.x.sub(K.x.mul(.5)).div(krok).add(n / 2), a = abs(x.fract().sub(.5)).mul(krok).sub(px), b = abs(abs(f.y.sub(K.y.mul(.5))).sub(y)).sub(py);
  return smoothstep(3, -3, max(a, b)).mul(x.greaterThan(0).and(x.lessThan(n)).select(float(1), float(0)));
}
/** Skrót z solą z bufora (nie ze stałej). */
function skrotZ(i, j, sol) {
  const k = uint(0).toVar();
  k.assign(uint(i).mul(uint(1597334677)).bitXor(uint(j).mul(uint(3812015801))).bitXor(sol));
  k.assign(k.bitXor(k.shiftRight(uint(16))).mul(uint(0x7feb352d)));
  k.assign(k.bitXor(k.shiftRight(uint(15))).mul(uint(0x846ca68b)));
  k.assign(k.bitXor(k.shiftRight(uint(16))));
  return k;
}
