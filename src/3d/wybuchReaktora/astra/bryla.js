// Geometria i pole turbulencji powstają tylko podczas przygotowania. Każdy egzemplarz obraca
// ten sam nieregularny front w trzech osiach. Ziarno przesuwa także pole wypalania.
import {
  Data3DTexture, Float32BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute,
  LinearFilter, PlaneGeometry, RedFormat, RepeatWrapping, SphereGeometry, IcosahedronGeometry
} from 'three/webgpu';

// Oddzielna deterministyczna sekwencja wypieku. Odtwarzanie i przewijanie nic nie losują.
function generator(s) {
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const N = 96;
function oktawa(dane, k, waga, los) {
  const B = k - 1, pole = new Float32Array(k ** 3);
  for (let i = 0; i < pole.length; i++) pole[i] = (los() - .5) * waga;
  const f = new Float32Array(N), a = new Uint16Array(N), b = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    const t = i * k / N, u = t - Math.floor(t);
    a[i] = t | 0;
    b[i] = (a[i] + 1) & B;
    f[i] = u * u * (3 - 2 * u);
  }
  let i = 0;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      const p = (a[z] * k + a[y]) * k, q = (a[z] * k + b[y]) * k;
      const r = (b[z] * k + a[y]) * k, s = (b[z] * k + b[y]) * k;
      for (let x = 0; x < N; x++) {
        const c = a[x], d = b[x], v = f[x], u = 1 - v;
        const dol = (pole[p+c]*u + pole[p+d]*v)*(1-f[y]) + (pole[q+c]*u + pole[q+d]*v)*f[y];
        const gora = (pole[r+c]*u + pole[r+d]*v)*(1-f[y]) + (pole[s+c]*u + pole[s+d]*v)*f[y];
        dane[i++] += dol + f[z] * (gora - dol);
      }
    }
  }
}

export function turbulencje() {
  const los = generator(0x64bee18), pole = new Float32Array(N ** 3);
  oktawa(pole, 4, .76, los);
  oktawa(pole, 8, .51, los);
  oktawa(pole, 16, .32, los);
  oktawa(pole, 32, .20, los);
  oktawa(pole, 64, .13, los);
  const a = new Uint8Array(pole.length);
  for (let i = 0; i < a.length; i++) a[i] = Math.min(255, Math.max(0, 128 + 239 * pole[i]));
  const tex = new Data3DTexture(a, N, N, N);
  tex.format = RedFormat;
  tex.wrapR = tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const ZLOTY = 2.39996323;
function kierunek(i, n, los, v) {
  const z = (i + .5) * 2 / n - 1, h = Math.sqrt(1 - z * z), a = ZLOTY * i + .4 * los();
  return [v * h * Math.cos(a), v * h * Math.sin(a), v * z];
}

// Obwiednia sfer na dwóch skalach. Przecięcie promienia z każdą sferą daje promień
// zewnętrznego płata. Łagodne łączenie u nasady utrzymuje ciągłość przy obrocie.
export function powloka(tex) {
  const los = generator(0x7256), kule = [];
  for (let i = 0; i < 38; i++) {
    const [x,y,z] = kierunek(i, 38, los, .45 + .22 * los());
    const r = .195 + .195 * los();
    kule.push([x, y, z, r]);
    for (let j = 0; j < 3; j++) {
      const [a,b,c] = kierunek(j, 3, los, r * .94);
      kule.push([x + a, y + b, z + c, r * (.39 + .27 * los())]);
    }
  }
  const geo = new SphereGeometry(1, 184, 116);
  const pos = geo.attributes.position, t = tex.image.data;
  const cieplo = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let r = .49;
    for (let k = 0; k < kule.length; k++) {
      const s = kule[k], h = x*s[0] + y*s[1] + z*s[2];
      if (h + s[3] < r - .065) continue;
      const d = h*h + s[3]*s[3] - s[0]*s[0] - s[1]*s[1] - s[2]*s[2];
      if (d <= 0) continue;
      const l = h + Math.sqrt(d);
      const f = Math.max(0, .065 - Math.abs(r - l));
      r = Math.max(r, l) + f*f / .26;
    }
    const a = Math.round(47 + x * 44), b = Math.round(47 + y * 44), c = Math.round(47 + z * 44);
    const n = t[a + N * (b + N * c)] / 255;
    cieplo[i] = (r - .7) * 2.45 + n * .45;
    r += (n - .5) * .19;
    pos.setXYZ(i, r*x, r*y, r*z);
  }
  geo.setAttribute('zar', new Float32BufferAttribute(cieplo, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const CZESCI = 11, PYLY = 620, DYM = 38;
function partia(baza, tor, cechy) {
  const g = new InstancedBufferGeometry();
  g.index = baza.index;
  g.setAttribute('position', baza.getAttribute('position'));
  if (baza.type !== 'PlaneGeometry') g.setAttribute('normal', baza.getAttribute('normal'));
  g.setAttribute('tor', new InstancedBufferAttribute(new Float32Array(tor), 4));
  g.setAttribute('cechy', new InstancedBufferAttribute(new Float32Array(cechy), 4));
  g.instanceCount = tor.length / 4;
  return g;
}

// Pierwsze 11 trajektorii ma wspólny początek, zwrot i prędkość dla metalu, płomienia i dymu.
export function odlamki() {
  const los = generator(0x88af2), quad = new PlaneGeometry(2, 2);
  const metal = [], m = [], dym = [], d = [], ogien = [], o = [];
  for (let i = 0; i < CZESCI + PYLY; i++) {
    const duzy = i < CZESCI;
    const v = duzy ? .186 + .13 * los() : .037 + .39 * los() ** 1.65;
    const [x,y,z] = duzy ? kierunek(i, CZESCI, los, v) : kierunek(i-CZESCI, PYLY, los, v);
    const rozmiar = duzy ? .03 + .035*los() : .004 + .024 * los() ** 3;
    const faza = los() * 6.28;
    metal.push(x,y,z,rozmiar);
    m.push(faza, .25 + 2.2 * los(), .24 + .56 * los(), los());
    if (duzy) {
      for (let j = 0; j < DYM; j++) {
        dym.push(x,y,z,rozmiar);
        d.push(j / DYM, faza, los(), los());
      }
    }
    if (duzy || i % 3 === 0) {
      ogien.push(x,y,z,rozmiar);
      o.push(faza, duzy ? 1 : 0, los(), los());
    }
  }
  return {
    metal: partia(new IcosahedronGeometry(1), metal, m),
    dym: partia(quad, dym, d),
    ogien: partia(quad, ogien, o)
  };
}
