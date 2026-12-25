// Ruiny metropolii i zakłady robotów na zajechanej Ziemi. Miejsca z siatki zabudowy (`p.zabudowa`, z danych lotu),
// bryły z ziarna kwartału, więc to samo miasto stoi zawsze tak samo. Budynek to skorupa, stropy i trzon; dziury,
// gołe szkielety i urwane szczyty wycina fragment, dlatego ruina z bliska ma wnętrze, a z daleka 60 trójkątów.
import * as THREE from 'three/webgpu';
import { Discard, Fn, abs, attribute, dot, exp, float, floor, fract, frontFacing, fwidth, length, max, min, mix, normalize,
  positionGeometry, sin, smoothstep, step, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { probka, stok } from '../../game/planeta21/pole.js';

const KWARTAL = 140, NA_BOK = 8, KAFEL = KWARTAL * NA_BOK, TAU = Math.PI * 2;
const BLISKO = 8, DALEKO = 32;              // promienie w kaflach: pełna zabudowa / same wieże
const LIMIT = 26000, LIMIT_ZAKLADOW = 1200, STROPY = 22;
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const los = (a, b, c) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ── Bryły ────────────────────────────────────────────────────────────────────────────────────────────────────
// Atrybut `rodzaj`: 0 ściana, 1 strop i trzon (wnętrze), 2 gruz, 3 stal zakładu, 4 światło.
function zbieracz() {
  const poz = [], norm = [], rodz = [], idx = [];
  return {
    plat(a, b, c, d, r) {
      const u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) || 1, k = poz.length / 3;
      for (const p of [a, b, c, d]) { poz.push(...p); norm.push(n[0] / l, n[1] / l, n[2] / l); rodz.push(r); }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    },
    pudlo(x0, y0, z0, x1, y1, z1, r, spod = false) {
      this.plat([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], r);
      this.plat([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], r);
      this.plat([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], r);
      this.plat([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], r);
      this.plat([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], r);
      if (spod) this.plat([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], r);
    },
    walec(x, y, z0, z1, r0, r1, boki, r) {
      for (let i = 0; i < boki; i++) {
        const a = TAU * i / boki, b = TAU * (i + 1) / boki;
        const p = (k, q, z) => [x + Math.cos(k) * q, y + Math.sin(k) * q, z];
        this.plat(p(a, r0, z0), p(b, r0, z0), p(b, r1, z1), p(a, r1, z1), r);
        this.plat([x, y, z1], p(a, r1, z1), p(b, r1, z1), [x, y, z1], r);
      }
    },
    geometria(limit) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      g.setAttribute('rodzaj', new THREE.Float32BufferAttribute(rodz, 1));
      g.setIndex(idx);
      g.setAttribute('miejsce', new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4));
      g.setAttribute('wymiar', new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4));
      g.instanceCount = 1;
      return g;
    }
  };
}
// Jednostkowy budynek: x, y ∈ [−½, ½], z ∈ [0, 1] (× wysokość). Trzon i stropy w środku, u podnóża pryzma gruzu.
function budynek() {
  const b = zbieracz();
  b.pudlo(-0.5, -0.5, 0, 0.5, 0.5, 1, 0);
  b.pudlo(-0.13, -0.17, 0, 0.15, 0.12, 0.985, 1);
  for (let i = 1; i < STROPY; i++) {
    const z = i / STROPY;
    b.plat([-0.495, -0.495, z], [0.495, -0.495, z], [0.495, 0.495, z], [-0.495, 0.495, z], 1);
  }
  const N = 12;
  for (let i = 0; i < N; i++) {
    const p = (j, r, z) => { const a = TAU * j / N, k = r * (1 + 0.22 * Math.sin(j * 2.7) + 0.13 * Math.sin(j * 5.1)); return [Math.cos(a) * k, Math.sin(a) * k, z]; };
    b.plat(p(i, 0.92, -0.5), p(i + 1, 0.92, -0.5), p(i + 1, 0.56, 0.42 + 0.3 * Math.sin(i * 3 + 3)), p(i, 0.56, 0.42 + 0.3 * Math.sin(i * 3)), 2);
    b.plat([0, 0, 0.8], p(i, 0.56, 0.42 + 0.3 * Math.sin(i * 3)), p(i + 1, 0.56, 0.42 + 0.3 * Math.sin(i * 3 + 3)), [0, 0, 0.8], 2);
  }
  return b.geometria(LIMIT);
}
// Zakład przeróbki: zbiorniki, kominy, estakady rur, hala i dźwig. Metry, około 380 × 300.
function zaklad() {
  const b = zbieracz();
  b.pudlo(-160, -60, -8, -20, 40, 34, 3); b.pudlo(-150, -50, 34, -96, 30, 58, 3);
  for (let i = 0; i < 6; i++) b.pudlo(-155 + i * 23, -62, 6, -147 + i * 23, -60.2, 9, 4);
  for (let i = 0; i < 4; i++) { const x = 30 + (i % 2) * 74, y = -86 + (i >> 1) * 74; b.walec(x, y, -8, 30, 30, 30, 18, 3); b.walec(x, y, 30, 37, 30, 9, 18, 3); }
  b.walec(-60, 84, -8, 168, 13, 7.5, 14, 3); b.walec(-18, 98, -8, 132, 10, 6, 12, 3);
  for (const [x, y, z, r] of [[-60, 84, 158, 8.4], [-60, 84, 104, 10.6], [-18, 98, 124, 6.6]]) b.walec(x, y, z, z + 1.8, r, r, 12, 4);
  for (let i = 0; i < 9; i++) { b.pudlo(-150 + i * 38, 56, -8, -147 + i * 38, 59, 24, 3); b.pudlo(-150 + i * 38, 70, -8, -147 + i * 38, 73, 24, 3); }
  for (let i = 0; i < 4; i++) b.pudlo(-160, 56.5 + i * 4.2, 24 + (i % 2) * 2, 160, 59 + i * 4.2, 26.5 + (i % 2) * 2, 3, true);
  b.pudlo(-10, -20, 40, 150, -13, 47, 3, true); b.pudlo(146, -22, -8, 153, -11, 74, 3); b.pudlo(143, -25, 74, 156, -8, 86, 3, true);
  b.pudlo(143.5, -25.4, 78, 155.5, -25, 82, 4);
  b.pudlo(96, 84, -8, 156, 132, 22, 3); b.pudlo(100, 83.4, 8, 152, 83.8, 10, 4);
  return b.geometria(LIMIT_ZAKLADOW);
}
function szumPlaski() {
  const N = 128, d = new Uint8Array(N * N * 4), siatka = (o, k, x, y) => {
    const u = x * k / N, v = y * k / N, i = Math.floor(u), j = Math.floor(v), s = t => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j);
    const w = (p, q) => los((p + k) % k, (q + k) % k, o * 97 + k);
    return (w(i, j) * (1 - a) + w(i + 1, j) * a) * (1 - b) + (w(i, j + 1) * (1 - a) + w(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) {
    const g = [[4, 8, 16], [8, 16, 32], [16, 32, 64], [32, 64, 64]][c];
    d[4 * (y * N + x) + c] = 255 * (0.55 * siatka(c, g[0], x, y) + 0.29 * siatka(c + 5, g[1], x, y) + 0.16 * siatka(c + 9, g[2], x, y));
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** `pomin(lon, lat)` — miejsca bez gruntu (otwór gryzu): `probka` podaje tam dawny ląd i zakład wisiałby w powietrzu. */
export function utworzRuiny(pole, pogoda, pomin = () => false) {
  const { R, w, h, noise } = pole;
  const szum = szumPlaski();
  const u = { E: uniform(new THREE.Vector3()), N: uniform(new THREE.Vector3()), Z: uniform(new THREE.Vector3()),
    offset: uniform(new THREE.Vector3()), sun: uniform(new THREE.Vector3(0, 0, 1)), wys: uniform(1), czas: uniform(0) };
  const lok = varyingProperty('vec3', 'vRuinaLok'), wB = varyingProperty('vec3', 'vRuinaB'), nB = varyingProperty('vec3', 'vRuinaN');
  const nS = varyingProperty('vec3', 'vRuinaS'), dane = varyingProperty('vec4', 'vRuinaD'), ziarno = varyingProperty('vec2', 'vRuinaZ');

  const baza = Fn(() => {
    const m = attribute('miejsce', 'vec4').xyz.add(u.offset).toVar();
    return vec3(dot(m, u.E), dot(m, u.N), dot(m, u.Z));
  });
  const obroc = (v, kat) => { const s = sin(kat), c = sin(kat.add(Math.PI / 2)); return vec3(c.mul(v.x).sub(s.mul(v.y)), s.mul(v.x).add(c.mul(v.y)), v.z); };

  function material(typ, cien = false) {
    const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false, side: THREE.DoubleSide });
    mat.name = (typ ? 'Ziemia — zakłady' : 'Ziemia — ruiny') + (cien ? ' (cień)' : '');
    mat.forceSinglePass = true;
    mat.positionNode = Fn(() => {
      const kat = attribute('miejsce', 'vec4').w, wym = attribute('wymiar', 'vec4'), r = attribute('rodzaj', 'float');
      const q = positionGeometry.toVar();
      if (!typ) {
        const gruz = step(1.5, r);
        q.assign(mix(q.mul(vec3(wym.xyz)), q.mul(vec3(wym.xy, min(16, wym.z.mul(0.11).add(3)))), gruz));
        q.z.subAssign(float(1).sub(gruz).mul(float(1).sub(step(0.001, positionGeometry.z))).mul(16));
      } else q.mulAssign(wym.x);
      wB.assign(q);
      nB.assign(attribute('normal', 'vec3'));
      nS.assign(obroc(nB, kat));
      dane.assign(vec4(wym.xyz, r));
      ziarno.assign(vec2(wym.w, fract(wym.w.mul(57.31))));
      const p = baza().add(obroc(q, kat)).toVar();
      if (cien) {
        // Rzut wzdłuż promieni na poziom podstawy.
        const dol = baza().z.add(1.2), k = max(0, p.z.sub(dol)).div(max(0.12, u.sun.z));
        p.assign(vec3(p.xy.sub(u.sun.xy.mul(k)), dol));
      }
      lok.assign(p);
      return p;
    })();

    // Ubytki: urwany szczyt, dziury w ścianach i pas samego szkieletu. x = ile brakuje (>0 → dziura), y = szkielet.
    const ubytki = () => {
      const los1 = ziarno.x.mul(31.7), poziomo = wB.x.add(wB.y).toVar();
      const szczyt = texture(szum, vec2(wB.x.div(260).add(los1), wB.y.div(260).add(ziarno.y))).r;
      const rwane = texture(szum, vec2(poziomo.div(150).add(los1), wB.z.div(150))).toVar();
      const gora = dane.z.mul(szczyt.mul(1.25).add(ziarno.y.mul(0.5)).add(rwane.b.sub(0.5).mul(0.16)).add(0.06)).toVar();
      const wyzej = smoothstep(gora.mul(0.45), gora, wB.z);
      const e = rwane.r.mul(0.72).add(rwane.g.mul(0.38)).add(wyzej.mul(0.2)).add(ziarno.x.mul(0.1)).toVar();
      return vec2(max(wB.z.sub(gora).mul(0.1), e.sub(0.75).mul(9)), smoothstep(0.58, 0.61, e));
    };
    if (cien) {
      mat.transparent = true;
      mat.depthWrite = true;
      mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -8;
      mat.colorNode = Fn(() => {
        if (!typ) { Discard(dane.w.greaterThan(1.5)); Discard(ubytki().x.greaterThan(0)); }
        const d = length(lok.sub(vec3(0, 0, u.wys)));
        const moc = smoothstep(0.02, 0.2, u.sun.z).mul(pogoda.cien(lok)).mul(0.6).mul(float(1).sub(smoothstep(5000, 14000, d)));
        return vec4(0.012, 0.014, 0.022, moc);
      })();
      return mat;
    }
    mat.colorNode = Fn(() => {
      const r = dane.w, d = length(lok.sub(vec3(0, 0, u.wys))).toVar();
      const n = normalize(nS).mul(frontFacing.select(1, -1)).toVar();
      const barwa = vec3(0).toVar(), zar = vec3(0).toVar(), wnetrze = float(1).toVar();
      const pion = texture(szum, vec2(wB.x.add(wB.y).div(23).add(ziarno.x), wB.z.div(140))).toVar();
      if (!typ) {
        const ub = ubytki().toVar(), gruz = step(1.5, r).toVar(), sciana = float(1).sub(step(0.5, r)).toVar();
        Discard(gruz.lessThan(0.5).and(ub.x.greaterThan(0)));
        // Siatka okien 3,6 × 3,9 m. W pasie szkieletu zostają słupy i rygle.
        const wzdluz = mix(wB.x, wB.y, step(0.5, abs(nB.x))).toVar();
        const c = vec2(wzdluz.div(3.6), wB.z.div(3.9)).toVar(), f = abs(fract(c).sub(0.5)).toVar(), px = fwidth(c).toVar();
        const ostro = float(1).sub(smoothstep(0.35, 1.1, max(px.x, px.y))).toVar();
        const rama = max(smoothstep(0.31, 0.35, f.x), smoothstep(0.27, 0.31, f.y)).toVar();
        const duzaRama = max(smoothstep(0.4, 0.44, abs(fract(c.x.div(3)).sub(0.5))), smoothstep(0.27, 0.31, f.y));
        Discard(sciana.greaterThan(0.5).and(ub.y.greaterThan(0.5)).and(ostro.greaterThan(0.25)).and(duzaRama.lessThan(0.5)));
        const pasmo = step(0.55, ziarno.y);   // część budynków ma okna w taśmach
        const okno = float(1).sub(mix(rama, smoothstep(0.24, 0.29, f.y), pasmo)).toVar();
        const szkloOk = step(0.52, texture(szum, floor(c).mul(0.317).add(ziarno)).a);
        const beton = mix(vec3(0.2, 0.182, 0.16), vec3(0.44, 0.4, 0.345), ziarno.x).mul(pion.g.mul(0.75).add(0.6)).toVar();
        beton.assign(mix(beton, vec3(0.2, 0.095, 0.05), smoothstep(0.56, 0.72, pion.b).mul(0.6)));
        const szyba = mix(vec3(0.012, 0.013, 0.016), vec3(0.06, 0.075, 0.09), szkloOk);
        const elewacja = mix(beton, szyba, mix(0.52, okno, ostro));
        const strop = beton.mul(0.72);
        barwa.assign(mix(mix(strop, elewacja, sciana), vec3(0.2, 0.165, 0.13).mul(pion.a.mul(1.3).add(0.25)), gruz));
        wnetrze.assign(mix(0.42, 1, max(sciana.mul(frontFacing.select(1, 0.3)), gruz)));
      } else {
        const stal = mix(vec3(0.16, 0.155, 0.15), vec3(0.34, 0.3, 0.25), ziarno.x).mul(pion.g.mul(0.7).add(0.62));
        const c = vec2(wB.x.add(wB.y).div(9), wB.z.div(6)), f = abs(fract(c).sub(0.5)), px = fwidth(c);
        const szew = smoothstep(0.44, 0.48, max(f.x, f.y)).mul(float(1).sub(smoothstep(0.1, 0.5, max(px.x, px.y))));
        barwa.assign(mix(stal, vec3(0.26, 0.115, 0.05), smoothstep(0.52, 0.7, pion.b).mul(0.75)).mul(float(1).sub(szew.mul(0.45))));
        const lampa = step(3.5, r);
        zar.assign(mix(vec3(3.2, 1.35, 0.4), vec3(0.6, 1.9, 2.8), step(0.6, ziarno.y)).mul(lampa)
          .mul(sin(u.czas.mul(1.7).add(ziarno.x.mul(40))).mul(0.25).add(0.8)));
      }
      // Nawiany pył u podnóża i na poziomych płaszczyznach.
      const pyl = vec3(0.27, 0.215, 0.165);
      const zasp = max(float(1).sub(smoothstep(0, 16, wB.z.add(pion.r.mul(14)).sub(5))), smoothstep(0.5, 0.95, n.z).mul(0.75)).toVar();
      barwa.assign(mix(barwa, pyl.mul(pion.g.mul(0.5).add(0.75)), zasp.mul(0.85)));
      const sw = max(0, dot(n, u.sun)).mul(pogoda.cien(lok)).mul(1.38).mul(wnetrze);
      const niebo = mix(vec3(0.11, 0.105, 0.1), vec3(0.19, 0.225, 0.29), n.z.mul(0.5).add(0.5)).mul(wnetrze);
      const dzien = smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05).toVar();
      const kolor = barwa.mul(niebo.add(vec3(1.17, 0.99, 0.77).mul(sw))).toVar();
      const mgla = exp(d.mul(mix(-1 / 24000, -1 / 110000, smoothstep(0, 9300, u.wys)))).oneMinus().mul(0.86);
      const calosc = mix(kolor, vec3(0.42, 0.47, 0.55), mgla).mul(dzien).add(zar.mul(mgla.oneMinus()));
      return pogoda.widok(lok, calosc, pogoda.walka?.bryla({ lok, n, barwa: barwa.mul(wnetrze), reszta: calosc }).mul(mgla.oneMinus()));
    })();
    return mat;
  }
  const gBud = budynek(), gZak = zaklad();
  const siatki = [new THREE.Mesh(gBud, material(0, true)), new THREE.Mesh(gZak, material(1, true)), new THREE.Mesh(gBud, material(0)), new THREE.Mesh(gZak, material(1))];
  const grupa = new THREE.Group();
  grupa.name = 'Ziemia — ruiny i zakłady';
  siatki.forEach((m, i) => { m.frustumCulled = false; m.renderOrder = i < 2 ? 6 : 7; m.name = m.material.name; grupa.add(m); });

  // ── Rozstawienie ───────────────────────────────────────────────────────────────────────────────────────────
  const kafle = new Map(), kolejka = [], s = {};
  function siatkaZabudowy(lon, lat) {
    const x = ((lon / TAU) % 1 + 1) % 1 * w - 0.5, y = (lat / Math.PI + 0.5) * h - 0.5;
    const i = Math.floor(x), j = Math.min(h - 2, Math.max(0, Math.floor(y))), a = x - i, b = y - j;
    let miasto = 0, zakl = 0;
    for (let k = 0; k < 4; k++) {
      const v = pole.zabudowa[(j + (k >> 1)) * w + (i + (k & 1) + w) % w], q = (k & 1 ? a : 1 - a) * (k >> 1 ? b : 1 - b);
      if (v < 128) miasto += q * v / 127; else zakl += q * (v - 127) / 128;
    }
    s.miasto = miasto; s.zakl = zakl;
  }
  const kaflePasa = j => Math.max(8, Math.round(TAU * R * Math.cos((j + 0.5) * KAFEL / R) / KAFEL));
  /** Kafel: Float64 środek i Float32 [x, y, z, kąt, sx, sy, h, ziarno, typ, wieża]. */
  function zbuduj(i, j) {
    const ile = kaflePasa(j), dane = [], srodek = [0, 0, 0];
    const lat0 = j * KAFEL / R, dLon = TAU / ile, lon0 = i * dLon;
    siatkaZabudowy(lon0 + dLon / 2, lat0 + KAFEL / R / 2);
    const kafel = { srodek, dane: null };
    if (s.miasto < 0.06 && s.zakl < 0.1) return kafel;
    const cb = Math.cos(lat0), kx = -R * cb * Math.cos(lon0), ky = R * Math.sin(lat0), kz = R * cb * Math.sin(lon0);
    srodek[0] = kx; srodek[1] = ky; srodek[2] = kz;
    const centrum = stok(noise, kx / 14000, ky / 14000, kz / 14000), dziel = stok(noise, ky / 3700, kz / 3700, kx / 3700);
    for (let a = 0; a < NA_BOK; a++) for (let b = 0; b < NA_BOK; b++) {
      const li = i * NA_BOK + a, lj = j * NA_BOK + b, r0 = los(li, lj, 1);
      const lon = lon0 + (a + 0.5) / NA_BOK * dLon, lat = lat0 + (b + 0.5) / NA_BOK * KAFEL / R;
      const przemysl = s.zakl > 0.1 ? 0.022 * s.zakl : dziel < -0.36 && s.miasto > 0.3 ? 0.05 : 0;
      if (r0 < przemysl) { postaw(lon, lat, 0, 0, 0.9 + 0.5 * los(li, lj, 2), 0, 0, los(li, lj, 3), 1, 1); continue; }
      const gestosc = s.miasto * (0.75 + 0.5 * dziel);
      if (s.zakl > 0.4 || los(li, lj, 4) > gestosc * 1.35) continue;
      // Śródmieścia w kępach, dookoła niższa zabudowa. Kwartał mieści jeden duży budynek albo kilka małych.
      const sr = gladko(0.05, 0.62, centrum + 0.35 * dziel) * gladko(0.35, 0.95, s.miasto);
      const duzy = los(li, lj, 5) < 0.35 + 0.5 * sr, ile2 = duzy ? 1 : 3;
      for (let k = 0; k < ile2; k++) {
        const q = los(li, lj, 10 + k), v = los(li, lj, 20 + k);
        const wys = duzy ? 26 + 90 * q + sr * (70 + 420 * v ** 2.2) : 12 + 30 * q;
        const sx = duzy ? 44 + 50 * v : 22 + 17 * v, sy = duzy ? 42 + 50 * q : 24 + 40 * los(li, lj, 30 + k);
        const px = duzy ? (q - 0.5) * 24 : (k - 1) * 43 + (q - 0.5) * 8, py = duzy ? (v - 0.5) * 24 : (los(li, lj, 40 + k) - 0.5) * 70;
        postaw(lon + px / (R * Math.max(0.05, Math.cos(lat))), lat + py / R, 0, 0, sx, sy, wys, los(li, lj, 50 + k), 0, wys > 120 ? 1 : 0);
      }
    }
    function postaw(lon, lat, _x, _y, sx, sy, wys, ziarno, typ, wieza) {
      probka(pole, lon, lat, s2, 6);
      if (s2.h < 6 || s2.rzeka < 0.004 || pomin(lon, lat)) return;
      const l = (R + s2.h - 1) / R;
      dane.push(s2.x * l - kx, s2.y * l - ky, s2.z * l - kz, (typ ? ziarno * TAU : (ziarno - 0.5) * 0.09), sx, sy, wys, ziarno, typ, wieza);
    }
    kafel.dane = dane.length ? new Float32Array(dane) : null;
    return kafel;
  }
  const s2 = {};
  let ostI = NaN, ostJ = NaN, brudne = false, ostSkladanie = 0;
  const kotwica = [0, 0, 0], stan = { budynki: 0, zaklady: 0, kolejka: 0, gotowe: false };
  function lista(lon, lat) {
    kolejka.length = 0;
    const j0 = Math.floor(lat * R / KAFEL), uzyte = new Set();
    for (let dj = -DALEKO; dj <= DALEKO; dj++) {
      const j = j0 + dj, ile = kaflePasa(j), i0 = Math.floor(((lon / TAU) % 1 + 1) % 1 * ile), pol = Math.floor(Math.sqrt(DALEKO * DALEKO - dj * dj));
      if (Math.abs((j + 0.5) * KAFEL / R) > 1.5) continue;
      for (let di = -pol; di <= pol; di++) {
        const i = ((i0 + di) % ile + ile) % ile, klucz = j + ':' + i;
        if (uzyte.has(klucz)) continue;
        uzyte.add(klucz);
        const odl = Math.sqrt(di * di + dj * dj), jest = kafle.get(klucz);
        if (jest) jest.odl = odl; else kolejka.push({ i, j, klucz, odl });
      }
    }
    for (const k of kafle.keys()) if (!uzyte.has(k)) kafle.delete(k);
    kolejka.sort((a, b) => b.odl - a.odl);
  }
  function zloz(punkt) {
    kotwica[0] = punkt.x; kotwica[1] = punkt.y; kotwica[2] = punkt.z;
    const bufor = g => [g.attributes.miejsce.array, g.attributes.wymiar.array];
    const B = [bufor(gBud), bufor(gZak)], n = [0, 0], lim = [LIMIT, LIMIT_ZAKLADOW];
    for (const { srodek, dane, odl } of kafle.values()) {
      if (!dane) continue;
      const x = srodek[0] - kotwica[0], y = srodek[1] - kotwica[1], z = srodek[2] - kotwica[2];
      for (let k = 0; k < dane.length; k += 10) {
        const t = dane[k + 8];
        if ((odl > BLISKO && !dane[k + 9]) || n[t] >= lim[t]) continue;
        const o = 4 * n[t]++, [m, q] = B[t];
        m[o] = x + dane[k]; m[o + 1] = y + dane[k + 1]; m[o + 2] = z + dane[k + 2]; m[o + 3] = dane[k + 3];
        q[o] = dane[k + 4]; q[o + 1] = dane[k + 5]; q[o + 2] = dane[k + 6]; q[o + 3] = dane[k + 7];
      }
    }
    [gBud, gZak].forEach((g, t) => {
      g.instanceCount = Math.max(1, n[t]);
      for (const a of ['miejsce', 'wymiar']) { const at = g.attributes[a]; at.clearUpdateRanges(); at.addUpdateRange(0, 4 * Math.max(1, n[t])); at.needsUpdate = true; }
    });
    stan.budynki = n[0]; stan.zaklady = n[1];
  }

  /** `punkt` = wynik probka() pod kamerą, `m` = osieGlobu, `sun` = kierunek w osiach generatora, `baza` = zero układu lokalnego. */
  function ustaw(lon, lat, wys, punkt, sun, czas, budzetMs = 2.5, teraz = () => performance.now()) {
    grupa.visible = wys < 90000;
    if (!grupa.visible) return stan;
    const ile = kaflePasa(Math.floor(lat * R / KAFEL)), i = Math.floor(((lon / TAU) % 1 + 1) % 1 * ile), j = Math.floor(lat * R / KAFEL);
    if (i !== ostI || j !== ostJ) { ostI = i; ostJ = j; lista(lon, lat); brudne = true; }
    const t0 = teraz();
    let n = 0;
    while (kolejka.length && (n === 0 || teraz() - t0 < budzetMs)) {
      const k = kolejka.pop(), kafel = zbuduj(k.i, k.j);
      kafel.odl = k.odl;
      kafle.set(k.klucz, kafel);
      if (kafel.dane) brudne = true;
      n++;
    }
    if (brudne && (t0 - ostSkladanie > 250 || !kolejka.length)) { zloz(punkt); brudne = false; ostSkladanie = t0; }
    stan.kolejka = kolejka.length; stan.gotowe = !kolejka.length && !brudne;
    u.Z.value.set(punkt.x, punkt.y, punkt.z).multiplyScalar(1 / R);
    u.E.value.set(Math.sin(lon), 0, Math.cos(lon));
    u.N.value.crossVectors(u.Z.value, u.E.value);
    u.sun.value.set(u.E.value.dot(sun), u.N.value.dot(sun), u.Z.value.dot(sun));
    const b = 1 + punkt.baza / R;
    u.offset.value.set(kotwica[0] - punkt.x * b, kotwica[1] - punkt.y * b, kotwica[2] - punkt.z * b);
    u.wys.value = wys; u.czas.value = czas;
    const jest = stan.budynki + stan.zaklady > 0;
    for (const x of siatki) x.visible = jest && (!x.material.transparent || (wys < 16000 && u.sun.value.z > 0.03));
    return stan;
  }
  /** Oddaje kafle. Następne `ustaw` rozstawi je od nowa. */
  function wyczysc() {
    kafle.clear(); kolejka.length = 0; ostI = ostJ = NaN; brudne = false;
    stan.budynki = stan.zaklady = stan.kolejka = 0; stan.gotowe = false;
  }
  return { grupa, ustaw, wyczysc, stan };
}
