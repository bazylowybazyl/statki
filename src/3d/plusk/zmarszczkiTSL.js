// Krótkie fale w miejscach uderzeń. Pionowy pas tekstury to osobny wycinek tafli.
// RG = wysokość i jej zmiana na podkrok [m], BA = nachylenie do odbić, bez odczytu na CPU.
import { HalfFloatType, LinearFilter, StorageTexture, Vector4 } from 'three/webgpu';
import { Fn, If, Loop, abs, clamp, dot, float, instanceIndex, int, ivec2, length, max, min, mix, smoothstep,
  texture, textureLoad, textureStore, uniform, uniformArray, uvec2, vec2, vec3, vec4 } from 'three/tsl';
import { rndF16, sroundF16 } from '../tsl/zapisF16.js';

export const BOK = 512, OCZKO = 1.25, POLA = 6, IMPULSY = 16, HZ = 60;
const N = BOK * BOK;
const tablica = n => uniformArray(Array.from({ length: n }, () => new Vector4(0, 0, 0, 0)), 'vec4');
function mapa(nazwa) {
  const t = new StorageTexture(BOK, BOK * POLA);
  t.name = nazwa;
  t.type = HalfFloatType;
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}

export function zmarszczkiTSL() {
  const A = mapa('Fale wody'), B = mapa('Fale wody — pół kroku');
  // Wątki idą tylko po czynnych polach. x = numer pasa w teksturze, y = liczba źródeł, z = wyzerować.
  const praca = tablica(POLA), zrodla = tablica(POLA * IMPULSY), ziarno = uniform(0, 'uint');
  const c2 = uniform(0.05);
  function podkrok(we, wy, pierwszy) {
    return Fn(() => {
      const id = int(instanceIndex).toVar(), nr = id.div(int(N)).toVar(), opis = praca.element(nr).toVar();
      const x = id.mod(int(BOK)).toVar(), y = id.div(int(BOK)).mod(int(BOK)).toVar();
      const p = ivec2(x, y.add(int(opis.x).mul(int(BOK)))).toVar();
      const brzeg = min(min(x, y), int(BOK - 1).sub(max(x, y))).toVar();
      const wynik = vec4(0).toVar();
      // Dwa zerowe wiersze oddzielają pola także przy próbkowaniu liniowym.
      If(brzeg.greaterThan(0), () => {
        const h = float(0).toVar(), v = float(0).toVar(), stok = vec2(0).toVar();
        const propaguj = () => {
          const s = textureLoad(we, p).xy.toVar();
          const l = textureLoad(we, p.sub(ivec2(1, 0))).x.toVar(), r = textureLoad(we, p.add(ivec2(1, 0))).x.toVar();
          const d = textureLoad(we, p.sub(ivec2(0, 1))).x.toVar(), g = textureLoad(we, p.add(ivec2(0, 1))).x.toVar();
          // Równanie falowe z tłumieniem. c² = (prędkość · dt / oczko)² < 1/2.
          const lap = l.add(r).add(d).add(g).sub(s.x.mul(4)).toVar();
          const pas = float(1).sub(smoothstep(0, 42, float(brzeg))).toVar();
          v.assign(s.y.add(lap.mul(c2)).mul(float(0.9965).sub(pas.mul(0.19))));
          h.assign(s.x.mul(float(1).sub(pas.mul(0.022))));
          if (!pierwszy) stok.assign(vec2(r.sub(l), g.sub(d)).mul(0.5 / OCZKO));
        };
        if (pierwszy) {
          If(opis.z.lessThan(0.5), propaguj);
          // Zwarty dołek z dodatnim obrzeżem. Całka (4q−1)(1−q)² po dysku jest zerem (q = r²/R²).
          const xy = vec2(x, y).add(0.5 - BOK / 2).mul(OCZKO).toVar();
          Loop(int(opis.y), ({ i }) => {
            const a = zrodla.element(nr.mul(int(IMPULSY)).add(int(i))).toVar(), delta = xy.sub(a.xy).toVar();
            const q = min(1, dot(delta, delta).mul(a.z)).toVar(), w = float(1).sub(q).toVar();
            v.addAssign(a.w.mul(q.mul(4).sub(1)).mul(w).mul(w));
          });
        } else propaguj();
        v.assign(clamp(v, -0.65, 0.65));
        h.assign(clamp(h.add(v), -4, 4));
        const stan = vec4(h, v, stok).toVar();
        wynik.assign(sroundF16(stan, rndF16(instanceIndex, ziarno, pierwszy ? 0 : 1)));
      });
      textureStore(wy, uvec2(p), wynik);
    })().compute(64, [64]).setName(pierwszy ? 'faleWodyNacisk' : 'faleWodyStok');
  }
  const kroki = [podkrok(A, B, true), podkrok(B, A, false)];
  return { A, kroki, praca: praca.array, zrodla: zrodla.array, ziarno, c2 };
}

/** Osie i środki w układzie terenu pod okiem. Jeden odczyt na pole, własna granica szczegółu dla siatki i dla piksela. */
export function obrazZmarszczek(A) {
  const ile = uniform(0, 'int'), ramy = tablica(POLA * 3);
  const zakres = uniform(new Vector4()), grzbiety = new WeakMap();
  const probka = (lok, skala, stok) => {
    const wynik = stok ? vec3(0).toVar() : float(0).toVar();
    const wPolu = lok.x.greaterThan(zakres.x).and(lok.y.greaterThan(zakres.y)).and(lok.x.lessThan(zakres.z)).and(lok.y.lessThan(zakres.w));
    If(ile.greaterThan(0).and(skala.lessThan(10)).and(wPolu), () => {
      Loop(ile, ({ i }) => {
        const j = int(i).mul(3).toVar(), o = ramy.element(j).toVar(), d = lok.sub(o.xyz).toVar();
        const a = ramy.element(j.add(1)).toVar(), b = ramy.element(j.add(2)).toVar();
        const uv = vec2(dot(d, a.xyz), dot(d, b.xyz)).div(BOK * OCZKO).add(0.5).toVar();
        If(max(abs(uv.x.sub(0.5)), abs(uv.y.sub(0.5))).lessThan(0.498).and(abs(d.z).lessThan(500)), () => {
          const w = texture(A, vec2(uv.x, uv.y.add(o.w).div(POLA))).level(0).toVar();
          if (stok) wynik.addAssign(vec3(a.xy.mul(w.z).add(b.xy.mul(w.w)), w.x).mul(a.w));
          else wynik.addAssign(w.x.mul(a.w));
        });
      });
      wynik.mulAssign(float(1).sub(smoothstep(2, 10, skala)));
    });
    return wynik;
  };
  return { ile, zakres: zakres.value, ramy: ramy.array,
    grunt(lok, v) {
      const p = lok.toVar(), war = v.warunki;
      const woda = max(smoothstep(0, 1.8, war.x.negate()), smoothstep(0, 0.0007, war.w.negate())).toVar();
      If(ile.greaterThan(0).and(woda.greaterThan(0)), () => {
        const h = probka(p, length(p.xy).mul(0.0092).add(1), false);
        const dno = min(war.x.add(0.3), smoothstep(0, 0.003, war.w.negate()).mul(-4)).min(0);
        p.z.addAssign(clamp(h.mul(woda), dno, 4));
      });
      return p;
    },
    fale(lok, piksel, u) {
      const fala = probka(lok, piksel, true), s = fala.xy.toVar();
      grzbiety.set(lok, fala);
      s.divAssign(max(1, length(s).mul(1.7)));
      return u.E.mul(s.x).add(u.N.mul(s.y));
    },
    // Grzbiet łapie światło, a na stromym zboczu widać strzępki piany. Ta sama próbka co w normalnej.
    barwa(lok, barwa, slonce, woda, mikro, cien) {
      const f = grzbiety.get(lok);
      if (!f) return barwa;
      const kolor = barwa.toVar();
      If(ile.greaterThan(0).and(f.z.greaterThan(0.015)).and(woda.greaterThan(0)), () => {
        const dzien = smoothstep(-0.15, 0.42, slonce.z).mul(cien.mul(0.66).add(0.34));
        const grzbiet = smoothstep(0.015, 0.46, f.z), stok = smoothstep(0.02, 0.23, length(f.xy));
        const piana = stok.mul(smoothstep(-0.16, 0.38, mikro)).mul(0.32);
        const biel = vec3(0.48, 0.81, 0.93).mul(dzien);
        kolor.assign(mix(kolor, biel, grzbiet.mul(piana.add(0.075)).mul(woda).mul(dzien)));
      });
      return kolor;
    }
  };
}
