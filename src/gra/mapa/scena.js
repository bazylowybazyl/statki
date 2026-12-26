// ============================================================
// NOWA GRA — SCENA MAPY UKŁADU: prawdziwe planety gry w prawdziwych odległościach, rysowane przez `Core3D.renderZone` zamiast świata.
//
// Miejsce i wielkość każdego ciała liczy `rozstaw.js` (oko w zerze, `k` — kawałek głębi), kamera to rzut `kamera.js`, wygląd — `materialy.js`.
// TEKSTURY SĄ Z GRY, bez drugiego kompletu: `zrodlo(id)` oddaje te same obiekty { dzien, noc, woda, chmury, obrot }, a ciało, którego gra nie rysuje,
// dostaje sam kolor. Planeta z reguł nie ma tekstur: jej kula czyta kafle gry (`kaflePlanety`), a przy otwartej mapie wybiera je kamera mapy (`trzymajKafle`). Oś i obrót kuli: osie lądowania (`dane.js`), a w dawnym układzie obrót siatki gry.
// Świateł nie ma, cały zestaw siatek jest stały, więc rozgrzewka (`siatki()`) obejmuje wszystko, co mapa kiedykolwiek narysuje.
// ============================================================
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { prng } from '../../okrety-szkielet/stale.js';
import { teksturyProfilu } from '../../3d/pierscienie/tekstury.js';
import { PLANET_MAPS } from '../../3d/planetMaps.js';
import { kaflePlanety, zestawPlanety } from '../../3d/planetaReguly/globZRegul.js';
import { POLE_WIDZENIA, SRODEK_KADRU } from './kamera.js';
import { PROMIEN_POWIETRZA, kluczeDysku, kluczeKsiezyca, kluczeKuli, kluczePowietrza, materialBlasku, materialDysku, materialKsiezyca, materialKuli, materialNieba, materialPasa, materialPowietrza, materialRingu, materialSkal, materialSlonca } from './materialy.js';
import { POWIETRZE, SKALY, rozrzucSkaly } from './rozstaw.js';

/** Wygląd ciał: `jasno`, `air` [barwa, siła] powietrza, `barwa` i `kontrast` mapy dnia, `chmury` [barwa, krycie, ile barwy z mapy chmur], `pierscien` — jasność dysku. */
const CHMURY = [[0.966, 0.977, 0.998], 0.8, 1];
const WYGLAD = Object.freeze({
  mercury: { jasno: 1.1 }, luna: { jasno: 1.15 },
  venus: { jasno: 0.92, air: [[1, 0.84, 0.56], 1.1], barwa: [1, 0.83, 0.55], kontrast: 1.7, chmury: [[0.688, 0.56, 0.368], 0.5, 0] },
  earth: { jasno: 1.12, air: [[0.52, 0.66, 0.95], 1.25], chmury: CHMURY }, mars: { jasno: 1.02, air: [[0.95, 0.66, 0.5], 0.95], chmury: CHMURY }, planeta21: { jasno: 1, air: [[0.5, 0.68, 1], 1.2], barwa: [0.4, 0.62, 0.8] },
  jupiter: { jasno: 1.2, air: [[0.86, 0.74, 0.6], 0.7] }, saturn: { jasno: 1, air: [[0.95, 0.84, 0.62], 0.7], pierscien: 1 }, uranus: { jasno: 1, air: [[0.5, 0.86, 0.92], 0.85], pierscien: 1.5 }, neptune: { jasno: 1.35, air: [[0.34, 0.52, 1], 1], pierscien: 1.6 }
});
/** Barwy księżyców bez mapy. */
const KSIEZYCE = Object.freeze({ tytan: [0.86, 0.62, 0.3], io: [0.86, 0.74, 0.36], europa: [0.82, 0.78, 0.7] }), SZARY = [0.6, 0.58, 0.55], BIEL = [1, 1, 1];
const PUNKTOW_PASA = 22000, SZER_RINGU = 56, Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), _oko = new THREE.Vector3(), _obrot = new THREE.Quaternion();
const siatka = (geo, mat, kolejnosc = 0) => { const m = new THREE.Mesh(geo, mat); m.name = mat.name; m.frustumCulled = false; m.renderOrder = kolejnosc; return m; };

export class ScenaMapy {
  /** M — `zbudujMape`, R — `Rozstaw`, zrodlo(id) → tekstury i obrót ciała z gry albo null. */
  constructor(M, R, zrodlo) {
    this.M = M; this.R = R; this.zrodlo = zrodlo; this.scena = new THREE.Scene(); this.scena.name = 'mapa układu';
    this.kamera = new THREE.PerspectiveCamera(POLE_WIDZENIA, 1.78, 1, 100); this.kamera.up.set(0, 0, 1); this._okno = '';
    this.kula = new THREE.SphereGeometry(1, 192, 112); this.ciala = M.ciala.map((c) => this._cialo(c));
    this.mgla = uniform(new THREE.Vector3()); this.niebo = siatka(new THREE.BoxGeometry(2, 2, 2), materialNieba(this.mgla), -1000);
    this.slonce = siatka(this.kula, materialSlonca()); this.rs = uniform(0.05); this.blask = siatka(new THREE.PlaneGeometry(2, 2), materialBlasku(this.rs), 5);
    this.scena.add(this.niebo, this.slonce, this.blask); this._pas(); this._skaly();
  }
  /** Wszystko, co trzeba skompilować przed odsłonięciem gry. */
  siatki() { return this.scena; }

  _cialo(c) {
    const W = WYGLAD[c.id] || {}, u = kluczeKuli(), gaz = c.pierscienie !== null || c.id === 'jupiter', v = u.uSwiatlo.value, grupa = new THREE.Group(), air = W.air;
    u.uSlonce.value.set(...c.slonce); v.set(W.jasno ?? 1, air ? -0.1 : -0.015, air ? 0.3 : 0.12, gaz ? 1 : 0); u.uGryz.value = c.gryz; if (air) u.uPowietrze.value.set(...air[0], air[1]);
    const id = !c.pelnaPokrywa && PLANET_MAPS[c.mapy]?.reguly, reguly = id ? { kafle: kaflePlanety(id), R: zestawPlanety(id).dane.R } : null, kula = siatka(this.kula, materialKuli(c.id, u, reguly)), S = { reguly, c, W, u, grupa, kula, niebo: null, dysk: null, ring: null, ksiezyce: [] }; grupa.add(kula); this.scena.add(grupa);
    if (c.osie) { const o = c.osie, a = (i) => new THREE.Vector3(o[i], o[i + 1], o[i + 2]); kula.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a(0), a(3), a(6))); }
    if (air) { const p = kluczePowietrza(u.uSlonce); p.uGaz.value.set(...air[0], air[1]); p.uGruby.value = POWIETRZE[c.id]; S.niebo = siatka(this.kula, materialPowietrza(c.id, p), 2); S.niebo.scale.setScalar(1 + PROMIEN_POWIETRZA * POWIETRZE[c.id]); grupa.add(S.niebo); }
    const P = c.pierscienie;
    if (P) {
      const { profil } = teksturyProfilu(c.id), d = kluczeDysku(u.uSlonce, profil); d.uOs.value.set(...P.n); d.uZakres.value.set(P.od, P.dokad, W.pierscien ?? 1, 0); u.tProfil.value = profil; u.uPierscien.value.set(...P.n, 1); u.uZakres.value.set(P.od, P.dokad, 0, 0);
      S.dysk = siatka(new THREE.RingGeometry(P.od, P.dokad, 256, 1), materialDysku(c.id, d), 3); S.dysk.quaternion.setFromUnitVectors(Z, d.uOs.value); grupa.add(S.dysk);
    }
    if (c.ring) {
      const r = c.ring / c.R; this.ringSrodek = uniform(new THREE.Vector3()); S.ring = siatka(new THREE.CylinderGeometry(r, r, SZER_RINGU / c.R, 1024, 1, true).rotateX(Math.PI / 2), materialRingu(this.ringSrodek, uniform(u.uSlonce.value))); grupa.add(S.ring);
    }
    for (const k of c.ksiezyce) { const s = siatka(this.kula, materialKsiezyca(k.id, kluczeKsiezyca(u.uSlonce, KSIEZYCE[k.id] || SZARY))); this.scena.add(s); S.ksiezyce.push(s); }
    return S;
  }

  /** Kilkanaście tysięcy punktów w prawdziwym pierścieniu pasa. */
  _pas() {
    const los = prng(77), { od, dokad } = this.M.pas, P = new Float32Array(PUNKTOW_PASA * 4), G = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), grub = 26000 * this.M.skala.orbity;
    for (let i = 0; i < P.length; i += 4) { const a = los() * Math.PI * 2, r = od + (dokad - od) * (0.5 + ((los() + los() + los()) / 3 - 0.5) * 1.35); P[i] = Math.cos(a) * r; P[i + 1] = Math.sin(a) * r; P[i + 2] = (los() - 0.5) * grub * (0.82 + 0.18 * Math.sin(a * 5 + 1.3) * Math.sin(a * 11)); P[i + 3] = 0.35 + los() ** 5 * 2.6; }
    G.setAttribute('position', q.attributes.position); G.setAttribute('uv', q.attributes.uv); G.setIndex(q.index); G.setAttribute('miejsce', new THREE.InstancedBufferAttribute(P, 4)); G.instanceCount = PUNKTOW_PASA;
    this.pasPx = uniform(1); this.pasF = uniform(1000); this.pasAlfa = uniform(1); this.pas = siatka(G, materialPasa(this.pasPx, this.pasF, this.pasAlfa), 1); this.scena.add(this.pas);
  }
  /** Bryły skał przy celu podróży do pasa. */
  _skaly() {
    const los = prng(1977), J = this.M.skala.ciala, T = this.R.skaly.kule = rozrzucSkaly(los, J), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(); this.slonceSkal = uniform(new THREE.Vector3(1, 0, 0)); this.skaly = new THREE.Group(); this.scena.add(this.skaly);
    const mat = materialSkal(this.slonceSkal);
    for (let k = 0; k < SKALY.ksztaltow; k++) {
      const g = new THREE.InstancedBufferGeometry().copy(new THREE.IcosahedronGeometry(1, 12)), p = g.attributes.position, f = [los() * 9, los() * 9, los() * 9], n = SKALY.ile, obrot = new Float32Array(4 * n);
      for (let i = 0; i < p.count; i++) {
        const { x, y, z } = v.fromBufferAttribute(p, i); let d = 1 + 0.3 * Math.sin(x * 2.1 + f[0]) * Math.cos(y * 1.8 + f[1]) + 0.2 * Math.sin(z * 3.2 + f[2] + x) + 0.09 * Math.sin(x * 7.3 + f[1]) * Math.sin(y * 6.7 + z * 5) + 0.035 * Math.sin(x * 17 + z * 13) * Math.sin(y * 19);
        for (const [a, b, c] of [[0.6, 0.5, 0.62], [-0.7, 0.2, 0.4], [0.1, -0.8, 0.5], [-0.3, 0.5, -0.8]]) { const o = Math.sqrt((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2); if (o < 0.5) d -= 0.16 * (1 - (o / 0.5) ** 2); }
        p.setXYZ(i, x * d * (1.15 + k * 0.08), y * d, z * d * (0.82 - k * 0.05));
      }
      g.computeVertexNormals(); for (let i = 0; i < n; i++) q.setFromEuler(e.set(los() * 6, los() * 6, los() * 6)).toArray(obrot, 4 * i);
      g.setAttribute('iMiejsce', new THREE.InstancedBufferAttribute(new Float32Array(T.slice(4 * k * n, 4 * (k + 1) * n)), 4)); g.setAttribute('iObrot', new THREE.InstancedBufferAttribute(obrot, 4)); g.instanceCount = n; this.skaly.add(siatka(g, mat));
    }
  }

  /** Tekstury z gry (przy starcie i przy każdym otwarciu: Wenus dostaje je później) i odcień mgławicy frakcji. */
  odswiez(mgla) {
    this.mgla.value.set(...mgla);
    for (const { c, W, u, kula, ksiezyce, reguly } of this.ciala) {
      const T = this.zrodlo(c.id), w = u.uWagi.value, b = W.chmury; u.tDzien.value = (c.pelnaPokrywa ? T?.chmury : T?.dzien) ?? null; u.tNoc.value = T?.noc ?? null; u.tWoda.value = T?.woda ?? null; u.tChmury.value = c.pelnaPokrywa ? null : T?.chmury ?? null;
      // Wenus z przerwami w chmurach (F2) pokazuje mapę gruntu, więc barwa pokrywy jej nie dotyczy
      const grunt = c.mapy === 'venusPrzerwy' || (c.mapy === 'venusReguly' && !c.pelnaPokrywa); u.uBarwa.value.set(...(grunt ? BIEL : W.barwa ?? BIEL), grunt ? 1 : W.kontrast ?? 1);
      // W pełnej pokrywie dzień jest już warstwą chmur. Ten sam odcień mapy układu bez drugiej warstwy i jej cienia.
      if (c.pelnaPokrywa) u.uBarwa.value.set(0.62, 0.51, 0.43, 1);
      const zReg = reguly ? 1 : 0; w.set(T?.noc ? 1 : zReg, T?.woda ? 1 : zReg, u.tChmury.value && b ? 1 : 0, b ? b[2] : 0); if (b) u.uChmury.value.set(...b[0], b[1]);
      if (!c.osie) { if (c.pierscienie && !c.pierscienie.zGry) kula.quaternion.setFromUnitVectors(Y, u.uPierscien.value); else if (T?.obrot) kula.quaternion.copy(T.obrot); }
      u.uOs.value.copy(Y).applyQuaternion(kula.quaternion);
      c.ksiezyce.forEach((k, i) => { const t = this.zrodlo(k.id)?.dzien ?? null, q = ksiezyce[i].material.uniforms; q.tDzien.value = t; q.uBarwa.value.w = t ? 1 : 0; });
    }
  }

  /** Otwarta mapa przejmuje wybór kafli planet z reguł (`true`), zamknięta oddaje go kamerze gry. */
  trzymajKafle(tak) { for (const { reguly } of this.ciala) if (reguly) reguly.kafle.stan.ekran = tak; }

  /** Klatka po `Rozstaw.krok`: K — `KameraMapy`, s — px na jednostkę projektu, pxH — wiersze obrazu na karcie. */
  klatka(K, s, pxH = K.H) {
    const { R, kamera } = this, okno = `${K.W}×${K.H}`;
    if (okno !== this._okno) { this._okno = okno; kamera.aspect = K.W / K.H; kamera.setViewOffset(K.W, K.H, (0.5 - SRODEK_KADRU.x) * K.W, (0.5 - SRODEK_KADRU.y) * K.H, K.W, K.H); }
    kamera.near = R.near; kamera.far = R.far; kamera.position.set(0, 0, 0); kamera.lookAt(K.v[0], K.v[1], K.v[2]); kamera.updateProjectionMatrix();
    for (const { c, reguly, grupa, kula, niebo, dysk, ring, ksiezyce } of this.ciala) {
      grupa.visible = c.widac; const k = c.k, r = c.rys * k; if (!c.widac) { for (const q of ksiezyce) q.visible = false; continue; }
      grupa.position.set(c.w[0] * k, c.w[1] * k, c.w[2] * k); grupa.scale.setScalar(r);
      if (reguly) { _obrot.copy(kula.quaternion).invert(); reguly.kafle.widok(_oko.set(-c.w[0], -c.w[1], -c.w[2]).multiplyScalar(reguly.R / c.rys).applyQuaternion(_obrot), _obrot.multiply(kamera.quaternion), kamera.projectionMatrix, pxH, true); }
      if (niebo) { niebo.visible = c.px > 3; niebo.material.uniforms.uSrodek.value.set(c.w[0] * k, c.w[1] * k, c.w[2] * k, r); }
      if (dysk) dysk.material.uniforms.uSrodek.value.set(c.w[0] * k, c.w[1] * k, c.w[2] * k, r);
      if (ring) { ring.visible = c.px > 5; this.ringSrodek.value.copy(grupa.position); }
      for (let i = 0; i < ksiezyce.length; i++) { const q = c.ksiezyce[i], m = ksiezyce[i]; m.visible = q.widac; if (!q.widac) continue; m.position.set(q.w[0] * k, q.w[1] * k, q.w[2] * k); m.scale.setScalar(q.R * k); }
    }
    const S = R.slonce, q = S.k, B = R.skaly; this.slonce.position.set(S.w[0] * q, S.w[1] * q, S.w[2] * q); this.slonce.scale.setScalar(S.rys * q);
    this.blask.position.copy(this.slonce.position); this.blask.lookAt(0, 0, 0); this.blask.scale.setScalar(S.blask * q); this.rs.value = S.rys / S.blask;
    this.pas.position.set(-K.oko[0], -K.oko[1], -K.oko[2]); this.pasPx.value = 0.8 * K.H / 1080; this.pasF.value = K.f * this.M.skala.orbity; this.pasAlfa.value = Math.min(1, 0.28 + 2.2e5 * this.M.skala.orbity / K.odl);
    this.skaly.visible = B.widac; if (B.widac) { this.skaly.position.set(B.w[0] * B.k, B.w[1] * B.k, B.w[2] * B.k); this.skaly.scale.setScalar(B.k); const r = Math.sqrt(B.p[0] ** 2 + B.p[1] ** 2 + B.p[2] ** 2) || 1; this.slonceSkal.value.set(-B.p[0] / r, -B.p[1] / r, -B.p[2] / r); }
    this.niebo.scale.setScalar(0.5 * (R.near + R.far));
  }
}
