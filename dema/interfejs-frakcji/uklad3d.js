// MAPA UKŁADU W PRAWDZIWEJ SKALI — prawdziwe planety gry w prawdziwych odległościach, jeden kilometr = jedna jednostka. Kamera stoi zawsze w zerze, a ciała
// jeżdżą wokół niej (różnice liczone w podwójnej precyzji), więc da się płynnie zejść od całego układu aż do ringu nad Ziemią. Z daleka planety są małe,
// tak jak naprawdę; żeby nie znikły, nigdy nie są mniejsze niż kilka pikseli.
import { THREE, obraz3D } from './obraz3d.js';
import { PAS_KM, SLONCE_KM, UKLAD } from './uklad-dane.js';
import { Fn, abs, attribute, cameraProjectionMatrix, clamp, cross, dot, exp, float, floor, fract, length, max, mix, modelViewMatrix, normalWorld, normalize, positionGeometry, positionWorld, positionWorldDirection, pow, reflect, screenSize, sin, smoothstep, step, texture, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';

const RAD = Math.PI / 180, MAPY = '/assets/planety/solar/', FOV = 34;
/** Mapy i powietrze ciał: `pow` [barwa, grubość w promieniach, siła], `obrot` — która strona patrzy na gracza na starcie [°]. */
const WYGLAD = {
  mercury: { dzien: 'mercury/mercury_hf_color.jpg', noc: 'mercury/mercury_hf_night.jpg', obrot: 40, jasno: 1.1 },
  venus: { dzien: 'venus/venus_atmosphere.jpg', chmury: 'venus/venus_lot_clouds.jpg', pow: [[1, .84, .56], .03, 1.1], obrot: 200, jasno: .92, barwa: [1, .83, .55], kontrast: 1.7 },
  earth: { dzien: 'earth/earth_hf_color.jpg', noc: 'earth/earth_hf_night.jpg', chmury: 'earth/earth_hf_clouds.jpg', woda: 'earth/earth_hf_water.jpg', pow: [[.52, .66, .95], .022, 1.25], obrot: 0, jasno: 1.12 },
  luna: { dzien: 'moons/luna_hf_color.jpg', noc: 'moons/luna_hf_night.jpg', obrot: 150, jasno: 1.15 },
  mars: { dzien: 'mars/mars_hf_color.jpg', noc: 'mars/mars_hf_night.jpg', chmury: 'mars/mars_hf_clouds.jpg', woda: 'mars/mars_hf_water.jpg', pow: [[.95, .66, .5], .02, .95], obrot: 30, jasno: 1.02 },
  jupiter: { dzien: 'jupiter/jupiter_cassini_color.jpg', gaz: true, pow: [[.86, .74, .6], .012, .7], obrot: 210, jasno: 1.2 },
  saturn: { dzien: 'saturn/saturn_hf_color.jpg', gaz: true, pow: [[.95, .84, .62], .012, .7], pierscien: [1.161, 2.335], obrot: 0, jasno: 1.0 },
  uranus: { dzien: 'uranus/uranus_hf_color.jpg', gaz: true, pow: [[.5, .86, .92], .02, .85], prazki: [1.6, 2.02], obrot: 0, jasno: 1.0 },
  neptune: { dzien: 'neptune/neptune_hf_color.jpg', gaz: true, pow: [[.34, .52, 1], .02, 1], obrot: 120, jasno: 1.35 }
};
/** Zastępcza mapa do czasu wczytania. AGENT: osobna dla każdego węzła — three łączy węzły z tą samą teksturą w jedno wiązanie i wszystkie dostałyby potem ostatnią mapę. */
const pusta = (r = 0, g = 0, b = 0, srgb = false) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 0]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.zastepcza = true; return t; };
const kula = new THREE.SphereGeometry(1, 192, 112).rotateX(Math.PI / 2);
/** Zejście od 1 (przy `b`) do 0 (przy `a`): WGSL nie przyjmuje smoothstep z odwróconymi krawędziami. */
const spad = (a, b, x) => smoothstep(b, a, x).oneMinus();
const hasz = (p) => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453));
const szum = Fn(([p]) => { const i = floor(p), f = fract(p), w = f.mul(f).mul(f.mul(-2).add(3)), h = (x, y, z) => hasz(i.add(vec3(x, y, z))); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), w.x), mix(h(0, 1, 0), h(1, 1, 0), w.x), w.y), mix(mix(h(0, 0, 1), h(1, 0, 1), w.x), mix(h(0, 1, 1), h(1, 1, 1), w.x), w.y), w.z); });

/** Kolejka map: jedna naraz, najpierw małe dla wszystkich, potem duże dla ciała, na które gracz patrzy. */
const kolejka = []; let pracuje = false;
function wczytaj(plik, szer, srgb, gotowe) { kolejka.push({ plik, szer, srgb, gotowe }); if (!pracuje) kolej(); }
async function kolej() {
  pracuje = true; while (kolejka.length) { const q = kolejka.shift(); try { const b = await (await fetch(MAPY + q.plik)).blob(), o = await createImageBitmap(b, { resizeWidth: q.szer, resizeHeight: q.szer / 2, resizeQuality: 'medium', colorSpaceConversion: 'none' }), t = new THREE.Texture(o); if (q.srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; q.gotowe(t); } catch (e) { console.warn('mapa planety', q.plik, e.message); } } pracuje = false;
}

class Cialo {
  constructor(id, dane, scena) {
    this.id = id; this.dane = dane; this.w = WYGLAD[id]; this.R = dane.R; this.p = [dane.x, dane.y, 0]; this.slonce = uniform(new THREE.Vector3(1, 0, 0)); this.srodek = uniform(new THREE.Vector3()); this.promien = uniform(1); this.grupa = new THREE.Group(); scena.add(this.grupa); const w = this.w, N0 = normalize(normalWorld), L = this.slonce, v = normalize(positionWorld).negate(), q = vec2(uv().x, uv().y.oneMinus());
    this.tex = { dzien: texture(pusta(110, 104, 98, true), q), noc: texture(pusta(0, 0, 0, true), q), chmury: texture(pusta(), q), woda: texture(pusta(), q) }; const T = this.tex, wsch = normalize(cross(vec3(0, 0, 1), N0)), ndl = dot(N0, L), ndv = max(dot(N0, v), 0), dzien = smoothstep(w.gaz || w.pow ? -.1 : -.015, w.gaz || w.pow ? .3 : .12, ndl), sw = max(ndl, 0).mul(.82).add(dzien.mul(.18));
    const mapa = w.kontrast ? pow(T.dzien.rgb, vec3(w.kontrast)).mul(vec3(...w.barwa)) : T.dzien.rgb; let c = mapa.mul(sw).mul(w.jasno); if (w.woda) c = c.add(vec3(1, .93, .8).mul(pow(max(dot(reflect(L.negate(), N0), v), 0), 90)).mul(T.woda.r).mul(.9).mul(dzien));
    if (w.chmury) { const cien = texture(pusta(), q.add(vec2(dot(L, wsch).mul(-.0035), .002))); this.tex.cien = cien; const ch = smoothstep(.1, .85, T.chmury.r); c = c.mul(cien.r.mul(.42).oneMinus()); c = mix(c, (id === 'venus' ? vec3(.86, .7, .46) : vec3(.92, .93, .95)).mul(sw).mul(id === 'venus' ? .8 : 1.05), ch.mul(id === 'venus' ? .5 : .8)); }
    if (w.pierscien) { const os = vec3(...dane.os), s = dot(N0, os).negate().div(dot(L, os)), r = length(N0.add(L.mul(s))), a = texture(pusta(0, 0, 0, true), vec2(r.sub(w.pierscien[0]).div(w.pierscien[1] - w.pierscien[0]), .5)); this.tex.pierCien = a; c = c.mul(a.a.mul(step(0, s)).mul(step(w.pierscien[0], r)).mul(step(r, w.pierscien[1])).mul(.72).oneMinus()); }
    if (w.gaz) c = c.mul(pow(ndv, .42).mul(.72).add(.28)); if (w.noc) c = c.add(T.noc.rgb.mul(vec3(1.5, 1.12, .8)).mul(spad(.06, -.14, ndl)).mul(2.6));
    if (w.pow) { const [b, , sila] = w.pow, zachod = spad(.34, 0, abs(ndl.sub(.02))); c = c.add(vec3(...b).mul(pow(ndv.oneMinus(), 3.1)).mul(dzien).mul(.62 * sila)); c = c.add(vec3(1, .42, .16).mul(pow(ndv.oneMinus(), 2)).mul(zachod).mul(.16 * sila)); }
    const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = c; m.name = `mapa: ${id}`; this.kula = new THREE.Mesh(kula, m); this.kula.frustumCulled = false; this.grupa.add(this.kula);
    // obrót: oś ciała, potem południk startowy
    const os = new THREE.Vector3(...(dane.os || [0, 0, 1])).normalize(); this.kula.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), os).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), w.obrot * RAD)); this.spin = 0;
    if (w.pow) { const [b, h, sila] = w.pow, D = normalize(positionWorld), Q = D.mul(max(dot(this.srodek, D), 0)).sub(this.srodek), e = length(Q).div(this.promien), g = exp(max(e.sub(1), 0).div(h).mul(-1.9)), lit = smoothstep(-.34, .42, dot(normalize(Q), L)), przod = pow(max(dot(D, L), 0), 9).mul(1.7), a = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); a.colorNode = mix(vec3(1, .5, .24), vec3(...b), smoothstep(.06, .5, lit)).mul(g).mul(lit.add(przod)).mul(spad(1 + h * 3, 1 + h * 1.6, e)).mul(1.15 * sila); a.name = `mapa: powietrze ${id}`; this.niebo = new THREE.Mesh(kula, a); this.niebo.scale.setScalar(1 + h * 3.1); this.niebo.renderOrder = 3; this.niebo.frustumCulled = false; this.grupa.add(this.niebo); }
    if (w.pierscien || w.prazki) this._pierscien(os, w); if (dane.ring) this._ring(dane.ring); this.duze = false; this._wczytaj(2048);
  }
  _pierscien(os, w) {
    const [a, b] = w.pierscien || w.prazki, r = length(positionGeometry.xy), t = r.sub(a).div(b - a), p = positionWorld.sub(this.srodek), wz = dot(p, this.slonce), bok = length(p.sub(this.slonce.mul(wz))).div(this.promien), cien = step(wz, 0).mul(spad(1.015, .985, bok)), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true });
    if (w.pierscien) { const z = this.tex.pierscien = texture(pusta(0, 0, 0, true), vec2(t, .5)); m.colorNode = z.rgb.mul(vec3(1.55, 1.36, 1.12)).mul(cien.mul(.96).oneMinus()).mul(1.45); m.opacityNode = z.a.mul(.96); }
    else { let s = float(0); for (const [x, sz, sl] of [[.09, .006, .35], [.15, .006, .35], [.2, .006, .4], [.36, .008, .5], [.42, .008, .5], [.62, .007, .45], [.72, .008, .5], [.97, .016, 1]]) s = s.add(exp(pow(t.sub(x).div(sz), 2).negate()).mul(sl)); m.colorNode = vec3(.72, .78, .82).mul(cien.oneMinus()); m.opacityNode = clamp(s, 0, 1).mul(.8); }
    const g = new THREE.RingGeometry(a, b, 256, 1); this.dysk = new THREE.Mesh(g, m); this.dysk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), os); this.dysk.frustumCulled = false; this.dysk.renderOrder = 2; m.name = `mapa: pierścień ${this.id}`; this.grupa.add(this.dysk); if (w.pierscien) wczytaj('saturn/rings_alpha.png', 4096, true, (t2) => { this.tex.pierscien.value = t2; this.tex.pierCien.value = t2; });
  }
  /** Ring Terra Novy: cienka, zamieszkana obręcz 350 km nad gruntem. Po nocnej stronie świecą okna i drogi. */
  _ring({ r }) {
    const k = r / this.R, g = new THREE.CylinderGeometry(k, k, .0088, 1024, 1, true).rotateX(Math.PI / 2), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), N = normalize(vec3(positionWorld.sub(this.srodek).xy, 0)), x = uv().x.mul(2600), y = uv().y, h = fract(sin(floor(x).mul(12.9898)).mul(43758.5453)), dz = max(dot(N, this.slonce), 0), okna = step(.38, h).mul(spad(.5, .1, abs(fract(x).sub(.5)))).mul(spad(.34, .2, abs(y.sub(.5)))), linia = spad(.07, 0, abs(y.sub(.16))).add(spad(.07, 0, abs(y.sub(.84))));
    const noc = smoothstep(0, .45, dz).oneMinus().mul(.86).add(.14); m.colorNode = vec3(.62, .58, .5).mul(h.mul(.3).add(.72)).mul(dz.mul(.92).add(.03)).add(vec3(1.9, 1.35, .72).mul(okna).mul(h.mul(.9).add(.4)).mul(noc)).add(vec3(.5, 1.25, 1.5).mul(linia).mul(.75).mul(noc)); m.name = 'mapa: ring Terra Novy'; this.ring = new THREE.Mesh(g, m); this.ring.frustumCulled = false; this.grupa.add(this.ring);
  }
  _wczytaj(szer) { const w = this.w, T = this.tex, daj = (k, srgb, ...n) => w[k] && wczytaj(w[k], szer, srgb, (t) => { for (const q of n) if (T[q]) { const s = T[q].value; T[q].value = t; if (n.indexOf(q) === 0) s.dispose(); } }); daj('dzien', true, 'dzien'); daj('noc', true, 'noc'); daj('chmury', false, 'chmury', 'cien'); if (szer < 4096) daj('woda', false, 'woda'); }
  /** Większe mapy, gdy ciało zajmuje spory kawałek ekranu (raz). */
  zbliska() { if (this.duze) return; this.duze = true; this._wczytaj(4096); }
}

export class Uklad3D {
  constructor() { this.scena = new THREE.Scene(); this.kam = new THREE.PerspectiveCamera(FOV, 1.78, 2, 4e7); this.kam.up.set(0, 0, 1); this.cel = [0, 0, 0]; this.az = 0; this.el = .2; this.odl = 2e4; this.lot = null; this.ciala = {}; this.t = 0; this.sr = [.5, .5]; this.baza = null; }
  async wczytaj() {
    this.obraz = await obraz3D(); const S = this.scena; for (const [id, d] of Object.entries(UKLAD)) this.ciala[id] = new Cialo(id, d, S); this._niebo(); this._slonce(); this._pas(); this._ksiezyce(); this.gotowy = true; return this;
  }
  _niebo() {
    const d = normalize(positionWorldDirection), warstwa = (F, prog, r, moc) => { const p = d.mul(F), i = floor(p), f = fract(p).sub(.5), h = hasz(i), j = vec3(hasz(i.add(11.3)), hasz(i.add(27.1)), hasz(i.add(43.7))).sub(.5).mul(.62), b = spad(r, r * .2, length(f.sub(j))).mul(step(prog, h)); return mix(vec3(1, .82, .64), vec3(.7, .82, 1), hasz(i.add(5.5))).mul(b).mul(pow(max(h.sub(prog), 0).div(1 - prog), 3).mul(moc).add(moc * .08)); };
    const os = normalize(vec3(.32, .5, .8)), pas = exp(pow(dot(d, os).div(.2), 2).negate()), mgla = szum(d.mul(3.2)).mul(.55).add(szum(d.mul(8.3)).mul(.3)).add(szum(d.mul(19)).mul(.15)); this.scena.backgroundNode = vec4(warstwa(150, .93, .1, 2.2).add(warstwa(310, .88, .15, .7)).add((this.barwaMgly = uniform(new THREE.Vector3(.016, .011, .014))).mul(pas).mul(pow(mgla, 2.4)).mul(5)).add(vec3(.0016, .0011, .0017)), 1);
  }
  /** Odcień mgławicy w tle: bierze go z barw frakcji. */
  mgla(k) { this.barwaMgly.value.set(...k); }
  _slonce() {
    const m = new THREE.MeshBasicNodeMaterial(), n = max(dot(normalize(normalWorld), normalize(positionWorld).negate()), 0), z = szum(positionGeometry.mul(26)).mul(.5).add(szum(positionGeometry.mul(61)).mul(.5)); m.colorNode = mix(vec3(5.5, 2.1, .5), vec3(9, 6.6, 3.9), pow(n, .55)).mul(z.mul(.5).add(.72)); this.slonce = new THREE.Mesh(kula, m); this.slonce.frustumCulled = false; this.scena.add(this.slonce);
    const g = new THREE.PlaneGeometry(2, 2), b = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), p = uv().sub(.5).mul(2), r = length(p), rs = this.rs = uniform(.05), e = max(r.sub(rs), 0), k = spad(1, .15, r); b.colorNode = vec3(1, .74, .42).mul(exp(e.div(rs.mul(1.6).add(.012)).negate()).mul(1.5)).add(vec3(1, .6, .3).mul(exp(e.mul(-9))).mul(.34)).add(vec3(.9, .55, .34).mul(exp(e.mul(-3.4))).mul(.075)).mul(k); this.blask = new THREE.Mesh(g, b); this.blask.frustumCulled = false; this.blask.renderOrder = 5; this.scena.add(this.blask);
  }
  /** Pas asteroid: kilkanaście tysięcy punktów w prawdziwym pierścieniu, a przy celu podróży prawdziwe bryły skał. */
  _pas() {
    let s = 77; const los = () => (s = (s * 16807) % 2147483647) / 2147483647, N = 22000, P = new Float32Array(N * 4), G = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); G.setAttribute('position', q.attributes.position); G.setAttribute('uv', q.attributes.uv); G.setIndex(q.index);
    for (let i = 0; i < N; i++) { const a = los() * Math.PI * 2, w = (los() + los() + los()) / 3, r = PAS_KM.od + (PAS_KM.do - PAS_KM.od) * (.5 + (w - .5) * 1.35), g = .82 + .18 * Math.sin(a * 5 + 1.3) * Math.sin(a * 11); P[i * 4] = Math.cos(a) * r; P[i * 4 + 1] = Math.sin(a) * r; P[i * 4 + 2] = (los() - .5) * 26000 * g; P[i * 4 + 3] = .35 + los() ** 5 * 2.6; } G.setAttribute('miejsce', new THREE.InstancedBufferAttribute(P, 4)); G.instanceCount = N;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), a = attribute('miejsce', 'vec4'), mv = modelViewMatrix.mul(vec4(a.xyz, 1)), clip = cameraProjectionMatrix.mul(mv), px = max(a.w.mul(.62).mul(this.pxPas = uniform(1)), a.w.mul(150).div(mv.z.negate()).mul(this.ogn = uniform(1000))).min(2.6), v = varying(a.w, 'wPas'); m.vertexNode = vec4(clip.xy.add(positionGeometry.xy.mul(px).mul(2).div(screenSize).mul(clip.w)), clip.zw); m.colorNode = vec3(.56, .43, .34).mul(v.mul(.16).add(.5)); m.opacityNode = clamp(v.mul(.5).add(.3), 0, 1).mul(this.alfaPasa = uniform(1)).mul(spad(1, .55, length(uv().sub(.5).mul(2)))); m.name = 'mapa: pas asteroid'; this.pas = new THREE.Mesh(G, m); this.pas.frustumCulled = false; this.pas.renderOrder = 1; this.scena.add(this.pas);
    const L = uniform(new THREE.Vector3(...PAS_KM.cel).normalize().negate()), sk = new THREE.MeshBasicNodeMaterial(), nw = normalize(normalWorld); sk.colorNode = mix(vec3(.3, .25, .21), vec3(.46, .4, .34), szum(positionGeometry.mul(5))).mul(max(dot(nw, L), 0).mul(1.25).add(.01)).mul(szum(positionGeometry.mul(17)).mul(.5).add(.72)); this.skaly = new THREE.Group(); this.scena.add(this.skaly); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    for (let k = 0; k < 4; k++) { const g = new THREE.IcosahedronGeometry(1, 12), p = g.attributes.position, v3 = new THREE.Vector3(), f = [los() * 9, los() * 9, los() * 9]; for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i); const x = v3.x, y = v3.y, z = v3.z; let d = 1 + .3 * Math.sin(x * 2.1 + f[0]) * Math.cos(y * 1.8 + f[1]) + .2 * Math.sin(z * 3.2 + f[2] + x) + .09 * Math.sin(x * 7.3 + f[1]) * Math.sin(y * 6.7 + z * 5) + .035 * Math.sin(x * 17 + z * 13) * Math.sin(y * 19); for (const [a2, b2, c2] of [[.6, .5, .62], [-.7, .2, .4], [.1, -.8, .5], [-.3, .5, -.8]]) { const o = Math.hypot(x - a2, y - b2, z - c2); if (o < .5) d -= .16 * (1 - (o / .5) ** 2); } p.setXYZ(i, x * d * (1.15 + k * .08), y * d, z * d * (.82 - k * .05)); } g.computeVertexNormals(); const I = new THREE.InstancedMesh(g, sk, 60); for (let i = 0; i < 60; i++) { const R = i < 2 ? 70 + 55 * los() : 2 + 40 * los() ** 5, od = i < 2 ? 320 + 560 * los() : 380 + 3300 * los(), a2 = los() * 6.283; Q.setFromEuler(E.set(los() * 6, los() * 6, los() * 6)); M.compose(new THREE.Vector3(Math.cos(a2) * od, Math.sin(a2) * od, (los() - .5) * 820), Q, new THREE.Vector3(R, R, R)); I.setMatrixAt(i, M); } I.frustumCulled = false; this.skaly.add(I); }
  }
  /** Mniejsze księżyce olbrzymów: kule w swojej skali przy planecie. */
  _ksiezyce() { this.male = []; for (const [id, c] of Object.entries(this.ciala)) for (const k of c.dane.ksiezyce) { const m = new THREE.MeshBasicNodeMaterial(), n = normalize(normalWorld), f = { Io: [.86, .74, .36], Europa: [.82, .78, .7], Tytan: [.86, .62, .3] }[k.nazwa] || [.6, .58, .55]; m.colorNode = vec3(...f).mul(szum(positionGeometry.mul(4)).mul(.4).add(.72)).mul(szum(positionGeometry.mul(13)).mul(.3).add(.8)).mul(max(dot(n, c.slonce), 0).mul(1.35).add(.004)); const s = new THREE.Mesh(kula, m); s.frustumCulled = false; this.scena.add(s); this.male.push({ ...k, planeta: id, siatka: s, p: [c.p[0] + k.x, c.p[1] + k.y, k.z] }); } }

  // ---- kamera
  kadr(W, H, sx, sy) { this.W = W; this.H = H; this.sr = [sx, sy]; this.f = H / (2 * Math.tan(FOV * RAD / 2)); this.kam.aspect = W / H; this.kam.setViewOffset(W, H, (.5 - sx) * W, (.5 - sy) * H, W, H); this.kam.updateProjectionMatrix(); }
  obroc(dx, dy) { this.az -= dx * .0045; this.el = Math.max(-1.2, Math.min(1.5, this.el + dy * .004)); if (this.lot) this.lot = null; }
  /** Kółko: zbliżenie; `min` — najbliżej, jak wolno przy tym ciele [km]. */
  kolko(d, min) { this.lot = null; this._odl = Math.max(min, Math.min(1.15e7, (this._odl ?? this.odl) * Math.exp(d * .0013))); }
  /**
   * Lot kamery w skali: po drodze oddala się tak, żeby było widać całą trasę, i przesuwa się z prędkością zależną od oddalenia. Dzięki temu widać,
   * jak daleko jest do celu. `czas` [s]; null — postęp podaje `postep(k)` (podróż okrętu).
   */
  lec(cel, odl, az = this.az, el = this.el, czas = null) {
    const A = this.cel.slice(), L = Math.hypot(cel[0] - A[0], cel[1] - A[1], cel[2] - A[2]), a = Math.log(this.odl), b = Math.log(odl), sr = Math.log(Math.max(1, L * .85)), m = sr > (a + b) / 2 ? 2 * sr - (a + b) / 2 : (a + b) / 2, D = (k) => Math.exp((1 - k) ** 2 * a + 2 * k * (1 - k) * m + k * k * b), N = 96, S = [0]; for (let i = 1; i <= N; i++) S.push(S[i - 1] + D((i - .5) / N)); let d = az - this.az; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    this._odl = null; this.lot = { A, B: cel.slice(), D, S, N, az0: this.az, daz: d, el0: this.el, el, t: 0, reczny: czas === null, czas: czas ?? 1, k: 0 }; if (czas === null) this._naLocie(0); return czas;
  }
  /** Czas przelotu kamery do miejsca `cel` [s]: dłuższy, gdy dalej. */
  czasLotu(cel, odl) { const L = Math.hypot(cel[0] - this.cel[0], cel[1] - this.cel[1]), d = Math.max(this.odl, odl); return Math.min(3.4, 1.1 + .55 * Math.max(0, Math.log10(1 + L / d * 3)) + .12 * Math.abs(Math.log(this.odl / odl))); }
  _naLocie(k) { const l = this.lot, x = Math.max(0, Math.min(1, k)) * l.N, i = Math.min(l.N - 1, Math.floor(x)), s = (l.S[i] + (l.S[i + 1] - l.S[i]) * (x - i)) / l.S[l.N]; for (let j = 0; j < 3; j++) this.cel[j] = l.A[j] + (l.B[j] - l.A[j]) * s; this.odl = l.D(k); const e = k * k * (3 - 2 * k); this.az = l.az0 + l.daz * e; this.el = l.el0 + (l.el - l.el0) * e; l.k = k; }
  postep(k) { if (this.lot) this._naLocie(k); }

  krok(dt) {
    this.t += dt; const l = this.lot; if (l && !l.reczny) { l.t += dt / l.czas; const x = Math.min(1, l.t); this._naLocie(x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2); if (x >= 1) this.lot = null; } if (!this.lot && this._odl) { this.odl *= Math.exp(Math.log(this._odl / this.odl) * (1 - Math.exp(-dt * 9))); if (Math.abs(this._odl / this.odl - 1) < 1e-4) this._odl = null; }
    // kamera w zerze: oko = cel − kierunek patrzenia · odległość, a wszystkie ciała są przesunięte o −oko
    const { v, pr, gora } = this._osie(this.az, this.el), o = this.oko = this.cel.map((x, i) => x - v[i] * this.odl); this.v = v; this.pr = pr; this.gora = gora;
    this.kam.position.set(0, 0, 0); this.kam.lookAt(v[0], v[1], v[2]); this.kam.updateMatrixWorld(); const najm = this.najmniej || 5;
    for (const q of Object.values(this.ciala)) { const d = [q.p[0] - o[0], q.p[1] - o[1], q.p[2] - o[2]], l2 = Math.hypot(...d), R = Math.max(q.R, najm * (q.id === 'luna' ? .55 : q.w.gaz ? 1.35 : 1) * l2 / this.f); q.rys = R; q.dal = l2; q.px = R * this.f / l2; q.grupa.position.set(d[0], d[1], d[2]); q.grupa.scale.setScalar(R); q.srodek.value.set(d[0], d[1], d[2]); q.promien.value = R; const s = Math.hypot(q.p[0], q.p[1]); q.slonce.value.set(-q.p[0] / s, -q.p[1] / s, 0); q.grupa.visible = !(q.id === 'luna' && q.px < 3 && R > q.R * 3); if (q.px > this.H * .16) q.zbliska(); }
    for (const k of this.male) { const c2 = this.ciala[k.planeta], sk = c2.rys / c2.R, wid = sk < 1.02 && k.R * this.f / c2.dal > 2; k.widac = wid; k.siatka.visible = wid; if (!wid) continue; k.siatka.position.set(k.p[0] - o[0], k.p[1] - o[1], k.p[2] - o[2]); k.siatka.scale.setScalar(k.R); k.dal = Math.hypot(...k.siatka.position); }
    const s = Math.hypot(...o), Rs = Math.max(SLONCE_KM, 5.5 * s / this.f); this.slonce.position.set(-o[0], -o[1], -o[2]); this.slonce.scale.setScalar(Rs); const Rb = Math.max(Rs * 15, .19 * s); this.blask.position.copy(this.slonce.position); this.blask.quaternion.copy(this.kam.quaternion); this.blask.scale.setScalar(Rb); this.rs.value = Rs / Rb; this.dalSlonca = s;
    this.pas.position.set(-o[0], -o[1], -o[2]); this.pxPas.value = this.H / 1080 * .8; this.ogn.value = this.f; this.alfaPasa.value = Math.min(1, .28 + 2.2e5 / this.odl); const C = PAS_KM.cel; this.skaly.position.set(C[0] - o[0], C[1] - o[1], C[2] - o[2]); this.skaly.visible = this.skaly.position.length() < 1.2e5;
  }
  rysuj() { this.obraz.rysuj(this.scena, this.kam, .8); }
  /** Osie kadru: kierunek patrzenia, w prawo i w górę ekranu. */
  _osie(az, el) { const c = Math.cos(el), v = [Math.cos(az) * c, Math.sin(az) * c, -Math.sin(el)], pr = [Math.sin(az), -Math.cos(az), 0]; return { v, pr, gora: [v[2] * pr[1], -v[2] * pr[0], v[1] * pr[0] - v[0] * pr[1]] }; }
  /** Miejsce w układzie [km] → { x, y [px], d — odległość od oka [km], przed }. */
  rzut(X, Y, Z = 0) { return this._rzut(X, Y, Z, this.oko, this); }
  /** To samo dla innego ustawienia kamery niż bieżące: szukanie kadru, zanim kamera tam poleci. */
  rzutZ([X, Y, Z = 0], cel, odl, az, el) { const k = this._osie(az, el); return this._rzut(X, Y, Z, cel.map((x, i) => x - k.v[i] * odl), k); }
  _rzut(X, Y, Z, o, { v, pr, gora }) { const x = X - o[0], y = Y - o[1], z = Z - o[2], g = x * v[0] + y * v[1] + z * v[2], p = x * pr[0] + y * pr[1], u = x * gora[0] + y * gora[1] + z * gora[2]; return { x: this.sr[0] * this.W + p / g * this.f, y: this.sr[1] * this.H - u / g * this.f, d: g, przed: g > 0, w: [x, y, z] }; }
  /** Czy punkt z `rzut` chowa się za którymś z ciał (promień od oka przecina kulę przed punktem). `blizej` — część drogi, na jakiej punkt jeszcze widać. */
  zaslania(e, blizej = 1) {
    const [x, y, z] = e.w, l = Math.sqrt(x * x + y * y + z * z) || 1;
    for (const id in this.ciala) { const q = this.ciala[id]; if (q.px < 3 || !q.grupa.visible) continue; const c = q.grupa.position, b = (c.x * x + c.y * y + c.z * z) / l; if (b <= 0) continue; const h = q.rys * q.rys - (c.x * c.x + c.y * c.y + c.z * c.z - b * b); if (h > 0 && b - Math.sqrt(h) < l * blizej) return true; }
    return false;
  }
}
