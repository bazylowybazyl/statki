// Budowa miasta — FALA UDERZENIOWA PRZYZIEMIENIA CYTADELI (post strony budowy, start z orbity): pierścień refrakcji
// rozchodzący się po gruncie od cytadeli — drzewa i grunt w pasie frontu wyginają się i wracają. Charakter jak fala
// bomby w demie miasta złożonego (`dema/miasto-lot/bombyObraz.js`, `uvPostu`): SAMA refrakcja (bez świecącego okręgu),
// profil nieparzysty (przed frontem obraz ściągany na zewnątrz, za nim do środka), pierścień na gruncie jako elipsa
// rzutu kamery. Tu jedno źródło i kamera perspektywiczna (elipsa z rzutu dwóch punktów na gruncie).
// Post strony: scena i bloom próbkowane z `uvPostu` (bloom liczony z obrazu bez przesunięcia); bez fali przesunięcie 0.
import * as THREE from 'three/webgpu';
import { Fn, clamp, exp, float, length, max, screenUV, uniform, vec2 } from 'three/tsl';

/** Fala: A = (cx, cy, rx, szerokość) [px bufora], B = (siła [px], ry / rx, 0, 0). */
export function utworzFale() {
  const uA = uniform(new THREE.Vector4(-1e5, -1e5, 0, 1)), uB = uniform(new THREE.Vector4(0, 1, 0, 0)), uRes = uniform(new THREE.Vector2(1, 1));
  const uvPostu = Fn(() => {
    const px = vec2(screenUV.mul(uRes)).toVar('ffPx');
    const d = vec2(px.sub(uA.xy)).toVar('ffD');
    const dp = vec2(d.x, d.y.div(max(uB.y, 0.05))).toVar('ffDp');          // w płaszczyźnie gruntu (pion ÷ skala elipsy)
    const dl = float(max(length(dp), 1e-3)).toVar('ffDl');
    const kier = vec2(dp.div(dl)).toVar('ffK');
    const x = float(dl.sub(uA.z).div(max(uA.w, 1))).toVar('ffX');
    const prof = float(x.mul(exp(x.mul(x).negate())).mul(2.33)).toVar('ffP');
    const off = vec2(kier.x, kier.y.mul(uB.y)).mul(prof.mul(uB.x));
    return clamp(screenUV.sub(off.div(uRes)), vec2(0.0005), vec2(0.9995));
  })();
  const _c = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector2();
  const rzut = (v, kam, W, H, out) => { _p.copy(v).project(kam); out.set((_p.x * 0.5 + 0.5) * W, (0.5 - _p.y * 0.5) * H); return _p.z < 1; };
  const a = new THREE.Vector2(), b = new THREE.Vector2(), e = new THREE.Vector2();
  return {
    uvPostu, uA, uB, uRes,
    /**
     * Fala w świecie: środek (cx, cy) na gruncie, promień R [m], szerokość frontu [m], siła [px przy szerokości 2560];
     * `kam` — kamera kadru, `renderer` — rozmiar bufora. Bez fali (siła 0) — `wylacz()`.
     */
    ustaw(renderer, kam, cx, cy, R, szer, sila, cz = 0) {
      renderer.getDrawingBufferSize(_s);
      const W = _s.x, H = _s.y;
      uRes.value.set(W, H);
      if (!(sila > 0) || !(R > 1)) { this.wylacz(); return; }
      kam.updateMatrixWorld();
      _c.set(cx, cy, cz);
      if (!rzut(_c, kam, W, H, a)) { this.wylacz(); return; }
      // osie elipsy: prawo kamery i jej kierunek patrzenia rzutowane na grunt
      _d.setFromMatrixColumn(kam.matrixWorld, 0).setZ(0).normalize();
      rzut(_p.copy(_c).addScaledVector(_d, R), kam, W, H, b);
      kam.getWorldDirection(_d); _d.setZ(0);
      if (_d.lengthSq() < 1e-6) _d.set(0, 1, 0); else _d.normalize();
      rzut(_p.copy(_c).addScaledVector(_d, R), kam, W, H, e);
      const rx = Math.max(1, a.distanceTo(b)), ry = Math.max(1, a.distanceTo(e));
      uA.value.set(a.x, a.y, rx, Math.max(2, szer * rx / R));
      uB.value.set(sila * (W / 2560), Math.min(1, ry / rx), 0, 0);
    },
    wylacz() { uA.value.set(-1e5, -1e5, 0, 1); uB.value.set(0, 1, 0, 0); }
  };
}
