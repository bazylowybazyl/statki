// Budowa miasta — NAKŁADKA WARTOŚCI MIEJSCA: barwna mapa na gruncie wokół miasta (`nakladkaWartosci` w
// `src/game/cityBuilder/gospodarkaWartosc.js`: Uint8 n × n, 0 — poza miastem, 1–101 — wartość + 1). Siatka leży na terenie i obejmuje
// tylko komórki miasta, a barwę czyta z tekstury, więc nowa wartość to wysyłka 25 KB, bez nowej geometrii. Włącza ją panel ludności.
import * as THREE from 'three/webgpu';
import { attribute, float, mix, smoothstep, texture, vec3 } from 'three/tsl';
import { nadLasem } from './nadLasem.js';

/** Podział komórki (52 m) na kwadraty siatki, wysokość nad gruntem [m], krycie. */
const PODZIAL = 4, NAD = 0.7, KRYCIE = 0.46;
/** Barwy od taniego do drogiego miejsca (liniowo) na wartościach 0, 40, 70, 100: 41 to zwykłe miejsce, od 71 powstają rezydencje. */
const BARWY = [[0.75, 0.1, 0.05], [0.85, 0.62, 0.12], [0.16, 0.62, 0.2], [0.08, 0.42, 0.95]], PROGI = [0, 40, 70, 100];

/** `wysokosc(x, y)` — grunt pod nakładką [m], `las(x, y)` — 1 tam, gdzie rosną drzewa, 0 na zabudowanej ziemi. */
export function utworzWartosc3D({ n = 160, bok = 52, wysokosc = () => 0, las = null } = {}) {
  const dane = new Uint8Array(n * n), T = new THREE.DataTexture(dane, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  T.name = 'Miasto — wartość miejsca';
  T.magFilter = T.minFilter = THREE.LinearFilter;
  T.needsUpdate = true;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  m.name = 'budowa: wartość miejsca';
  m.forceSinglePass = true;
  // Przy brzegu miasta filtr miesza wartość z zerem, więc barwa bierze ją podzieloną przez udział miasta z drugiego atrybutu.
  const w = texture(T, attribute('uvw', 'vec2')).r.mul(255), udzial = attribute('udzial', 'float'), v = w.div(udzial.max(0.05)).sub(1).toVar();
  let barwa = vec3(...BARWY[0]);
  for (let i = 1; i < BARWY.length; i++) barwa = mix(barwa, vec3(...BARWY[i]), smoothstep(PROGI[i - 1], PROGI[i], v));
  m.colorNode = barwa;
  m.opacityNode = smoothstep(0.05, 0.95, udzial).mul(float(KRYCIE));
  if (las) nadLasem(m, attribute('las', 'float'));
  const siatka = new THREE.Mesh(pusta(), m);
  siatka.name = 'budowa: wartość miejsca';
  siatka.renderOrder = 4;
  siatka.frustumCulled = false;
  siatka.matrixAutoUpdate = false;
  siatka.visible = false;
  let podpis = '', wersja = -1;

  function geometria(P, U, D, L, idx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3));
    g.setAttribute('uvw', new THREE.BufferAttribute(Float32Array.from(U), 2));
    g.setAttribute('udzial', new THREE.BufferAttribute(Float32Array.from(D), 1));
    if (las) g.setAttribute('las', new THREE.BufferAttribute(Float32Array.from(L), 1));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1));
    return g;
  }
  /** Trójkąt daleko od miasta: nakładka ma materiał rozgrzany, zanim gracz ją włączy. */
  function pusta() { return geometria([1e5, 1e5, 0, 1e5 + 10, 1e5, 0, 1e5, 1e5 + 10, 0], new Array(6).fill(0), [0, 0, 0], [1, 1, 1], [0, 1, 2]); }

  /** Siatka na komórkach miasta i ich sąsiadach (tam nakładka gaśnie). */
  function przebuduj({ x0, y0 }) {
    const jest = (i, j) => i >= 0 && j >= 0 && i < n && j < n && dane[j * n + i] > 0, k = bok / PODZIAL, numer = new Map(), P = [], U = [], D = [], L = [], idx = [];
    const wezel = (a, b) => {
      const kl = b * 4096 + a, bylo = numer.get(kl);
      if (bylo !== undefined) return bylo;
      const x = x0 + a * k, y = y0 + b * k, u = a / PODZIAL - 0.5, v = b / PODZIAL - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
      P.push(x, y, wysokosc(x, y) + NAD);
      U.push(a / PODZIAL / n, b / PODZIAL / n);
      D.push((jest(i, j) * (1 - f) + jest(i + 1, j) * f) * (1 - g) + (jest(i, j + 1) * (1 - f) + jest(i + 1, j + 1) * f) * g);
      L.push(las ? las(x, y) : 1);
      numer.set(kl, P.length / 3 - 1);
      return P.length / 3 - 1;
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (!jest(i, j) && !jest(i + 1, j) && !jest(i - 1, j) && !jest(i, j + 1) && !jest(i, j - 1)) continue;
      for (let b = 0; b < PODZIAL; b++) for (let a = 0; a < PODZIAL; a++) {
        const A = i * PODZIAL + a, B = j * PODZIAL + b, p = wezel(A, B), q = wezel(A + 1, B), r = wezel(A + 1, B + 1), s = wezel(A, B + 1);
        idx.push(p, q, r, p, r, s);
      }
    }
    const stara = siatka.geometry;
    siatka.geometry = idx.length ? geometria(P, U, D, L, idx) : pusta();
    stara.dispose();
  }

  return {
    siatka, material: m,
    get widoczna() { return siatka.visible; },
    pokaz(tak) { siatka.visible = !!tak; },
    /** `N` — wynik `nakladkaWartosci`, `grunt` — grunt mógł się zmienić. Zwraca true po przebudowie siatki. */
    ustaw(N, grunt = false) {
      if (N.wersja !== wersja) { wersja = N.wersja; dane.set(N.dane); T.needsUpdate = true; } else if (!grunt) return false;
      let h = 0;
      for (let c = 0; c < dane.length; c++) if (dane[c]) h = (Math.imul(h, 31) + c + 1) | 0;
      if (!grunt && String(h) === podpis) return false;
      podpis = String(h);
      przebuduj(N);
      return true;
    }
  };
}
