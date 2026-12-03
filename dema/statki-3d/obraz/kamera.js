// Generator statków 3D — kamera ortograficzna pochylona (BRIEF § 4).
//
// ŚWIAT: płaszczyzna gry XY, Z w górę. Kamera „północ u góry”:
//   prawo    = (1, 0, 0)
//   w przód  = (0, sin kat, −cos kat)      kat = pochylenie od pionu w stopniach (0 = prosto z góry)
//   góra     = (0, cos kat, sin kat)
// `zoom` = piksele CSS na 1 j. `cel` = punkt w UKŁADZIE OKRĘTU, który stoi w środku kadru — przeliczany na świat
// przez kurs, więc przy obrocie okrętu oglądane miejsce zostaje w kadrze.
//
// Głębia: kamera stoi 2R od środka kuli okrętu (R — promień kuli na osi obrotu), near / far = R ∓ zapas …
// 3R — bryła głębi to dokładnie kula okrętu, niezależnie od przesuwu i zoomu (głębia ortho jest liniowa).
// Kąt, zoom i cel dochodzą płynnie do wartości zadanych (stała czasowa `stala`); `ustaw(…, false)` — od razu.
// Bez alokacji w `aktualizuj`.
import * as THREE from 'three/webgpu';

const DEG = Math.PI / 180;
const ZOOM_MIN = 0.02;
const ZOOM_MAX = 60;
const KAT_MAX = 85;

const _m = new THREE.Matrix4();
const _prawo = new THREE.Vector3();
const _gora = new THREE.Vector3();
const _tyl = new THREE.Vector3();

export class KameraOkretu {
  constructor() {
    this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
    this.kamera.name = 'kamera okrętu';
    // stan bieżący → zadany
    this.kat = 40; this.katCel = 40;
    this.zoom = 1; this.zoomCel = 1;
    this.cel = new THREE.Vector3(); this.celCel = new THREE.Vector3();
    /** Okno w pikselach CSS. */
    this.szer = 1; this.wys = 1;
    /** Kula okrętu: środek (0, 0, kulaZ), promień kulaR. */
    this.kulaZ = 0; this.kulaR = 500;
    /** Stała czasowa dojścia [s]. */
    this.stala = 0.09;
    // zoom do punktu: przesunięcie kursora od środka okna [px] (x w prawo, y w górę)
    this._kotwica = false; this._kx = 0; this._ky = 0;
    this._obrot = 0;
    this._proj = [NaN, NaN, NaN, NaN, NaN];
  }

  ustawOkno(szer, wys) {
    this.szer = Math.max(1, szer);
    this.wys = Math.max(1, wys);
  }

  ustawKule(z, r) {
    this.kulaZ = z;
    this.kulaR = Math.max(1, r);
  }

  /**
   * Zadaje kąt, zoom albo cel (pola opcjonalne). `plynnie` = false: wartości bieżące skaczą od razu.
   * @param {{ kat?: number, zoom?: number, cel?: ArrayLike<number> }} v
   */
  ustaw(v, plynnie = true) {
    if (Number.isFinite(v.kat)) this.katCel = Math.min(KAT_MAX, Math.max(0, v.kat));
    if (Number.isFinite(v.zoom) && v.zoom > 0) { this.zoomCel = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom)); this._kotwica = false; }
    if (v.cel && Number.isFinite(v.cel[0]) && Number.isFinite(v.cel[1])) {
      this.celCel.set(v.cel[0], v.cel[1], Number.isFinite(v.cel[2]) ? v.cel[2] : 0);
      this._kotwica = false;
    }
    if (!plynnie) this.dojdz();
  }

  /** Wartości bieżące = zadane (bez animacji). */
  dojdz() {
    this.kat = this.katCel;
    this.zoom = this.zoomCel;
    this.cel.copy(this.celCel);
    this._kotwica = false;
  }

  /**
   * Cały okręt w kadrze: zoom i cel z rzutu 8 rogów obrysu (układ okrętu) przy kursie `obrotRad` i ZADANYM kącie.
   * @param {{ min: number[], max: number[] }} obrys
   * @param {number} obrotRad
   * @param {{ gora?: number, dol?: number, lewo?: number, prawo?: number, margines?: number }} [o]  wstawki okna w px CSS
   */
  dopasuj(obrys, obrotRad, o = {}, plynnie = false) {
    const kat = this.katCel * DEG;
    const s = Math.sin(kat), c = Math.cos(kat);
    const co = Math.cos(obrotRad), so = Math.sin(obrotRad);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? obrys.max[0] : obrys.min[0];
      const y = i & 2 ? obrys.max[1] : obrys.min[1];
      const z = i & 4 ? obrys.max[2] : obrys.min[2];
      const wx = x * co - y * so, wy = x * so + y * co;
      const a = wx;                 // · prawo
      const b = wy * c + z * s;     // · góra
      if (a < a0) a0 = a; if (a > a1) a1 = a;
      if (b < b0) b0 = b; if (b > b1) b1 = b;
    }
    const lewo = o.lewo || 0, prawo = o.prawo || 0, gora = o.gora || 0, dol = o.dol || 0;
    const margines = o.margines ?? 0.06;
    const dw = Math.max(16, this.szer - lewo - prawo), dh = Math.max(16, this.wys - gora - dol);
    const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.min(dw / Math.max(1e-3, a1 - a0), dh / Math.max(1e-3, b1 - b0)) * (1 - margines)));
    // środek rzutu ma stanąć w środku wolnej części okna
    const aT = (a0 + a1) / 2 - ((lewo - prawo) / 2) / zoom;
    const bT = (b0 + b1) / 2 - ((dol - gora) / 2) / zoom;
    // na prostej patrzenia wybierz punkt najbliższy środkowi obrysu (kadr nie odjeżdża przy zmianie kąta)
    const cx = (obrys.min[0] + obrys.max[0]) / 2, cy = (obrys.min[1] + obrys.max[1]) / 2, cz = (obrys.min[2] + obrys.max[2]) / 2;
    const wyC = cx * so + cy * co;
    const lam = wyC * s - cz * c;                     // środek obrysu · w przód
    const tx = aT, ty = bT * c + lam * s, tz = bT * s - lam * c;
    this.zoomCel = zoom;
    this.celCel.set(tx * co + ty * so, -tx * so + ty * co, tz);   // świat → układ okrętu
    this._kotwica = false;
    if (!plynnie) { this.zoom = this.zoomCel; this.cel.copy(this.celCel); }
    return zoom;
  }

  /**
   * Zoom do miejsca pod kursorem: `mnoznik` > 1 przybliża; (px, py) — pozycja kursora w oknie [px CSS].
   * Punkt pod kursorem zostaje pod kursorem przez całe płynne dojście.
   */
  zoomWPunkcie(mnoznik, px, py) {
    this.zoomCel = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, this.zoomCel * mnoznik));
    this._kotwica = true;
    this._kx = px - this.szer / 2;
    this._ky = this.wys / 2 - py;
  }

  /** Przesuw o (dx, dy) pikseli CSS ruchu myszy: treść idzie za kursorem. Od razu, bez dojścia. */
  przesun(dx, dy) {
    const k = 1 / this.zoom;
    this._przesunCel(-dx * k, dy * k);
    this._kotwica = false;
  }

  // przesunięcie celu o (a, b) j. wzdłuż prawo / góra ekranu, w płaszczyźnie poziomej (z celu bez zmian)
  _przesunCel(a, b) {
    const c = Math.max(0.05, Math.cos(this.kat * DEG));
    const wx = a, wy = b / c;
    const co = Math.cos(this._obrot), so = Math.sin(this._obrot);
    const sx = wx * co + wy * so, sy = -wx * so + wy * co;
    this.cel.x += sx; this.cel.y += sy;
    this.celCel.x += sx; this.celCel.y += sy;
  }

  /** Czy kamera jeszcze dochodzi do wartości zadanych. */
  wRuchu() {
    return this.kat !== this.katCel || this.zoom !== this.zoomCel || !this.cel.equals(this.celCel);
  }

  /**
   * Krok dojścia i macierze kamery. `obrotRad` — bieżący kurs okrętu.
   * @returns {boolean} true, gdy kamera się zmieniła
   */
  aktualizuj(dt, obrotRad) {
    this._obrot = obrotRad;
    const k = this.stala > 0 ? 1 - Math.exp(-Math.max(0, dt) / this.stala) : 1;
    if (this.kat !== this.katCel) {
      this.kat += (this.katCel - this.kat) * k;
      if (Math.abs(this.katCel - this.kat) < 0.01) this.kat = this.katCel;
    }
    if (this.zoom !== this.zoomCel) {
      const z0 = this.zoom;
      let z1 = z0 * Math.exp(Math.log(this.zoomCel / z0) * k);     // w skali logarytmicznej — równe tempo na każdym zoomie
      if (Math.abs(z1 / this.zoomCel - 1) < 5e-4) z1 = this.zoomCel;
      this.zoom = z1;
      if (this._kotwica) {
        const d = 1 / z0 - 1 / z1;
        this._przesunCel(this._kx * d, this._ky * d);
      }
    } else {
      this._kotwica = false;
    }
    if (!this.cel.equals(this.celCel)) {
      this.cel.lerp(this.celCel, k);
      if (this.cel.distanceToSquared(this.celCel) < 1e-6) this.cel.copy(this.celCel);
    }

    const kat = this.kat * DEG;
    const s = Math.sin(kat), c = Math.cos(kat);
    const co = Math.cos(obrotRad), so = Math.sin(obrotRad);
    // cel w świecie
    const tx = this.cel.x * co - this.cel.y * so, ty = this.cel.x * so + this.cel.y * co, tz = this.cel.z;
    // w przód f = (0, s, −c); środek kuli (0, 0, kulaZ) ma leżeć 2R przed kamerą
    const R = this.kulaR;
    const odl = 2 * R - ((0 - ty) * s + (this.kulaZ - tz) * -c);
    const cam = this.kamera;
    const px = tx, py = ty - s * odl, pz = tz + c * odl;
    let zmiana = cam.position.x !== px || cam.position.y !== py || cam.position.z !== pz;
    cam.position.set(px, py, pz);
    _prawo.set(1, 0, 0); _gora.set(0, c, s); _tyl.set(0, -s, c);
    cam.quaternion.setFromRotationMatrix(_m.makeBasis(_prawo, _gora, _tyl));
    const hw = this.szer / 2, hh = this.wys / 2;
    const near = R * 0.97, far = R * 3.03;
    const P = this._proj;
    if (P[0] !== hw || P[1] !== hh || P[2] !== this.zoom || P[3] !== near || P[4] !== far) {
      P[0] = hw; P[1] = hh; P[2] = this.zoom; P[3] = near; P[4] = far;
      cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh;
      cam.zoom = this.zoom; cam.near = near; cam.far = far;
      cam.updateProjectionMatrix();
      zmiana = true;
    }
    cam.updateMatrixWorld();
    return zmiana || this.wRuchu();
  }

  /**
   * Punkt układu okrętu → piksel okna CSS (x w prawo, y w dół) przy bieżącej kamerze. Dla testów i narzędzi.
   * @param {number[]} out  [px, py]
   */
  naEkran(x, y, z, obrotRad, out) {
    const kat = this.kat * DEG;
    const s = Math.sin(kat), c = Math.cos(kat);
    const co = Math.cos(obrotRad), so = Math.sin(obrotRad);
    const wx = x * co - y * so, wy = x * so + y * co;
    const tx = this.cel.x * co - this.cel.y * so, ty = this.cel.x * so + this.cel.y * co, tz = this.cel.z;
    out[0] = this.szer / 2 + (wx - tx) * this.zoom;
    out[1] = this.wys / 2 - ((wy - ty) * c + (z - tz) * s) * this.zoom;
    return out;
  }
}
