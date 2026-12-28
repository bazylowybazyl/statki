// Drogi i ich latarnie w kernelu wyglądu. Wzory łuków jak w `src/game/ringSzeroki/drogi.js`.
import { If, Loop, abs, clamp, cos, float, int, max, min, mix, sin, smoothstep, uint, vec2, vec3, vec4 } from 'three/tsl';
import { DROGA, KIERUNKI, KOLUMN, KRATKA, LOG_KRATKI, RZEDOW } from '../../game/ringSzeroki/drogi.js';
import { lf, li, l2 } from './terenTSL.js';

const { PI } = Math;

/**
 * `drogi` — bufor vec4 po dwa na kratkę. Zwraca { kolor, krycie, swiatlo } w punkcie (X, D).
 * Nawierzchnia narzuca się na teren, `swiatlo` 0…1 to latarnie uśrednione do oczka.
 */
export function drogiTSL(drogi, X, D, oczko, jednostka) {
  const kolor = vec3(0).toVar(), krycie = float(0).toVar(), swiatlo = float(0).toVar();
  const ci = li(X.shiftRight(uint(LOG_KRATKI))), cj = li(D.shiftRight(uint(LOG_KRATKI)));
  const lok = l2(vec2(float(X.bitAnd(int(KRATKA - 1))), float(D.bitAnd(int(KRATKA - 1)))));
  const adres = (i, j) => j.mul(int(KOLUMN)).add(i.bitAnd(int(KOLUMN - 1))).mul(int(2));
  const droga = float(9e9).toVar(), szer = float(0).toVar(), wzdluz = float(0).toVar();
  Loop(9, ({ i: k }) => {
    const p = li(k.mod(int(3)).sub(int(1))), r = li(k.div(int(3)).sub(int(1))), i = li(ci.add(p)), j = li(cj.add(r));
    If(j.greaterThanEqual(int(0)).and(j.lessThan(int(RZEDOW))), () => {
      const A = drogi.element(adres(i, j)).toVar();
      If(A.z.greaterThan(0), () => {
        const B = drogi.element(adres(i, j).add(int(1))).toVar(), bity = li(int(B.x)), m = l2(lok.sub(vec2(float(p), float(r)).mul(KRATKA)).sub(A.xy));
        KIERUNKI.forEach(([di, dj], n) => {
          If(bity.bitAnd(int(1 << n)).greaterThan(int(0)), () => {
            const C = drogi.element(adres(i.add(int(di)), j.add(int(dj)))).toVar(), v = l2(C.xy.add(vec2(di * KRATKA, dj * KRATKA)).sub(A.xy)), l = lf(v.length());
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

  return { kolor, krycie, swiatlo };
}
