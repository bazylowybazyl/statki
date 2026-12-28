// Druk pod głowicą na karcie: lustro `chwilaDruku` z `src/game/cityBuilder/glowicaDruku.js` (tam opis i układ punktu; zgodność
// pilnuje `tests/budowaDrukGlowica.test.mjs`). Opisy druków leżą w jednej tablicy uniformów wspólnej dla ścian, szyb i wnętrz:
// budynek w rekordzie partii ma tylko numer druku (`iBmC.z`, 1 … `DRUKOW`; 0 — gotowy).
//
// TABELA przejazdów (warstwy i ich części, `zapiszTabele`) to wiersz tekstury na numer druku. Czyta ją `textureLoad` bez próbnika, bo
// materiał budowli i grunt mają próbniki zajęte. Wysyła się tylko wtedy, gdy na numer wchodzi inna tabela.
import { DataTexture, FloatType, NearestFilter, RGBAFormat, Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, float, floor, int, ivec2, max, mix, select, sign, sqrt, step, textureLoad, uniform, uniformArray, vec4 } from 'three/tsl';
import { GLOWICA, LICZB_OPISU, PLASTROW, TEKSELI, TRYB, zapiszOpis, zapiszTabele } from '../../src/game/cityBuilder/glowicaDruku.js';

/** Miejsc na opisy druku: 8 drukarek, budowle i parki stawiane przez gracza, ostatnie na czekanie (`numeryDruku.js`). */
export const DRUKOW = 32;
const WEKTOROW = LICZB_OPISU / 4;
const opis = uniformArray(Array.from({ length: DRUKOW * WEKTOROW }, () => new Vector4(0, 0, 1, 1)), 'vec4').setName('opisDruku');
/** Czas wzrostu [s] (czas symulacji strony budowy — pauza stoi, 3× biegnie szybciej). */
export const uCzasDruku = uniform(0);

const daneTabel = new Float32Array(TEKSELI * DRUKOW * 4), wTabeli = new Array(DRUKOW).fill(null);
export const tabeleDruku = new DataTexture(daneTabel, TEKSELI, DRUKOW, RGBAFormat, FloatType);
tabeleDruku.name = 'tabele druku'; tabeleDruku.minFilter = tabeleDruku.magFilter = NearestFilter; tabeleDruku.generateMipmaps = false; tabeleDruku.needsUpdate = true;

const _d = new Float64Array(LICZB_OPISU);
/** Opis druku `D` pod numer `nr` (1 … `DRUKOW`). */
export function ustawOpisDruku(nr, D) {
  zapiszOpis(D, _d);
  for (let i = 0; i < WEKTOROW; i++) opis.array[(nr - 1) * WEKTOROW + i].fromArray(_d, i * 4);
  if (D.P && wTabeli[nr - 1] !== D.P) { wTabeli[nr - 1] = D.P; zapiszTabele(D.P, daneTabel, (nr - 1) * TEKSELI * 4); tabeleDruku.needsUpdate = true; }
}

/** Lustro `drogaPrzejazdu` i `czasNaDrodze`: rozpęd, równa jazda, hamowanie. */
const E = GLOWICA.rozped, V = 1 / (1 - E), K = V * E / 2;
const droga = (q) => select(q.lessThan(E), q.mul(q).mul(V / (2 * E)), select(q.greaterThan(1 - E), float(1).sub(q.oneMinus().mul(q.oneMinus()).mul(V / (2 * E))), q.sub(E / 2).mul(V)));
const czasNaDrodze = (y) => select(y.lessThan(K), sqrt(y.mul(2 * E / V)), select(y.greaterThan(1 - K), float(1).sub(sqrt(y.oneMinus().max(0).mul(2 * E / V))), y.div(V).add(E / 2)));
/**
 * Druk w punkcie `p` (układ modelu przed gięciem) budynku o numerze `nr`: { jest (0 / 1 — już stoi), pod (metry za czołem warstwy,
 * −1 przed nim, 99 w dawnych warstwach), wiek (sekundy od przejścia głowicy), rosnie (0 — rozbiórka) }.
 */
export function drukWPunkcie(nr, p, czas = uCzasDruku) {
  const w4 = Fn(() => {
    const wiersz = int(clamp(nr, 1, DRUKOW).sub(0.5)).toVar(), od = wiersz.mul(WEKTOROW).toVar();
    const A = opis.element(od).toVar(), B = opis.element(od.add(1)).toVar();
    const teksel = (i) => textureLoad(tabeleDruku, ivec2(i, wiersz)).setSampler(false);
    const post = clamp(czas.sub(A.x).mul(A.y), 0, 1).toVar(), tempo = max(abs(A.y), 1e-6).toVar();
    const postP = p.z.div(A.z).toVar(), za = post.sub(postP).mul(A.z).toVar();        // pozioma linia (dawny wygląd, budowle)
    // gotowy budynek i linia nie czytają tabeli
    If(nr.greaterThan(0.5).and(B.w.lessThan(TRYB.linia - 0.5)), () => {
      const dx = p.x.sub(B.y).toVar(), dy = p.y.sub(B.z).toVar(), a = mix(dx, dy, B.x).toVar(), l = mix(dy, dx.negate(), B.x).toVar();
      // warstwa: numer z plastra; granica może wypaść najwyżej raz w plastrze, więc wystarczy sprawdzić następną
      const w = int(teksel(int(clamp(floor(p.z.div(A.z).mul(PLASTROW)), 0, PLASTROW - 1))).x.add(0.5)).toVar();
      const G = vec4(teksel(w.mul(2).add(PLASTROW))).toVar();
      Loop({ start: int(0), end: int(2), type: 'int', condition: '<', name: 'nast' }, () => {
        If(p.z.lessThan(G.y).or(G.w.greaterThan(0.99999)), () => { Break(); });
        w.addAssign(1); G.assign(teksel(w.mul(2).add(PLASTROW)));
      });
      const S = vec4(teksel(w.mul(2).add(PLASTROW + 1))).toVar(), dwie = step(A.w, float(w)).mul(step(0.5, S.w)).toVar();
      const pierwszy = int(mix(S.x, S.z, dwie).add(0.5)).toVar(), ile = int(mix(S.y, S.w, dwie).add(0.5)).toVar();
      // część, w której leży punkt (albo najbliższa)
      const R = vec4(0, 1, 0, 1).toVar(), nr0 = int(0).toVar(), naj = float(1e9).toVar();
      Loop({ start: int(0), end: ile, type: 'int', condition: '<', name: 'czesc' }, ({ czesc }) => {
        const t = pierwszy.add(czesc).mul(2).add(PLASTROW + 2 * GLOWICA.warstw).toVar(), Q = vec4(teksel(t)).toVar();
        const d = max(max(abs(a.sub(Q.x)).sub(Q.y), abs(l.sub(Q.z)).sub(Q.w)), 0).toVar();
        If(d.lessThan(naj), () => { naj.assign(d); R.assign(Q); nr0.assign(t); });
      });
      const J = vec4(teksel(nr0.add(1))).toVar(), f = clamp(p.z.sub(G.x).div(G.y.sub(G.x)), 0, 1).mul(abs(J.z)).toVar();
      const y = clamp(a.sub(R.x).mul(sign(J.z)).sub(abs(J.z).mul(0.5)).add(f).div(J.w).mul(0.5).add(0.5), 0, 1).toVar(), dl = G.w.sub(G.z).toVar();
      const p0 = G.z.add(dl.mul(J.x)).toVar(), dp = max(dl.mul(J.y.sub(J.x)), 1e-7).toVar();
      postP.assign(p0.add(dp.mul(czasNaDrodze(y))));
      // metry za czołem: droga głowicy w tym przejeździe; przejazd skończony — 99
      const q = post.sub(p0).div(dp).toVar();
      za.assign(select(q.lessThan(1), droga(clamp(q, 0, 1)).sub(y).mul(J.w).mul(2), float(99)));
    });
    const jest = step(postP, post).mul(step(1e-7, post)).toVar();                 // przed startem nie ma nic, także przy samym gruncie
    return vec4(jest, mix(float(-1), max(za, 0), jest), post.sub(postP).max(0).div(tempo), step(0, A.y));
  })().toVar();
  return { jest: w4.x, pod: w4.y, wiek: w4.z, rosnie: w4.w };
}
