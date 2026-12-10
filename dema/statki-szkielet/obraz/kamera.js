// Demo „okręt na szkielecie z płytami” — KAMERA ortograficzna jak w `dema/statki-3d/obraz/kamera.js`, z azymutem.
//
// Tryb GRA: pochylenie 40° (jak domyślna kamera pochylona gry), północ u góry (azymut 0), kółko — zoom do punktu pod
// kursorem, prawy przycisk — przesuw. Tryb SWOBODNA: prawy przycisk — obrót (azymut i pochylenie 0–88°, z boku widać
// przeciwną burtę), środkowy / Shift + prawy — przesuw, kółko — zoom. Świat: płaszczyzna gry XY, Z w górę.
// `cel` — punkt świata w środku kadru (strona przesuwa go za okrętem). Głębia: kula promienia R wokół celu.
import * as THREE from 'three/webgpu';

const DEG = Math.PI / 180;
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

export class KameraDema {
  constructor() {
    this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
    this.kamera.name = 'kamera dema';
    this.tryb = 'gra';
    this.kat = 40; this.katCel = 40;
    this.az = 0; this.azCel = 0;
    this.zoom = 1; this.zoomCel = 1;
    this.cel = new THREE.Vector3(); this.przes = new THREE.Vector3(); this.przesCel = new THREE.Vector3();
    this.szer = 1; this.wys = 1; this.R = 1600; this.stala = 0.09;
    this._kot = false; this._kx = 0; this._ky = 0;
  }
  ustawOkno(w, h) { this.szer = Math.max(1, w); this.wys = Math.max(1, h); }
  ustawTryb(t) {
    this.tryb = t;
    if (t === 'gra') { this.katCel = 40; this.azCel = 0; }
  }
  baza(out) {
    const k = this.kat * DEG, a = this.az * DEG, s = Math.sin(k), c = Math.cos(k), ca = Math.cos(a), sa = Math.sin(a);
    // azymut 0: prawo (1,0,0), góra (0,c,s), przód (0,s,−c); obrót wokół Z o azymut
    out.prawo = [ca, sa, 0];
    out.gora = [-sa * c, ca * c, s];
    out.przod = [-sa * s, ca * s, -c];
    return out;
  }
  obroc(dx, dy) {
    this.azCel -= dx * 0.25;
    this.katCel = Math.min(88, Math.max(0, this.katCel - dy * 0.25));
  }
  przesun(dx, dy) {
    const b = this.baza({}), k = 1 / this.zoom;
    const a = -dx * k, c = dy * k;
    this.przesCel.x += b.prawo[0] * a + b.gora[0] * c; this.przesCel.y += b.prawo[1] * a + b.gora[1] * c; this.przesCel.z += b.prawo[2] * a + b.gora[2] * c;
    this.przes.copy(this.przesCel);
  }
  zoomWPunkcie(mn, px, py) {
    this.zoomCel = Math.min(40, Math.max(0.05, this.zoomCel * mn));
    this._kot = true; this._kx = px - this.szer / 2; this._ky = this.wys / 2 - py;
  }
  /** Kadr: zoom tak, by średnica `d` zmieściła się w oknie. */
  dopasuj(d, plynnie = true) {
    this.zoomCel = Math.min(this.szer, this.wys) / Math.max(1, d);
    this.przesCel.set(0, 0, 0);
    if (!plynnie) { this.zoom = this.zoomCel; this.przes.set(0, 0, 0); this.kat = this.katCel; this.az = this.azCel; }
  }
  aktualizuj(dt) {
    const k = this.stala > 0 ? 1 - Math.exp(-Math.max(0, dt) / this.stala) : 1;
    this.kat += (this.katCel - this.kat) * k; if (Math.abs(this.katCel - this.kat) < 0.01) this.kat = this.katCel;
    this.az += (this.azCel - this.az) * k; if (Math.abs(this.azCel - this.az) < 0.01) this.az = this.azCel;
    if (this.zoom !== this.zoomCel) {
      const z0 = this.zoom;
      let z1 = z0 * Math.exp(Math.log(this.zoomCel / z0) * k);
      if (Math.abs(z1 / this.zoomCel - 1) < 5e-4) z1 = this.zoomCel;
      this.zoom = z1;
      if (this._kot) {
        const d = 1 / z0 - 1 / z1, b = this.baza({});
        const a = this._kx * d, c = this._ky * d;
        for (const v of [this.przes, this.przesCel]) { v.x += b.prawo[0] * a + b.gora[0] * c; v.y += b.prawo[1] * a + b.gora[1] * c; v.z += b.prawo[2] * a + b.gora[2] * c; }
      }
    } else this._kot = false;
    this.przes.lerp(this.przesCel, k);
    const b = this.baza({});
    const tx = this.cel.x + this.przes.x, ty = this.cel.y + this.przes.y, tz = this.cel.z + this.przes.z;
    const R = this.R, cam = this.kamera;
    cam.position.set(tx - b.przod[0] * 2 * R, ty - b.przod[1] * 2 * R, tz - b.przod[2] * 2 * R);
    _x.set(...b.prawo); _y.set(...b.gora); _z.set(-b.przod[0], -b.przod[1], -b.przod[2]);
    cam.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    const hw = this.szer / 2, hh = this.wys / 2;
    cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh;
    cam.zoom = this.zoom; cam.near = R * 0.5; cam.far = R * 3.5;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  /** Promień przez piksel (px, py w CSS): { o: [x, y, z], d: [x, y, z] } w świecie obrazu. */
  promien(px, py) {
    const b = this.baza({}), cam = this.kamera;
    const a = (px - this.szer / 2) / this.zoom, c = (this.wys / 2 - py) / this.zoom;
    const o = [cam.position.x + b.prawo[0] * a + b.gora[0] * c, cam.position.y + b.prawo[1] * a + b.gora[1] * c, cam.position.z + b.prawo[2] * a + b.gora[2] * c];
    return { o, d: b.przod.slice() };
  }
  /** Punkt świata obrazu → piksel CSS. */
  naEkran(x, y, z, out) {
    const b = this.baza({}), cam = this.kamera;
    const dx = x - cam.position.x, dy = y - cam.position.y, dz = z - cam.position.z;
    out[0] = this.szer / 2 + (dx * b.prawo[0] + dy * b.prawo[1] + dz * b.prawo[2]) * this.zoom;
    out[1] = this.wys / 2 - (dx * b.gora[0] + dy * b.gora[1] + dz * b.gora[2]) * this.zoom;
    return out;
  }
}
