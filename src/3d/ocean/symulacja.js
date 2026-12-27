// Port src/sim/OceanSim.ts z https://github.com/iodiot/webgpu-ocean, 6ead0469,
// Mike Smahin (MIT, public/licencje/webgpu-ocean.txt). Widmo JONSWAP i odwrotna FFT Tessendorfa.
// Wszystkie aktywne kaskady liczą się razem w czterech wywołaniach na krok.
import { HalfFloatType, LinearFilter, RepeatWrapping, StorageArrayTexture, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, cos, exp, float, instanceIndex, instancedArray, length, localId, max, mix, pow, saturate, select, sin, sqrt,
  storageTexture, uint, uniform, uniformArray, uvec2, vec2, vec4, workgroupArray, workgroupBarrier } from 'three/tsl';
import { FFT_SIZE as N, FFT_LOG2, CASCADE_SIZES, CASCADES, cascadeBands, STANY_MORZA } from './params.js';
import { cmul, createFFTPass } from './fft.js';
import { gaussianPairs } from './noise.js';

const NN = N * N, ILE = NN * CASCADES, G = 9.81;
const pakuj = (a, b) => vec2(a.x.sub(b.y), a.y.add(b.x));
const wektor = (x, y, dk) => vec2(float(x), float(y)).sub(N / 2).mul(dk);

// Rozkład kierunkowy cos² wokół wiatru 30°.
// S(ω) dω → S(k) k dk dθ, dyspersja głębokiej wody ω² = g k.
function gestosc(k, wiatr) {
  const szczyt = wiatr.y;
  const kl = max(length(k), 1e-4).toVar(), omega = sqrt(kl.mul(G)).toVar();
  const sigma = select(omega.lessThanEqual(szczyt), float(0.07), float(0.09));
  const z = omega.sub(szczyt).div(sigma.mul(szczyt)).toVar();
  const r = exp(z.mul(z).mul(-0.5));
  const energia = wiatr.x.div(omega.pow(6).mul(kl))
    .mul(exp(szczyt.div(omega).pow(4).mul(-1.25))).mul(pow(3.3, r));
  const c = max(0, k.dot(vec2(Math.sqrt(0.75), 0.5)).div(kl));
  return energia.mul(mix(c.mul(c).mul(2 / Math.PI), float(1 / (2 * Math.PI)), wiatr.z));
}

function widmo(pasma, szum, h0, wiatr) {
  return Fn(() => {
    const i = instanceIndex, j = i.shiftRight(2 * FFT_LOG2), pasmo = pasma.element(j).toVar();
    const x = i.bitAnd(N - 1), y = i.shiftRight(FFT_LOG2).bitAnd(N - 1);
    const xm = uint(N).sub(x).bitAnd(N - 1), ym = uint(N).sub(y).bitAnd(N - 1);
    const drugi = j.mul(NN).add(ym.mul(N)).add(xm);
    const k = wektor(x, y, pasmo.x).toVar(), kl = length(k);
    const ok = kl.greaterThanEqual(pasmo.y).and(kl.lessThan(pasmo.z)).and(kl.greaterThan(1e-4))
      .and(x.notEqual(0)).and(y.notEqual(0));
    const amplituda = q => sqrt(gestosc(q, wiatr)).mul(pasmo.x).mul(0.5);
    const a = szum.element(i).mul(amplituda(k)), b = szum.element(drugi).mul(amplituda(k.negate()));
    // h0(k), sprzężenie h0(-k). Wiersz i kolumna Nyquista nie mają pary.
    h0.element(i).assign(select(ok, vec4(a, b.x, b.y.negate()), vec4(0)));
  })().compute(ILE).setName('oceanWidmo');
}

function ewolucja(pasma, h0, dane, czas) {
  return Fn(() => {
    const i = instanceIndex, j = i.shiftRight(2 * FFT_LOG2);
    const k = wektor(i.bitAnd(N - 1), i.shiftRight(FFT_LOG2).bitAnd(N - 1), pasma.element(j).x).toVar();
    const kl = max(length(k), 1e-4).toVar(), faza = sqrt(kl.mul(G)).mul(czas);
    const e = vec2(cos(faza), sin(faza)).toVar(), pocz = h0.element(i).toVar();
    const h = cmul(pocz.xy, vec2(e.x, e.y.negate())).add(cmul(pocz.zw, e)).toVar();
    const ih = vec2(h.y.negate(), h.x).toVar();
    const d = ih.div(kl).toVar(), j2 = h.div(kl).negate().toVar();
    const a = i.add(j.mul(NN));
    // Dwa rzeczywiste pola na każdą zespoloną transformatę.
    dane.element(a).assign(vec4(pakuj(d.mul(k.x), h), pakuj(d.mul(k.y), j2.mul(k.x.mul(k.y)))));
    dane.element(a.add(NN)).assign(vec4(pakuj(ih.mul(k.x), ih.mul(k.y)),
      pakuj(j2.mul(k.x.mul(k.x)), j2.mul(k.y.mul(k.y)))));
  })().compute(ILE).setName('oceanEwolucja');
}

// Jedna grupa na blok 8 × 8. W tej samej pracy tworzymy pomniejszenie
// każdej mapy. Unikamy 6 × 8 dodatkowych passów generowania mipów r183.
function pomniejszenie(mapa, x, y, j, d, stok, hf) {
  const a = workgroupArray('vec4', 64), b = workgroupArray('vec2', 64), t = localId.x;
  a.element(t).assign(vec4(d, stok));
  b.element(t).assign(hf);
  workgroupBarrier();
  const suma = (tab, start, krok) => {
    let s = tab.element(start);
    for (let k = 1; k < 8; k++) s = s.add(tab.element(start.add(uint(k * krok))));
    return s;
  };
  If(t.lessThan(8), () => {
    a.element(t).assign(suma(a, t, 8));
    b.element(t).assign(suma(b, t, 8));
  });
  workgroupBarrier();
  If(t.equal(0), () => {
    const ds = suma(a, t, 1).mul(1 / 64).toVar(), z = suma(b, t, 1).mul(1 / 64).toVar();
    // Pierwszy wiersz i kolumna są powtórzone za polem dla liniowego
    // filtrowania na szwie każdej z sześciu map 32 × 32.
    const zapis = (i, k) => {
      const xy = uvec2(j.mul(33).add(i), k);
      storageTexture(mapa, xy, vec4(ds.xy, z)).depth(2 * CASCADES).toStack();
      storageTexture(mapa, xy.add(uvec2(0, 33)), vec4(ds.zw, z)).depth(2 * CASCADES).toStack();
    };
    zapis(x, y);
    If(x.equal(0), () => { zapis(32, y); });
    If(y.equal(0), () => { zapis(x, 32); });
    If(x.add(y).equal(0), () => { zapis(32, 32); });
  });
}

function zlozenie(dane, piana, mapa, zanik, lambda, progPiany) {
  return Fn(() => {
    const j = instanceIndex.shiftRight(2 * FFT_LOG2);
    const bx = instanceIndex.shiftRight(6).bitAnd(31), by = instanceIndex.shiftRight(11).bitAnd(31);
    const x = bx.mul(8).add(localId.x.bitAnd(7)), y = by.mul(8).add(localId.x.shiftRight(3));
    const i = j.mul(NN).add(y.mul(N)).add(x);
    const znak = select(x.add(y).bitAnd(1).equal(0), float(1), float(-1));
    const id = i.add(j.mul(NN));
    const a = dane.element(id).mul(znak).toVar(), b = dane.element(id.add(NN)).mul(znak).toVar();
    const skala = b.zw.mul(lambda).add(1).toVar();
    const jakobian = skala.x.mul(skala.y).sub(a.w.mul(a.w).mul(lambda.mul(lambda)));
    const prog = select(j.equal(0), progPiany, progPiany.sub(0.13));
    const pekanie = saturate(prog.sub(jakobian).mul(3.2));
    // Historię piany trzyma bufor f32. Tekstura zawiera gotowy stan tej klatki.
    const f = max(piana.element(i).mul(zanik.element(j)), pekanie).toVar();
    piana.element(i).assign(f);
    const xy = uvec2(x, y), d = a.xz.mul(lambda).toVar(), hf = vec2(a.y, f).toVar();
    storageTexture(mapa, xy, vec4(d, hf)).depth(j).toStack();
    // Rozciągnięcie powierzchni koryguje nachylenie przed filtrowaniem.
    // Piksel pobiera stok, wysokość i pianę jedną próbką na kaskadę.
    const stok = b.xy.div(max(skala, vec2(0.2))).toVar();
    storageTexture(mapa, xy, vec4(stok, hf)).depth(j.add(CASCADES)).toStack();
    pomniejszenie(mapa, bx, by, j, d, stok, hf);
  })().compute(ILE).setName('oceanTafla');
}

export function symulacjaOceanu() {
  const mapa = new StorageArrayTexture(N, N, CASCADES * 2 + 1);
  mapa.name = 'Ocean FFT — przesunięcie, stok i piana';
  mapa.type = HalfFloatType;
  mapa.wrapS = mapa.wrapT = RepeatWrapping;
  mapa.magFilter = mapa.minFilter = LinearFilter;
  mapa.generateMipmaps = false;
  const czas = uniform(0), zanik = uniform(new Vector3());
  const pasma = uniformArray(cascadeBands().map(([lo, hi], i) => new Vector4(2 * Math.PI / CASCADE_SIZES[i], lo, hi, 0)), 'vec4');
  const szum = new Float32Array(2 * ILE);
  for (let i = 0; i < CASCADES; i++) szum.set(gaussianPairs(NN, 1337 + i * 7919), i * NN * 2);
  const h0 = instancedArray(ILE, 'vec4'), dane = instancedArray(2 * ILE, 'vec4').setName('oceanSpectrum');
  const los = instancedArray(szum, 'vec2'), piana = instancedArray(ILE, 'float');
  const parametryWidma = uniform(new Vector3()), lambda = uniform(1), prog = uniform(0);
  function ustaw({ wiatr, droga, rozrzut, ostrosc, prog: pekanie }) {
    const alfa = 0.076 * (wiatr * wiatr / (droga * G)) ** 0.22;
    parametryWidma.value.set(alfa * G ** 3 / 2, 22 * Math.cbrt(G * G / (wiatr * droga)), rozrzut);
    lambda.value = ostrosc;
    prog.value = pekanie;
  }
  ustaw(STANY_MORZA.fft);
  const init = widmo(pasma, los, h0, parametryWidma);
  const kroki = [ewolucja(pasma, h0, dane, czas), createFFTPass(dane, CASCADES * 2, false),
    createFFTPass(dane, CASCADES * 2, true), zlozenie(dane, piana, mapa, zanik, lambda, prog)];
  return { mapa, czas, zanik, kroki, ustaw, rozgrzewka: [init, ...kroki], bufory: [los, h0, dane, piana],
    zakres(n) {
      kroki[0].count = kroki[3].count = n * NN;
      kroki[1].count[1] = kroki[2].count[1] = n * 2;
    } };
}
