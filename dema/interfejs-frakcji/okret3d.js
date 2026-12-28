// OKRĘT 3D W ZBROJOWNI — kadłub z plików gry i prawdziwe wieże na prawdziwych gniazdach. Miejsca, pochylenie i skala broni pochodzą z tych samych
// funkcji, których używa dok w grze (`wiezeModelu`, `wygladBroni`), więc to, co widać tutaj, stanie tak samo na okręcie.
import { THREE, obraz3D } from './obraz3d.js';
import { parsujGlb } from '/src/okrety-szkielet/obraz/glb.js';
import { MODELE_SZKIELETU, plikiModelu } from '/src/okrety-szkielet/modele.js';
import { wiezeModelu } from '/src/okrety-szkielet/walka/gniazda.js';
import { bronOkretu } from '/src/okrety-szkielet/walka/bronie.js';
import { wygladBroni } from '/src/okrety-szkielet/dok/uzbrojenie.js';
import { WEAPON3D_FAMILY, buildWeapon3D } from '/src/3d/ships3d/weapons/weapons3D.js';
import { loadWeaponGlbs } from '/src/3d/ships3d/weapons/weaponGlb.js';
import { PALETA_WIEZ_TN } from '/src/3d/ships3d/weapons/wiezeTN.js';
import { PALETA_WIEZ_OLIMPA } from '/src/3d/ships3d/weapons/wiezeMarsa.js';
import { createShipMaterial } from '/src/3d/ships3d/shipMaterials3D.tsl.js';
import { teksturaOtoczenia } from '/src/3d/okretySzkielet/otoczenie.js';
import { float, length, mix, positionGeometry, screenUV, smoothstep, uniform, vec2, vec3 } from 'three/tsl';

const RAD = Math.PI / 180, KOMP = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, ILE = { SCALAR: 1, VEC3: 3 };
const gladko = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** Kadłub: jedna siatka na materiał (z ~2000 części), układ okrętu: x — dziób, y — lewa burta, z — w górę. */
function scalKadlub(ab, uklad) {
  const { json, bin } = parsujGlb(ab), s = uklad?.s ?? 1, dx = uklad?.dx ?? 0, dy = uklad?.dy ?? 0, prym = [];
  const czytaj = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = KOMP[a.componentType], n = a.count * ILE[a.type], od = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); return od % T.BYTES_PER_ELEMENT ? new T(bin.buffer.slice(od, od + n * T.BYTES_PER_ELEMENT)) : new T(bin.buffer, od, n); };
  const m4 = new THREE.Matrix4(), wezel = (i, rodzic) => {
    const n = json.nodes[i], M = new THREE.Matrix4(); if (n.matrix) M.fromArray(n.matrix); else M.compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
    if (rodzic) M.premultiply(rodzic); if (n.mesh !== undefined) for (const p of json.meshes[n.mesh].primitives) prym.push({ p, M }); for (const c of n.children || []) wezel(c, M);
  };
  for (const i of json.scenes[json.scene || 0].nodes) wezel(i, null);
  const W = json.materials.map((mat) => ({ mat, v: 0, i: 0 })); for (const { p } of prym) { const w = W[p.material ?? 0]; w.v += json.accessors[p.attributes.POSITION].count; w.i += json.accessors[p.indices].count; }
  for (const w of W) { w.pos = new Float32Array(w.v * 3); w.nor = new Float32Array(w.v * 3); w.idx = new Uint32Array(w.i); w.v = w.i = 0; }
  const n3 = new THREE.Matrix3();
  for (const { p, M } of prym) {
    const w = W[p.material ?? 0], P = czytaj(p.attributes.POSITION), N = czytaj(p.attributes.NORMAL), I = czytaj(p.indices), e = M.elements, b = w.v; n3.getNormalMatrix(m4.copy(M)); const q = n3.elements;
    for (let k = 0; k < P.length; k += 3) {
      const x = P[k], y = P[k + 1], z = P[k + 2], o = (b * 3) + k, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      w.pos[o] = s * X + dx; w.pos[o + 1] = -s * Z + dy; w.pos[o + 2] = s * Y;
      const a = N[k], c = N[k + 1], d = N[k + 2], nx = q[0] * a + q[3] * c + q[6] * d, ny = q[1] * a + q[4] * c + q[7] * d, nz = q[2] * a + q[5] * c + q[8] * d, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; w.nor[o] = nx / l; w.nor[o + 1] = -nz / l; w.nor[o + 2] = ny / l;
    }
    for (let k = 0; k < I.length; k++) w.idx[w.i + k] = I[k] + b; w.v += P.length / 3; w.i += I.length;
  }
  return W.filter((w) => w.i);
}

const geometrie = new Map();
/** Części wieży jako geometrie (raz na rodzinę): pierścień, obudowa, lufa, blok luf obrotowych. */
function czesciWiezy(rodzina) { if (!geometrie.has(rodzina)) { const m = buildWeapon3D(rodzina), g = {}; for (const [k, p] of Object.entries(m.parts)) if (p?.vcount?.() > 0) g[k] = p.toGeometry(THREE, 1); geometrie.set(rodzina, { m, g }); } return geometrie.get(rodzina); }

/** Promień obręczy: pierścień wieży, a przy niskich obudowach (Terra Nova) także ich szerokość, żeby obręcz wystawała spod wieży. */
const promienPodstawy = (g) => { const w = (q) => { if (!q) return 0; q.computeBoundingBox(); const b = q.boundingBox; return Math.max(b.max.y, -b.min.y); }; return Math.max(w(g.ring), .92 * w(g.housing)); };
const OBRECZ = new THREE.RingGeometry(1.11, 1.33, 72);

export class Okret3D {
  /** `barwa(grupa)` — kolor obręczy wokół gniazd danej klasy broni. */
  constructor(klucz, barwa = () => '#ffffff') {
    this.barwa = barwa; this.wybrana = '#ff6a10'; this.obrecze = []; this.matObr = new Map();
    this.klucz = klucz; this.opis = MODELE_SZKIELETU[klucz]; this.scena = new THREE.Scene(); this.kam = new THREE.PerspectiveCamera(26, 1.6, 20, 24000); this.kam.up.set(0, 0, 1); this.gotowy = false;
    // kamera: kąt wokół okrętu, wysokość nad pokładem, odległość i punkt, na który patrzy; `_x` — dokąd dąży
    this.az = -2.55; this.el = .62; this.R = 5200; this.cel = new THREE.Vector3(); this._az = -2.12; this._el = .86; this._R = 3700; this._cel = new THREE.Vector3(); this.sr = [.5, .5]; this.v3 = new THREE.Vector3(); this.wieze = []; this.ruchy = []; this.podstawy = [];
  }
  async wczytaj() {
    const O = this.obraz = await obraz3D(), p = plikiModelu(this.klucz), [pj, ab] = await Promise.all([fetch(p.plyty).then((r) => r.json()), fetch(p.glb).then((r) => r.arrayBuffer()), loadWeaponGlbs()]);
    this.F = wiezeModelu({ klucz: this.klucz, uklad: this.opis.uklad, com: [0, 0, 0], pj });
    const env = teksturaOtoczenia(O.r), G = this.grupa = new THREE.Group(), pudlo = new THREE.Box3();
    for (const w of scalKadlub(ab, this.opis.uklad)) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(w.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(w.nor, 3)); g.setIndex(new THREE.BufferAttribute(w.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); pudlo.union(g.boundingBox);
      const q = w.mat.pbrMetallicRoughness || {}, m = new THREE.MeshStandardNodeMaterial(), b = q.baseColorFactor || [1, 1, 1, 1], e = w.mat.emissiveFactor, moc = w.mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
      m.color.setRGB(b[0], b[1], b[2]); m.metalness = q.metallicFactor ?? 1; m.roughness = (q.roughnessFactor ?? 1) * .92; m.envMap = env; m.envMapIntensity = .5; if (e) { m.emissive.setRGB(e[0], e[1], e[2]); m.emissiveIntensity = Math.min(3.4, moc * .5); } m.name = `zbrojownia: ${w.mat.name}`;
      const s = new THREE.Mesh(g, m); s.castShadow = s.receiveShadow = true; s.name = w.mat.name; G.add(s);
    }
    this.scena.add(G); pudlo.getCenter(this.cel); this._cel.copy(this.cel); this.srodek = this.cel.clone(); this.dl = pudlo.max.x - pudlo.min.x; this.szer = pudlo.max.y - pudlo.min.y; this.pudlo = pudlo;
    this.mat = createShipMaterial({ panelW: 7, panelH: 3.5, name: 'zbrojownia: wieże', extraPalette: [...PALETA_WIEZ_TN, ...PALETA_WIEZ_OLIMPA] }); this.mat.envMap = env; this.mat.envMapIntensity = .7;
    const slonce = new THREE.DirectionalLight(0xfff0dc, 3.1), D = this.dl; slonce.position.copy(this.srodek).add(new THREE.Vector3(-.35, .55, .9).multiplyScalar(D)); slonce.target.position.copy(this.srodek); slonce.castShadow = true;
    Object.assign(slonce.shadow.camera, { left: -.56 * D, right: .56 * D, top: .56 * D, bottom: -.56 * D, near: .05 * D, far: 2.4 * D }); slonce.shadow.mapSize.set(4096, 4096); slonce.shadow.bias = -.0004; slonce.shadow.normalBias = 1.2; slonce.shadow.radius = 2.5;
    const boczne = this.bok = new THREE.DirectionalLight(0xff6a4a, 1.15); boczne.position.copy(this.srodek).add(new THREE.Vector3(.7, -.9, .12).multiplyScalar(D)); boczne.target.position.copy(this.srodek);
    const dolne = this.spod = new THREE.DirectionalLight(0xc4d2ee, 1.7); dolne.position.copy(this.srodek).add(new THREE.Vector3(-.5, -.2, -1).multiplyScalar(D)); dolne.target.position.copy(this.srodek);
    this.scena.add(slonce, slonce.target, boczne, boczne.target, dolne, dolne.target, new THREE.HemisphereLight(0xb8c4d6, 0x1a0c10, .42)); this.tloSr = uniform(new THREE.Vector2(.5, .5)); this.tloAs = uniform(1.78); { const d = length(screenUV.sub(this.tloSr).mul(vec2(this.tloAs, 1.25))); this.tlo = [uniform(new THREE.Vector3(.021, .0066, .0088)), uniform(new THREE.Vector3(.0024, .0012, .0016))]; this.scena.backgroundNode = mix(this.tlo[0], this.tlo[1], smoothstep(float(.05), float(.95), d)); }
    this.wieze = this.F.map(() => null); this.F.forEach((f, i) => this.ustaw(i, f.bron, false)); this.gotowy = true; return this;
  }

  /** Barwy frakcji w zbrojowni: tło i światła boczne. */
  nastroj({ tlo, bok, spod, wybrana }) { this.wybrana = wybrana; tlo.forEach((k, i) => this.tlo[i].value.set(...k)); this.bok.color.setHex(bok[0]); this.bok.intensity = bok[1]; this.spod.color.setHex(spod[0]); this.spod.intensity = spod[1]; }
  /** Wieża broni `id` w układzie gniazda `i` (grupa z kursem i pochyleniem luf). null — kaseta rakiet: broń siedzi pod pokładem. */
  _wieza(i, id) {
    const f = this.F[i], w = wygladBroni(f, id); if (!w.rodzina) { this.podstawy[i] = this._kaseta(i); this._obreczNaKadlubie(i, this._bazaGniazda(f)); return null; } const { m, g } = czesciWiezy(w.rodzina); this.podstawy[i] = promienPodstawy(g) * w.skala; const G = new THREE.Group(), kurs = new THREE.Group(), s = w.skala, siatka = (geo) => { const q = new THREE.Mesh(geo, this.mat); q.castShadow = q.receiveShadow = true; return q; };
    if (g.ring) G.add(siatka(g.ring)); if (g.housing) kurs.add(siatka(g.housing)); kurs.rotation.z = f.yaw0;
    m.barrels.forEach(([y, z], k) => { const L = new THREE.Group(); L.position.set(m.trunnion[0], 0, m.trunnion[1]); L.rotation.y = -(m.launcher ? 12 : 3) * RAD; const l = new THREE.Group(); l.position.set(m.barrelShift?.[k] || 0, y, z); if (g.barrel) l.add(siatka(g.barrel)); if (g.spin) l.add(siatka(g.spin)); L.add(l); kurs.add(L); }); G.add(kurs);
    G.matrixAutoUpdate = false; G.userData.baza = this._bazaGniazda(f); G.userData.skala = s; this._poloz(G, 0); this._obreczNaKadlubie(i, G.userData.baza); return G;
  }
  _bazaGniazda(f) { const O = f.osie, u = f.gora; return new THREE.Matrix4().set(...(O ? [O[0], O[1], O[2], f.p[0], O[3], O[4], O[5], f.p[1], O[6], O[7], O[8], f.p[2]] : [1, 0, 0, f.p[0], 0, u, 0, f.p[1], 0, 0, u, f.p[2]]), 0, 0, 0, 1); }
  /** Promień znaku kasety rakiet: mieści się między sąsiednimi klapami. */
  _kaseta(i) { const f = this.F[i]; let d = 80; this.F.forEach((q, j) => { if (j !== i && q.grupa === f.grupa) d = Math.min(d, Math.hypot(q.p[0] - f.p[0], q.p[1] - f.p[1], q.p[2] - f.p[2])); }); return Math.min(24 * f.skala, d * .32); }
  /** Obręcz klasy wokół podstawy wieży: leży na kadłubie, więc wieża i lufy ją zasłaniają. */
  _obreczNaKadlubie(i, baza) {
    let o = this.obrecze[i]; if (!o) { o = this.obrecze[i] = new THREE.Mesh(OBRECZ); o.matrixAutoUpdate = false; o.renderOrder = 2; this.grupa.add(o); } o.userData.baza = baza; o.userData.stan = ''; this.stanObreczy(i, 'spokoj');
  }
  _matObr(b, moc) { if (!this.matObr.has(b)) { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }), c = new THREE.Color(b); const r = length(positionGeometry.xy), pas = smoothstep(1.15, 1.175, r).mul(smoothstep(1.265, 1.29, r).oneMinus()); m.colorNode = mix(vec3(.006, .003, .004), vec3(c.r, c.g, c.b).mul(moc), pas); m.opacity = .95; m.name = `zbrojownia: obręcz ${b}`; this.matObr.set(b, m); } return this.matObr.get(b); }
  /** `spokoj` — barwa klasy, `wybrane` — większa i pomarańczowa (mysz nad gniazdem albo nowa broń), `ukryta`. */
  stanObreczy(i, stan) {
    const o = this.obrecze[i]; if (!o || o.userData.stan === stan) return; o.userData.stan = stan; o.visible = stan !== 'ukryta'; if (!o.visible) return; const w = stan === 'wybrane', r = this.podstawy[i] * (w ? 1.14 : 1);
    o.material = w ? this._matObr(this.wybrana, 1.7) : this._matObr(this.barwa(this.F[i].grupa), 1.5); o.matrix.copy(o.userData.baza).multiply(new THREE.Matrix4().makeTranslation(0, 0, 1 + r * .11)).multiply(new THREE.Matrix4().makeScale(r, r, 1)); o.matrixWorldNeedsUpdate = true;
  }
  /** Wieża `h` nad swoim gniazdem, w osi gniazda [m]. */
  _poloz(G, h) { G.matrix.copy(G.userData.baza).multiply(new THREE.Matrix4().makeTranslation(0, 0, h)).multiply(new THREE.Matrix4().makeScale(G.userData.skala, G.userData.skala, G.userData.skala)); G.matrixWorldNeedsUpdate = true; }
  /** Broń na gnieździe; null zdejmuje. `ruch` — nowa opada na miejsce, zamiast wyskakiwać. */
  ustaw(i, id, ruch = true) {
    const w = this.wieze[i]; if (w?.id === id) return; if (w?.G) this.grupa.remove(w.G); const G = id ? this._wieza(i, id) : null; this.wieze[i] = { id, G }; if (!G) return; this.grupa.add(G);
    if (ruch) { this.ruchy = this.ruchy.filter((r) => r.i !== i); this.ruchy.push({ i, G, t: 0, h: 90 + 40 * G.userData.skala }); this._poloz(G, 90); }
  }
  /** Podgląd przeciąganej broni: wieża siedzi na gnieździe `i` (stara znika na ten czas) albo null. */
  podglad(i, id) {
    if (this._pod && (this._pod.i !== i || this._pod.id !== id)) { if (this._pod.G) this.grupa.remove(this._pod.G); const w = this.wieze[this._pod.i]; if (w?.G) w.G.visible = true; this._pod = null; }
    if (i === null || i === undefined || this._pod) return; const G = this._wieza(i, id), w = this.wieze[i]; if (w?.G) w.G.visible = false; if (G) { this.grupa.add(G); this._poloz(G, 26); } this._pod = { i, id, G, t: 0 };
  }

  obroc(dx, dy) { this._az -= dx * .0055; this._el = Math.max(-1.35, Math.min(1.45, this._el + dy * .0045)); }
  kolko(d) { this._R = Math.max(420, Math.min(this.dl * 3.4, this._R * Math.exp(d * .0011))); }
  /** Widok na cały okręt: `az`, `el` w radianach. */
  widok(az, el) { this._az = az + Math.round((this._az - az) / (2 * Math.PI)) * 2 * Math.PI; this._el = el; this._R = this.odlCalosci * (Math.abs(Math.sin(az)) > .95 ? 1.1 : 1); this._cel.copy(this.srodek); }
  /** Kamera do gniazda: patrzy na nie z jego strony (gniazdo na dnie ogląda od spodu). */
  doGniazda(i) { const f = this.F[i], n = this.os(i), az = Math.abs(n[2]) > .85 ? this._az : Math.atan2(n[1], n[0]); this._az = az + Math.round((this._az - az) / (2 * Math.PI)) * 2 * Math.PI; this._el = n[2] < 0 ? -.72 : .82; this._R = Math.min(this._R, 900 + 60 * f.skala * 12); this._cel.set(f.p[0], f.p[1], f.p[2]); }
  /** Oś gniazda (w górę od kadłuba). */
  os(i) { const f = this.F[i]; return f.osie ? [f.osie[2], f.osie[5], f.osie[8]] : [0, 0, f.gora]; }
  /** Pole widoku na planszy: środek wolnego miejsca między panelami [ułamki], i jaka część szerokości jest wolna. */
  kadr(W, H, sx, sy, wolne) {
    this.W = W; this.H = H; this.kam.aspect = W / H; this.sr = [sx, sy]; this.tloSr?.value.set(sx, sy); if (this.tloAs) this.tloAs.value = Math.min(W / H, 1.9); const tg = Math.tan(this.kam.fov * RAD / 2), poz = this.dl * .97 / (2 * tg * this.kam.aspect * wolne), pion = this.szer * 1.5 / (2 * tg * .8), d = Math.max(poz, pion); if (this.odlCalosci && Math.abs(this._R - this.odlCalosci) < 1) this._R = d; else if (!this.odlCalosci) { this._R = d; this.R = d * 1.4; } this.odlCalosci = d;
    this.kam.setViewOffset(W, H, (.5 - sx) * W, (.5 - sy) * H, W, H);
  }
  krok(dt) {
    { const m = this.matObr.get(this.wybrana); this.t = (this.t || 0) + dt; if (m) m.opacity = .72 + .28 * Math.sin(this.t * 5); }
    const e = 1 - Math.exp(-dt * 7.5); this.az += (this._az - this.az) * e; this.el += (this._el - this.el) * e; this.R += (this._R - this.R) * e; this.cel.lerp(this._cel, e);
    const c = Math.cos(this.el); this.kam.position.set(this.cel.x + this.R * c * Math.cos(this.az), this.cel.y + this.R * c * Math.sin(this.az), this.cel.z + this.R * Math.sin(this.el)); this.kam.near = Math.max(8, this.R * .06); this.kam.far = this.R + this.dl * 2.4; this.kam.lookAt(this.cel); this.kam.updateProjectionMatrix(); this.kam.updateMatrixWorld(); this._PV = (this._PV ?? new THREE.Matrix4()).multiplyMatrices(this.kam.projectionMatrix, this.kam.matrixWorldInverse);
    for (const r of this.ruchy) { r.t = Math.min(1, r.t + dt / .34); this._poloz(r.G, r.h * (1 - gladko(r.t))); } this.ruchy = this.ruchy.filter((r) => r.t < 1); if (this._pod?.G) { this._pod.t += dt; this._poloz(this._pod.G, 14 + 5 * Math.sin(this._pod.t * 5)); }
  }
  /** Gniazdo na ekranie: { x, y [px], przod — czy widać je od tej strony, r — promień podstawy w px }. */
  miejsce(i) {
    const f = this.F[i], n = this.os(i), v = this.v3.set(f.p[0], f.p[1], f.p[2]), k = this.kam.position, kx = k.x - v.x, ky = k.y - v.y, kz = k.z - v.z, d = Math.sqrt(kx * kx + ky * ky + kz * kz), przod = (n[0] * kx + n[1] * ky + n[2] * kz) / d; v.applyMatrix4(this._PV);
    return { x: (v.x * .5 + .5) * this.W, y: (.5 - v.y * .5) * this.H, przod, r: Math.max(7, 24 * f.skala * (f.rodzina?.startsWith('mars') || f.rodzina?.startsWith('tn') ? 1.15 : .8) * this.H / (2 * Math.tan(this.kam.fov * RAD / 2) * d)) };
  }
  /** Podstawa gniazda jako okrąg leżący na kadłubie → punkty na ekranie [x, y, …]; `k` — powiększenie. */
  obrecz(i, k = 1.2, n = 40) {
    const f = this.F[i], O = f.osie, u = f.gora, r = (this.podstawy[i] || 24 * f.skala) * k, L = (this._obr ??= []); L.length = 0;
    for (let j = 0; j < n; j++) { const a = j / n * 2 * Math.PI, x = Math.cos(a) * r, y = Math.sin(a) * r, v = this.v3; if (O) v.set(f.p[0] + O[0] * x + O[1] * y + O[2], f.p[1] + O[3] * x + O[4] * y + O[5], f.p[2] + O[6] * x + O[7] * y + O[8]); else v.set(f.p[0] + x, f.p[1] + u * y, f.p[2] + u); v.applyMatrix4(this._PV); L.push((v.x * .5 + .5) * this.W, (.5 - v.y * .5) * this.H); }
    return L;
  }
  rysuj() { this.obraz.rysuj(this.scena, this.kam, .55); }

  /** Ikona broni: ta sama wieża, światło w barwach frakcji → kanwa 2D (raz na broń). */
  async ikona(id, [cien, bok, moc], w = 256, h = 144) {
    const rodzina = bronOkretu(id)?.rodzina, f = this.F.find((q) => q.bron === id && q.rodzina); const fam = f?.rodzina ?? rodzina ?? WEAPON3D_FAMILY[id]; if (!fam) return null; const { m, g } = czesciWiezy(fam), S = new THREE.Scene(), G = new THREE.Group(), dodaj = (geo, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, this.mat); q.position.set(x, y, z); G.add(q); };
    if (g.ring) dodaj(g.ring); if (g.housing) dodaj(g.housing); m.barrels.forEach(([y, z], k) => { for (const c of ['barrel', 'spin']) if (g[c]) dodaj(g[c], m.trunnion[0] + (m.barrelShift?.[k] || 0), y, m.trunnion[1] + z); });
    S.add(G, new THREE.HemisphereLight(0xffffff, cien, 1.6)); const s = new THREE.DirectionalLight(0xfff0dc, 5); s.position.set(-1, 1.4, 2); const t = new THREE.DirectionalLight(bok, moc); t.position.set(1, -2, .4); S.add(s, t);
    const b = new THREE.Box3().setFromObject(G), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()), k = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 4000); k.up.set(0, 0, 1); const kier = new THREE.Vector3(-.5, -1, .72).normalize(); k.position.copy(c).addScaledVector(kier, 1000); k.lookAt(c); k.updateMatrixWorld();
    // kadr z rzutu narożników pudła, żeby każda broń wypełniała ikonę tak samo
    let mx = 0, my = 0; const inv = k.matrixWorldInverse; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const v = new THREE.Vector3(x, y, z).applyMatrix4(inv); mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y)); }
    const pol = Math.max(mx, my * w / h) * 1.03; Object.assign(k, { left: -pol, right: pol, top: pol * h / w, bottom: -pol * h / w }); k.updateProjectionMatrix(); return this.obraz.miniatura(S, k, w, h);
  }
}
