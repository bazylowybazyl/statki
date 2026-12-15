// Tempest i Yamato — wspólna partia gry i dema. Układ SCENY (x, −y gry, z), czas obrazu w sekundach.
// Bryła emisji = elipsoida obrotowa. Pudełko ogranicza rasteryzację, profil światła liczymy z promienia
// widoku w układzie elipsoidy. Wzdłuż osi lotu widać okrągłe jądro, także na skraju kadru perspektywy.
import * as THREE from 'three/webgpu';
import {
  Fn, vec3, vec4, float, uint, attributeArray, instanceIndex, varyingProperty, positionGeometry,
  cameraProjectionMatrix, modelViewMatrix, viewportSize, dot, cross, normalize, abs, step, mix,
  clamp, max, min, smoothstep, exp, texture, If
} from 'three/tsl';
import { fxRandom } from '../fx/fxRandom.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { zbierzZakres } from '../zakresyWysylki.js';

const MAKS = 16384, ZDARZENIA = 256, SNOP = 24;
const RDZEN = 0, STRUGA = 1, FALA = 2, PLAZMA = 3;
// Półosie w j. świata. Szerokość świetlistego jądra to ułamek obwiedni. Długość nie rośnie
// z mnożnikiem zasięgu ani czasem klatki. Barwa w liniowym HDR.
const ION = { r: 0.09, g: 0.53, b: 2.8, promien: 5, dlugosc: 32, ogon: 85, piksele: 2.5, ciezki: false };
const PLASMA = { r: 0.04, g: 2.25, b: 2.1, promien: 10, dlugosc: 29, ogon: 154, piksele: 3.8, ciezki: true };

export function profilDziala(rodzina) {
  return rodzina === 'tempest' ? ION : rodzina === 'yamato' ? PLASMA : null;
}

function skala(profil, rozmiar) {
  if (profil.ciezki) return rozmiar === 'Capital' ? 1.32 : 1;
  return rozmiar === 'L' ? 1.22 : rozmiar === 'S' ? 0.76 : 1;
}

function material(bufor, szum) {
  const m = blendAddytywnePremul(new THREE.NodeMaterial());
  m.name = 'dziala3D';
  m.transparent = true;
  m.depthTest = true;
  m.depthWrite = false;
  m.lights = m.fog = false;
  const lokalny = varyingProperty('vec3', 'vDzP');
  const promien = varyingProperty('vec3', 'vDzRay');
  const barwa = varyingProperty('vec4', 'vDzRGB');
  const param = varyingProperty('vec4', 'vDzParam');
  m.positionNode = Fn(() => {
    const i = instanceIndex.mul(uint(4)).toVar();
    const p = bufor.element(i).toVar();                  // środek, półoś wzdłuż
    const d = bufor.element(i.add(uint(1))).toVar();     // oś, promień
    const k = bufor.element(i.add(uint(3))).toVar();     // minimum px, wiek, ziarno, jasność bieli
    const bok = normalize(cross(mix(vec3(0, 0, 1), vec3(0, 1, 0), step(0.9, abs(d.z))), d.xyz)).toVar();
    const gora = cross(d.xyz, bok).toVar();
    const s = modelViewMatrix.mul(vec4(p.xyz, 1)).xyz.toVar();
    const ortho = cameraProjectionMatrix.element(3).w;
    const px = mix(max(s.z.negate(), 1), float(1), ortho).mul(2).div(max(abs(cameraProjectionMatrix.element(1).y).mul(viewportSize.y), 1));
    const r = clamp(k.x.mul(px), d.w, d.w.mul(6)).toVar();
    const a = max(p.w, 0.001).toVar();
    const q = positionGeometry;
    const offset = d.xyz.mul(q.x.mul(a)).add(bok.mul(q.y.mul(r))).add(gora.mul(q.z.mul(r))).toVar();
    // Rzut promienia na lokalne osie. Normalizacja dopiero po interpolacji w pikselu.
    const ray = mix(s.add(modelViewMatrix.mul(vec4(offset, 0)).xyz), vec3(0, 0, -1), ortho).toVar();
    const v = vec3(dot(ray, modelViewMatrix.element(0).xyz), dot(ray, modelViewMatrix.element(1).xyz), dot(ray, modelViewMatrix.element(2).xyz)).toVar();
    promien.assign(vec3(dot(v, d.xyz), dot(v, bok), dot(v, gora)).div(vec3(a, r, r)));
    lokalny.assign(q);
    barwa.assign(bufor.element(i.add(uint(2))));
    param.assign(k);
    return p.xyz.add(offset);
  })();
  m.fragmentNode = Fn(() => {
    const ray = normalize(promien).toVar();
    const q = lokalny.sub(ray.mul(dot(lokalny, ray))).toVar();  // punkt promienia najbliższy środkowi
    const rr = clamp(dot(q, q), 0, 1).toVar();
    const profil = barwa.w;
    const c = vec3(0).toVar();
    If(profil.lessThan(1.5), () => {
      // Rozkład na składowe wzdłuż i w poprzek RZUTU osi w jednostkowej kuli.
      // Przy widoku wzdłuż lufy udział osi płynnie spada do zera, zostaje przekrój kołowy.
      const rdzen = float(1).sub(step(0.5, profil));
      const wzdluz = q.x.div(max(0.001, dot(ray.yz, ray.yz)).sqrt()).clamp(-1, 1).toVar();
      const osiowo = wzdluz.mul(wzdluz);
      const bok = max(0, rr.sub(osiowo));
      const f = wzdluz.mul(0.5).add(0.5);
      const u = mix(f.mul(f).mul(1.7), float(1), rdzen);
      const peak = exp(bok.mul(-18).sub(osiowo.mul(rdzen).mul(3.2)));
      const glow = exp(rr.mul(-5.4));
      c.assign(barwa.rgb.mul(peak.mul(1.6).add(glow.mul(0.42))).mul(u)
        .add(vec3(1, 0.98, 0.93).mul(peak.mul(peak)).mul(param.w)));
    }).Else(() => {
      // Front fali i stygnąca plazma. Szum przywiązany do osi bryły, z ruchem od podstawy do czoła.
      const uv = q.yz.add(q.x.mul(0.31)).mul(0.29).add(param.z).sub(param.y.mul(0.34));
      const n = texture(szum, uv).level(0).g.mul(0.68).add(texture(szum, uv.mul(2.71)).level(0).r.mul(0.32)).toVar();
      const front = rr.sub(0.65).add(n.sub(0.5).mul(0.25)).toVar();
      const fala = exp(front.mul(front).mul(-105)).mul(n.mul(n).mul(3));
      const chmura = exp(rr.mul(-3.8)).mul(smoothstep(0.2, 0.78, n));
      c.assign(barwa.rgb.mul(mix(fala, chmura, step(2.5, profil))));
    });
    const rgb = c.mul(float(1).sub(smoothstep(0.8, 1, rr))).toVar();
    return vec4(rgb, min(1, max(rgb.r, max(rgb.g, rgb.b))));
  })();
  return m;
}

// Kierunki raz przy trafieniu. Stożek na zewnątrz płyty, również przy trafieniu pionowym.
function snop(e) {
  const nx = e.dx, ny = e.dy, nz = e.dz;
  const l = Math.sqrt(nx * nx + ny * ny);
  const bx = l > 1e-6 ? -ny / l : 1, by = l > 1e-6 ? nx / l : 0;
  const v = e.strugi;
  for (let i = 0; i < e.n; i++) {
    const a = fxRandom.next() * 2 * Math.PI, c = 0.06 + 0.94 * fxRandom.next(), s = Math.sqrt(1 - c * c);
    const u = s * Math.cos(a), w = s * Math.sin(a), j = i * 4;
    v[j] = nx * c + bx * u - nz * by * w;
    v[j + 1] = ny * c + by * u + nz * bx * w;
    v[j + 2] = nz * c + (nx * by - ny * bx) * w;
    v[j + 3] = 0.32 + 0.68 * fxRandom.next();
  }
}

export class Dziala3D {
  constructor(scena, szum, swiatla) {
    this.swiatla = swiatla;
    this.bufor = attributeArray(MAKS * 4, 'vec4').setName('dziala3D');
    this.dane = this.bufor.value.array;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material(this.bufor, szum));
    this.mesh.name = 'dziala3D';
    this.mesh.renderOrder = 56;
    this.mesh.frustumCulled = false;
    this.mesh.count = 2;
    scena.add(this.mesh);
    this.zdarzenia = Array.from({ length: ZDARZENIA }, () => ({
      profil: null, traf: false, pelne: false, czas: 0, zycie: 0, skala: 1, ziarno: 0,
      x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, vx: 0, vy: 0, vz: 0,
      px: 0, py: 0, pz: 0, u: 0,
      n: 0, strugi: new Float32Array(SNOP * 4)
    }));
    this.wlaczone = true;
    this.reset();
  }

  reset() {
    this.ile = this.aktywne = this.glowa = 0;
    this.mesh.visible = false;
  }

  // Kilka luf trafia w ten sam fragment poszycia w ciągu paru kroków. Wspólny wyrzut
  // i światło, osobne błyski. Porównanie w miejscu, do którego przesunął się pierwszy ślad.
  _bliskiWyrzut(profil, czas, x, y, z, dx, dy, dz) {
    const r = profil.ciezki ? 95 : 36;
    for (let i = 0; i < this.aktywne; i++) {
      const e = this.zdarzenia[(this.glowa + ZDARZENIA - 1 - i) % ZDARZENIA];
      const t = czas - e.czas;
      if (t > 0.06) break;
      if (!e.n || e.profil !== profil || e.dx * dx + e.dy * dy + e.dz * dz <= 0) continue;
      const a = x - e.x - t * e.vx, b = y - e.y - t * e.vy, c = z - e.z - t * e.vz;
      if (a * a + b * b + c * c < r * r) return true;
    }
    return false;
  }

  zdarzenie(profil, rozmiar, traf, czas, x, y, z, dx, dy, dz, vx, vy, vz, pelne) {
    if (traf && pelne && this._bliskiWyrzut(profil, czas, x, y, z, dx, dy, dz)) pelne = false;
    const e = this.zdarzenia[this.glowa];
    this.glowa = (this.glowa + 1) % ZDARZENIA;
    if (this.aktywne < ZDARZENIA) this.aktywne++;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    e.dx = l > 1e-6 ? dx / l : 0; e.dy = l > 1e-6 ? dy / l : 0; e.dz = l > 1e-6 ? dz / l : 1;
    e.x = x; e.y = y; e.z = z; e.vx = vx; e.vy = vy; e.vz = vz;
    e.profil = profil; e.traf = traf; e.pelne = pelne; e.czas = czas;
    e.skala = skala(profil, rozmiar) * (profil.ciezki ? 1 : 0.48);
    e.zycie = traf ? (profil.ciezki ? 0.62 : 0.31) : (profil.ciezki ? 0.16 : 0.085);
    e.ziarno = fxRandom.next();
    e.n = pelne && traf ? (profil.ciezki ? SNOP : 10) : 0;
    if (e.n) snop(e);
  }

  poczatek(ox, oy) {
    this.ile = 0;
    this.ox = ox; this.oy = oy;
  }

  _bryla(x, y, z, dx, dy, dz, a, r, typ, red, green, blue, px, t, seed, biel) {
    if (this.ile >= MAKS) return;
    const i = this.ile++ * 16, d = this.dane;
    d[i] = x - this.ox; d[i + 1] = y - this.oy; d[i + 2] = z; d[i + 3] = a;
    d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = r;
    d[i + 8] = red; d[i + 9] = green; d[i + 10] = blue; d[i + 11] = typ;
    d[i + 12] = px; d[i + 13] = t; d[i + 14] = seed; d[i + 15] = biel;
  }

  pocisk(p, rozmiar, x, y, z, vx, vy, vz, wiek, seed) {
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (!(v > 0) || !(wiek > 0)) return;
    const dx = vx / v, dy = vy / v, dz = vz / v, k = skala(p, rozmiar);
    const droga = v * wiek, r = p.promien * k, a = Math.min(droga, p.dlugosc * k) * 0.5;
    const h = Math.min(droga, p.ogon * k) * 0.5;
    this._bryla(x - dx * a, y - dy * a, z - dz * a, dx, dy, dz, a, r, RDZEN, p.r, p.g, p.b, p.piksele, wiek, seed, 3.6);
    this._bryla(x - dx * h, y - dy * h, z - dz * h, dx, dy, dz, h, r * 0.58, STRUGA, p.r * 0.46, p.g * 0.46, p.b * 0.46, 1.65, wiek, seed, 0);
    if (p.ciezki) {
      const q = h * 0.54;
      this._bryla(x - dx * q, y - dy * q, z - dz * q, dx, dy, dz, q, r * 1.3, PLAZMA, 0.03, 0.74, 0.92, 0, wiek * 5, seed, 0);
    }
    this.swiatla.point(x, -y, p.r, p.g, p.b, p.ciezki ? 1.4 : 0.48, (p.ciezki ? 210 : 95) * k, z);
  }

  _wylot(e) {
    // Błysk przy wylocie, struga w osi lufy. Podstawa jedzie z wieżą.
    const p = e.profil, u = e.u, k = e.skala, x = e.px, y = e.py, z = e.pz;
    const dx = e.dx, dy = e.dy, dz = e.dz;
    const a = (12 + 19 * u) * k, b = 18 * k * (1 + u), moc = (1 - u) * (1 - u);
    this._bryla(x, y, z, dx, dy, dz, b, b, RDZEN, p.r * moc, p.g * moc, p.b * moc, 3, u, e.ziarno, 3 * moc);
    if (!e.pelne) return;
    this._bryla(x + dx * a, y + dy * a, z + dz * a, dx, dy, dz, a, b * 0.64, STRUGA, p.r * moc, p.g * moc, p.b * moc, 1.8, u, e.ziarno, 2 * moc);
    this.swiatla.point(x, -y, p.r, p.g, p.b, 3 * moc, 140 * k, z);
  }

  _trafienie(e) {
    const p = e.profil, u = e.u, f = 1 - u, k = e.skala;
    const dx = e.dx, dy = e.dy, dz = e.dz, h = k * (4 + 39 * u);
    const x = e.px + dx * h, y = e.py + dy * h, z = e.pz + dz * h;
    const moc = f * f * f * (e.pelne ? 1 : 0.45), a = k * (19 + 64 * Math.sqrt(u)) * (e.pelne ? 1 : 0.6);
    this._bryla(x, y, z, dx, dy, dz, a, a, RDZEN, p.r * moc, p.g * moc, p.b * moc, 4, u, e.ziarno, 4 * moc * moc);
    if (!e.n) return;
    this.swiatla.point(x, -y, p.r + 0.28, p.g, p.b, 4 * moc, 285 * k, z);
    // Szybki front rozchodzi się po stycznej, potem w górze zostaje wyrzut plazmy i rozżarzonego metalu.
    if (p.ciezki && u < 0.46) {
      const q = 1 - u / 0.46, r = k * (10 + 140 * (1 - q * q));
      this._bryla(x, y, z, dx, dy, dz, r * 0.24, r, FALA, 0.06 * q, 0.86 * q, 0.95 * q, 0, u, e.ziarno, 0);
    }
    if (u > 0) this._wyrzut(e);
  }

  _wyrzut(e) {
    const p = e.profil, u = e.u, f = 1 - u, k = e.skala, x = e.px, y = e.py, z = e.pz;
    // Przy samym kontakcie cały snop leży w jednym punkcie. Rozświetl go dopiero przy rozlocie.
    const zaplon = Math.min(1, u * 18), moc = f * f * f * zaplon;
    const v = e.strugi, droga = k * (1 - Math.exp(-3.2 * u)), smuga = k * f * (p.ciezki ? 25 : 36);
    for (let i = 0; i < e.n; i++) {
      const j = i * 4, sx = v[j], sy = v[j + 1], sz = v[j + 2], w = v[j + 3];
      if (i % 4 === 0) {
        const l = w * droga * 100, r = k * (8 + 62 * u) * (0.6 + w);
        this._bryla(x + sx * l, y + sy * l, z + sz * l, sx, sy, sz, r * 1.5, r, PLAZMA,
          (p.r + 0.08) * moc, p.g * moc, p.b * moc, 0, u, e.ziarno + w, 0);
      } else {
        const l = w * droga * 240, b = f * (0.35 + w) * zaplon, goracy = p.ciezki && i % 3 !== 0;
        this._bryla(x + sx * l, y + sy * l, z + sz * l, sx, sy, sz, Math.min(l + 1, smuga * w), k * 2.2, STRUGA,
          (goracy ? 3 : p.r) * b, (goracy ? 0.34 + moc : p.g) * b, (goracy ? 0.06 : p.b) * b, 1.35, u, w, moc);
      }
    }
  }

  koniec(czas) {
    // Pierścień od najnowszego. Liczba zdarzeń spada dopiero za ostatnim żywym (różny czas życia).
    let zywe = 0;
    for (let i = 0; i < this.aktywne; i++) {
      const e = this.zdarzenia[(this.glowa + ZDARZENIA - 1 - i) % ZDARZENIA];
      const t = czas - e.czas;
      if (t >= e.zycie) continue;
      zywe = i + 1;
      // W pierwszej klatce interpolacja cofa także nośnik, wiek błysku zatrzymuje się na zerze.
      e.u = Math.max(0, t) / e.zycie;
      e.px = e.x + e.vx * t; e.py = e.y + e.vy * t; e.pz = e.z + e.vz * t;
      if (e.traf) this._trafienie(e);
      else this._wylot(e);
    }
    this.aktywne = zywe;
    const m = this.mesh;
    m.visible = this.ile > 0;
    if (!m.visible) return;
    // Jedna instancja zmieniłaby klucz pipeline'u. Druga dostaje poprawną oś i zerową emisję.
    if (this.ile === 1) this._bryla(this.ox, this.oy, 0, 1, 0, 0, 1, 1, RDZEN, 0, 0, 0, 0, 0, 0, 0);
    m.count = this.ile;
    zbierzZakres(this.bufor.value, 0, this.ile * 16);
    m.position.set(this.ox, this.oy, 0);
    m.updateMatrixWorld(true);
  }
}
