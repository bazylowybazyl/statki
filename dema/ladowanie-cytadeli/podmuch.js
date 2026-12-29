// Strugi pod Iglicą są już pionowe na obu torach. Dysze na obwodzie
// podstawy zasilają osiem źródeł objętościowego pyłu z lądowania okrętów.
import { Matrix4, Vector4 } from 'three/webgpu';
import { podmuch } from '../../src/3d/okretySzkielet/podmuch3D.js';
import { probka } from '../planeta-seamless/pole.js';
import { LADOWANIE_MODELU as L } from '../budowa-miasta/ladowanieModelu.js';

// Bufor podmuch3D ma 24 próbki co 0,1 s. Przy przewijaniu wypełniamy
// go ponownie z rzeczywistego toru i ciągu, także już po zgaszeniu dysz.
const N = 8, PROBEK = 24, OKRES = 2.4, KROK = OKRES / PROBEK;
const wektory = () => Array.from({ length: N }, () => new Vector4(0, 0, 0, 0));

export function utworzPodmuch(core, scena, p, hamulce, ziemia) {
  const trafienia = wektory(), rodzaj = wektory(), dysze = wektory();
  const liczba = new Uint8Array(N);
  for (const { p: [x, y, z], r } of hamulce) {
    const i = (N + Math.round(N * Math.atan2(y, x) / (2 * Math.PI))) % N;
    const d = dysze[i];
    d.set(d.x + x, d.y + y, d.z + z, d.w + r);
    liczba[i]++;
  }
  for (let i = 0; i < N; i++) {
    const d = dysze[i].divideScalar(liczba[i] || 1);
    trafienia[i].set(d.x, d.y, 0, 0);
  }
  // Początek w środku wypoziomowanej podstawy. Kadr przenosi tę samą
  // ramę względem kamery przy obrocie i po przejściu do widoku z ziemi.
  const lokalnie = new Matrix4();
  const wyrzut = podmuch({ scene: scena, warmup: core.warmup }, { miejsca: trafienia, trafienia, rodzaj }, p.profil?.slady);
  const teren = {}, stan = {};
  let tor = null, krok = -1, moc = 0;
  function przygotuj(cel) {
    const wschod = 1 / (p.R * Math.cos(cel.lat));
    for (let i = 0; i < N; i++) {
      const d = dysze[i];
      probka(p, cel.lon + d.x * wschod, cel.lat + d.y / p.R, teren);
      rodzaj[i].set(0, Math.max(teren.piasek, teren.susza), Math.max(teren.snieg, teren.kra), d.w);
    }
  }

  function nacisk(t) {
    tor.stan(t, stan);
    moc = 0;
    for (let i = 0; i < N; i++) {
      // Zanikanie z odległością jak w planeta21/strugi.js. W każdym
      // sektorze łączymy ciąg dysz, które biją w ten sam pas gruntu.
      const d = dysze[i], h = stan.h + d.z, zasieg = Math.min(1080, 57 * d.w);
      const sila = h < zasieg ? Math.sqrt(liczba[i] * stan.ham) * (1 - (h / zasieg) ** 2)
        / (1 + (h / (20 * d.w)) ** 2) : 0;
      trafienia[i].w = Math.min(1, sila);
      moc = Math.max(moc, trafienia[i].w);
    }
  }

  return function ustaw(s, lot, slonce) {
    if (!lot || s.h > L.pylOd || s.tp >= L.gasniecie + OKRES) {
      if (tor) wyrzut.zgas();
      tor = null;
      return;
    }
    const czas = lot.przyziemienie + s.tp, teraz = Math.floor(czas / KROK);
    if (tor !== lot || teraz < krok || teraz - krok > PROBEK) {
      wyrzut.zgas();
      if (tor !== lot) przygotuj(s.cel);
      tor = lot;
      krok = teraz - PROBEK;
    }
    while (krok < teraz) {
      nacisk(++krok * KROK);
      // Środek minionego przedziału, żeby zaokrąglenie na granicy
      // nie zapisało dwa razy tej samej próbki w buforze gry.
      if (krok < teraz) wyrzut.ustaw(moc, (krok + 0.5) * KROK, slonce, ziemia, lokalnie);
    }
    wyrzut.ustaw(moc, czas, slonce, ziemia, lokalnie);
  };
}
