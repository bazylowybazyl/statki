// STOCZNIA WOJSKOWA W OBRAZIE: dziewięć stref po trzy poziomy, jeden materiał. Strefa 0 to gniazdo gracza z bliska, reszta to cztery pasy wzdłuż ringu, każdy z grzbietem od kanału i basenem od kosmosu.
// Widać najwyżej dziewięć rysunków; strefa zmienia poziom z odległością od swojego pudła. Bryły są nieruchome, ruch (uchwyty, ramiona, przewód) należy do doku (`src/3d/dok/`).
import * as THREE from 'three/webgpu';
import { STOCZNIA_W } from '../../../game/ringSzeroki/stocznia.js';
import { materialStoczni, teksturaCienia, uniformyStoczni } from './material.js';
import { LUZ_CIENIA, PROGI, poziomStrefy } from './plik.js';

const KULA = new THREE.Sphere(new THREE.Vector3(), 1e7), { max, sqrt } = Math;
/** Wypieczony cień obowiązuje, dopóki Słońce gry stoi tam, gdzie w wypieku: do tylu radianów. Wypiek jest dla skali orbit ×600; w skali ×60 Słońce stoi dziesięć razy bliżej i świeci pod kątem o 4,2° innym. */
const ZGODNE = .08;
/** Punkt zapisywany co klatkę. Własna klasa, bo import three zmienia kształt zwykłych obiektów { x, y, z } i każdy zapis ułamka zostawiałby liczbę na stercie (pułapka 58). */
class Punkt { constructor() { this.x = .5; this.y = .5; this.z = .5; } }

/** `D` — `czytajStocznie(bajty)`, `orbita` — ring, `srodek` — oś obręczy w scenie { x, y }. */
export function utworzStocznie(D, { orbita: o, srodek }) {
  const U = uniformyStoczni(D.slonce), mapa = teksturaCienia(D.cien), mapaG = teksturaCienia(D.cienG), material = materialStoczni({ paleta: D.paleta, cien: D.cien, mapa, cienG: D.cienG, mapaG, U }), kat = o.kat - STOCZNIA_W.s / o.r, c = Math.cos(kat), s = Math.sin(kat), siatki = [], strefy = [];
  // osie stoczni w scenie: x wzdłuż obwodu, czyli (sin, −cos), b od osi obręczy, czyli (cos, sin)
  const X0 = srodek.x + o.r * c, Y0 = srodek.y + o.r * s; U.baza.value.set(s, -c); const stan = { rysunki: 0, trojkaty: 0, bajty: D.cien.dane.byteLength + D.cienG.dane.byteLength, poziomy: new Int8Array(9).fill(-1), cien: true }; let pokaz = true;
  for (const [k, L] of D.poziomy.entries()) for (const q of L) {
    const g = new THREE.BufferGeometry(); g.setAttribute('w', new THREE.BufferAttribute(q.V, 4)); g.setIndex(new THREE.BufferAttribute(q.I, 1)); g.boundingSphere = KULA; stan.bajty += q.V.byteLength + q.I.byteLength;
    const m = new THREE.Mesh(g, material); m.name = `Stocznia wojskowa: strefa ${q.nr}, poziom ${k}`; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 1; m.userData.od = new THREE.Vector3(...q.od); m.userData.krok = new THREE.Vector3(...q.krok); m.userData.luz = LUZ_CIENIA[k]; m.position.set(X0, Y0, 0); m.rotation.z = kat - Math.PI / 2; m.updateMatrix(); m.updateMatrixWorld(true);
    let S = strefy.find((w) => w.nr === q.nr); if (!S) strefy.push(S = { nr: q.nr, m: [null, null, null], p: q.pudlo.slice(), tr: [0, 0, 0] }); for (let i = 0; i < 3; i++) { S.p[i] = Math.min(S.p[i], q.pudlo[i]); S.p[i + 3] = Math.max(S.p[i + 3], q.pudlo[i + 3]); } S.m[k] = m; S.tr[k] = q.trojkaty; siatki.push(m);
  }
  const oko = new Punkt(), przod = new Punkt();
  return {
    siatki, material, U, stan, strefy, mapa,
    /** Oko w osiach stoczni [m]. */
    oko,
    /** Punkt stoczni (x, b, z) → scena; bez krzywizny, więc tylko blisko początku osi. */
    wScenie(x, b, z, wy) { const k = x / o.r, R = o.r + b, X = R * Math.sin(k), Y = R * Math.cos(k) - o.r; wy.x = X0 + X * s + Y * c; wy.y = Y0 - X * c + Y * s; wy.z = z; return wy; },
    /** Raz na klatkę przed rysowaniem: `cam` — kamera gry { position, przod: [x, y, z] ku scenie, fov, aspect } (nie kamera three: nie ma `matrixWorld`), `slonce` — kierunek ku Słońcu w scenie, `wys` — wiersze obrazu. */
    ustaw(cam, slonce, wys = 1080) {
      const e = cam.position, f = cam.przod, dx = e.x - X0, dy = e.y - Y0; oko.x = dx * s - dy * c; oko.y = dx * c + dy * s; oko.z = e.z; stan.rysunki = stan.trojkaty = 0;
      const daleko = !pokaz || oko.x * oko.x + oko.y * oko.y + oko.z * oko.z > (PROGI.kres + 30000) ** 2; if (daleko) { if (stan.widac !== false) for (const m of siatki) m.visible = false; stan.widac = false; return; } stan.widac = true;
      const tg = Math.tan((cam.fov || 50) * Math.PI / 360), pol = Math.atan(tg * sqrt(1 + (cam.aspect || 1.78) ** 2)) + .02, si = Math.sin(pol), co = Math.cos(pol), q = Math.min(2, Math.max(.6, wys / 1080 * .4663 / tg)); U.piksel.value = 2 * tg / wys; const fx = f[0], fy = f[1]; przod.x = fx * s - fy * c; przod.y = fx * c + fy * s; przod.z = f[2];
      if (slonce) { const lx = slonce.x * s - slonce.y * c, ly = slonce.x * c + slonce.y * s, l = sqrt(lx * lx + ly * ly + slonce.z * slonce.z) || 1; stan.cien = (lx * D.slonce[0] + ly * D.slonce[1]) / l > Math.cos(ZGODNE); U.cien.value = stan.cien ? 1 : 0; }
      for (const S of strefy) {
        const p = S.p, ax = max(p[0] - oko.x, 0, oko.x - p[3]), ay = max(p[1] - oko.y, 0, oko.y - p[4]), az = max(p[2] - oko.z, 0, oko.z - p[5]), odl = sqrt(ax * ax + ay * ay + az * az); let k = poziomStrefy(odl, stan.poziomy[S.nr], q); while (k > 0 && !S.m[k]) k--;
        // kula strefy przed stożkiem obrazu
        const cx = (p[0] + p[3]) / 2 - oko.x, cy = (p[1] + p[4]) / 2 - oko.y, cz = (p[2] + p[5]) / 2 - oko.z, R = sqrt((p[3] - p[0]) ** 2 + (p[4] - p[1]) ** 2 + (p[5] - p[2]) ** 2) / 2, wz = cx * przod.x + cy * przod.y + cz * przod.z, d2 = cx * cx + cy * cy + cz * cz, widac = d2 < R * R || sqrt(max(0, d2 - wz * wz)) * co - wz * si <= R;
        for (let i = 0; i < 3; i++) if (S.m[i]) S.m[i].visible = widac && i === k; stan.poziomy[S.nr] = k; if (widac && k >= 0) { stan.rysunki++; stan.trojkaty += S.tr[k]; }
      }
    },
    pokaz(wl) { pokaz = !!wl; },
    dispose() { for (const m of siatki) m.geometry.dispose(); material.dispose(); mapa.dispose(); mapaG.dispose(); }
  };
}
