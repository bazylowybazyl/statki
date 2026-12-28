// ============================================================
// NOWA GRA (krok 3, 2026-12-13) — WIEŻE OKRĘTÓW NA MOCOWANIACH (obraz, Core3D).
//
// Modele broni gry (`buildWeapon3D` — części: pierścień, obudowa, lufa, wirnik; GLB z Blendera, gdy wczytane przed
// pierwszym użyciem — `loadWeaponGlbs`) jako instancje z PEŁNĄ macierzą na instancję: mocowanie = poza obiektu płyt
// (rama M) × rama obrazu okrętu (interpolowana — ta sama co płyty) × odwrócenie wieży dolnej, potem kurs wieży (obudowa,
// lufa), pochylenie lufy wokół czopu, skala modelu. Partia gry (`turretBatch3D.js`) obraca tylko w kursie kadłuba —
// okręt na szkielecie przechyla się i kołysze, więc tu jedna siatka na część rodziny i macierze liczone na procesorze
// tylko dla widocznych wież. Oba poziomy szczegółów powstają przed rozgrzewką.
// Wieża na obiekcie W LOCIE (oderwany) leci z nim: poza z rekordu lotu (`lot` lustra, czas obrazu — jak shader płyt);
// obiekt rozbity / ukryty — bez wieży. Kurs i pochylenie z migawki walki (`ok.walka`, interpolacja między krokami).
// WIRNIK (część `spin` — blok luf obrotowych gatlinga, CIWS): obrót wokół osi lufy; ROZPĘDZANIE z ognia — strzał wieży
// (`strzal(id, wieza, n, czas)` ze zdarzeń kroku) trzyma wirnik na pełnych obrotach, bez ognia zwalnia (`WIRNIK`); kąt
// w macierzy instancji (CPU) — bez nowego materiału i pipeline'u.
// Materiał: materiał broni gry (`createShipMaterial`) + mapa otoczenia płyt; jeden układ atrybutów we wszystkich częściach —
// jedna budowa shadera i jeden pipeline na wygląd kadłuba (rozgrzewka: `zglosRozgrzewke`). Wszystko w grupie okrętów
// (układ fizyki). Bez `window`, DOM i stanu gry.
// ============================================================
import * as THREE from 'three/webgpu';
import { attribute, mat4, normalLocal, positionLocal, transformNormal, varying } from 'three/tsl';
import { widokWAtmosferze } from './atmosfera.js';
import { Core3D } from '../core3d.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { buildWeapon3D } from '../ships3d/weapons/weapons3D.js';
import { loadWeaponGlbs, weaponGlbAutoLod } from '../ships3d/weapons/weaponGlb.js';
import { MeshBuilder3D, SHIP3D_MAT, octPoly } from '../ships3d/meshBuilder3D.js';
import { KadrWiez, lodWiezy } from './lodWiez.js';
import { paletaPiracka, wiezaPiracka, dalekaPiracka, odrzutLufy } from './wiezePirackie.js';
import { createShipMaterial } from '../ships3d/shipMaterials3D.tsl.js';
import { PALETA_WIEZ_TN } from '../ships3d/weapons/wiezeTN.js';
import { PALETA_WIEZ_OLIMPA, WIEZYCZKI_W_FARBIE_KADLUBA } from '../ships3d/weapons/wiezeMarsa.js';
import { klonZHakami, zastosujSwiatloKadluba } from './swiatloKadluba.js';
import { LUF_NA_WIEZE, RODZINY_WIEZ } from '../../okrety-szkielet/walka/bronie.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { POZA_FLOAT, LOT_FLOAT, obrotZOmega } from '../../okrety-szkielet/plyty/plyty.js';
import { kwatNaMacierz } from '../../okrety-szkielet/plyty/mocowania.js';

// Pojemność na część (stała, bez przydziału bufora w biegu) — nadmiar wież się nie rysuje (`stat.pominiete`).
const POJEMNOSC = 1024;

// MACIERZ INSTANCJI W ATRYBUTACH GEOMETRII: cztery kolumny w jednym buforze z przeplotem, na zwykłej siatce.
// AGENT: nie `InstancedMesh` — three r183 kładzie jego uuid w kluczu programu, więc każda część (ponad sto) budowała własny
// shader: 7–9 s ekranu ładowania (`webgpu-tsl`, pułapka 24). Klucz zwykłej siatki to nazwy i układ atrybutów, dlatego każda część dostaje
// dokładnie ten sam zestaw. `aAO` z plików GLB tu nie wchodzi: materiał go nie czyta, a bryły z budowniczego go nie mają.
const ATRYBUTY = ['position', 'normal', 'uv', 'aMat'];
const KOLUMNY = ['iMac0', 'iMac1', 'iMac2', 'iMac3'];
const macierzInstancji = mat4(...KOLUMNY.map((n) => attribute(n, 'vec4')));
// JASNOŚĆ ŚWIECĄCYCH AKCENTÓW (paski E_*, żar w lufach Aquili) jedzie w ostatniej liczbie macierzy: 1 = okręt pracuje, 0 = bez prądu.
// Czwarty wiersz jest stały (0 0 0 1), a pozycja i normalna go nie czytają, więc każda część ma ją bez nowego atrybutu.
const jasnoscAkcentow = varying(attribute(KOLUMNY[3], 'vec4').w, 'vWiezaAkcenty').setInterpolation('flat');
// Trzecia liczba tego samego wiersza to numer palety: 0 — farby broni, 1 — farba kadłuba (`farbaWiez` w rejestrze modeli).
const nrPalety = varying(attribute(KOLUMNY[2], 'vec4').w, 'vWiezaPaleta').setInterpolation('flat');

/** Materiał wież: pozycja i normalna z macierzy instancji, tak jak robi to `InstanceNode` three. */
class MaterialWiez extends THREE.MeshStandardNodeMaterial {
  static get type() { return 'MaterialWiez'; }
  setupPosition() {
    positionLocal.assign(macierzInstancji.mul(positionLocal).xyz);
    normalLocal.assign(transformNormal(normalLocal, macierzInstancji));
    return positionLocal;
  }
}
/** Wirnik luf obrotowych: pełne obroty [rad/s], rozpędzanie / zwalnianie [rad/s²], ogień „trwa” po strzale [s]. */
export const WIRNIK = Object.freeze({ pelne: 52, rozped: 160, hamowanie: 26, trwa: 0.12 });
const _m = new THREE.Matrix4(), _P = new Float64Array(3), _M = new Float64Array(9), _q = new Float64Array(4), _Rw = new Float64Array(9);

// CIWS, Helios i Cruise nie mają plików LOD. Sylwetka z obrysu oryginalnych części,
// ten sam czop, rozstaw i zasięg luf. Podstawa razem z obudową, wirnik w bryle lufy.
function uproszczonaWieza(R) {
  const H = new MeshBuilder3D(), L = new MeshBuilder3D();
  const obudowa = new THREE.Box3(), lufa = new THREE.Box3();
  for (const c of R.czesci) {
    const b = c.geo.boundingBox;
    if (c.nazwa === 'ring') {
      H.cylinder([0, 0, b.min.z], [0, 0, b.max.z], b.max.x, b.max.x, { seg: 10, mat: SHIP3D_MAT.DARK });
    } else if (c.nazwa === 'housing') obudowa.copy(b);
    else lufa.union(b);
  }
  const a = obudowa.min, b = obudowa.max, u = lufa.min, v = lufa.max;
  H.prism(octPoly(a.x, a.y, b.x, b.y, 2), a.z, b.z, { mat: SHIP3D_MAT.STEEL, bottom: true, bevel: 0.8 });
  if (R.model.spin) {
    L.cylinder([u.x, 0, 0], [v.x, 0, 0], v.y, v.y * 0.8, { seg: 8, mat: SHIP3D_MAT.METAL, capMat: SHIP3D_MAT.DARK });
  } else {
    L.box((u.x + v.x) / 2, (u.y + v.y) / 2, (u.z + v.z) / 2, v.x - u.x, v.y - u.y, v.z - u.z,
      { mat: SHIP3D_MAT.PANEL, bevel: 0.4 });
  }
  return { ...R.model, lod: 1, parts: { housing: H, barrel: L } };
}

/** Części jednej rodziny jako instancje (pierścień i obudowa — jedna na wieżę, lufa i wirnik — na lufę). */
class RodzinaWiez {
  constructor(m, material, rodzic) {
    this.rodzina = m.family;
    // Odrzut w jednostkach lufy. Oba poziomy szczegółów korzystają z tego samego zegara strzału.
    this.model = m.family === 'yamato' ? { ...m, odrzut: 8, powrot: 0.62 } : m;
    this.lufy = m.barrels.length;
    this.czesci = [];
    this.promien = 0;
    let tyl = 0, przod = 0;
    // Ograniczenie dla każdego kursu, pochylenia i kąta wirnika, liczone raz w układzie wieży.
    const czop = new THREE.Vector2(...m.trunnion).length();
    let przes = 0;
    for (let i = 0; i < this.lufy; i++) przes = Math.max(przes, new THREE.Vector3(m.barrelShift?.[i] || 0, ...m.barrels[i]).length());
    const obudowy = m.parts.obudowy || [m.parts.housing];
    for (const [nazwa, part, wariant] of [['ring', m.parts.ring], ...obudowy.map((g, i) => ['housing', g, i]), ['barrel', m.parts.barrel], ['spin', m.parts.spin]]) {
      if (!part || (part.vcount && part.vcount() === 0)) continue;
      const geo = part.toGeometry(THREE, 1);
      geo.computeBoundingBox();
      const { min, max } = geo.boundingBox, lufa = nazwa === 'barrel' || nazwa === 'spin';
      const x = lufa ? m.trunnion[0] : 0;
      tyl = Math.min(tyl, x + min.x);
      przod = Math.max(przod, x + max.x);
      const r = Math.sqrt(Math.max(min.x ** 2, max.x ** 2) + Math.max(min.y ** 2, max.y ** 2) + Math.max(min.z ** 2, max.z ** 2));
      this.promien = Math.max(this.promien, r + (lufa ? czop + przes : 0));
      const na = lufa ? this.lufy : 1;
      this.czesci.push({ nazwa, geo, na, wariant, mesh: null, n: 0 });
    }
    this.dlugosc = przod - tyl;
    this.material = material; this.rodzic = rodzic;
    for (const c of this.czesci) this._alokuj(c, POJEMNOSC * c.na);
    this.n = 0;
  }
  _alokuj(c, cap) {
    const g = new THREE.InstancedBufferGeometry();
    for (const n of ATRYBUTY) g.setAttribute(n, c.geo.attributes[n]);
    c.macierze = new THREE.InstancedInterleavedBuffer(new Float32Array(16 * cap), 16);
    for (let k = 0; k < 4; k++) g.setAttribute(KOLUMNY[k], new THREE.InterleavedBufferAttribute(c.macierze, 4, 4 * k));
    g.setIndex(c.geo.index);
    g.boundingSphere = c.geo.boundingSphere;     // kolejność rysowania; odsiew kadrem robi `KadrWiez`
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, this.material);
    mesh.name = `wieże okrętów: ${this.rodzina}/${c.nazwa}/LOD${this.model.lod}`;
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
    this.rodzic.add(mesh);
    c.mesh = mesh;
  }
  poczatek() { for (const c of this.czesci) c.n = 0; this.n = 0; }
  dodaj(c, mat) {
    mat.toArray(c.macierze.array, c.n * 16);
    c.n++;
  }
  koniec() {
    for (const c of this.czesci) {
      c.mesh.geometry.instanceCount = c.n;
      c.mesh.visible = c.n > 0;
      zbierzZakres(c.macierze, 0, c.n * 16);
    }
  }
}

export class WiezeObraz {
  /**
   * rodzic — grupa okrętów (układ fizyki); envMap — mapa otoczenia płyt (metal bez niej wychodzi czarny); obrotOtoczenia — jej
   * obrót za Słońcem, wspólny z płytami (`SwiatOkretow3D.obrotOtoczenia`, ten sam obiekt zmieniany co klatkę).
   */
  constructor(rodzic, envMap = null, envMapIntensity = 1, envMapNowy = null, pirat = null, obrotOtoczenia = null) {
    this.pirat = pirat;
    this.grupa = new THREE.Group();
    this._pocz = [0, 0, 0];            // początek macierzy instancji (układ fizyki) — przy graczu
    this.grupa.name = 'wieże okrętów';
    rodzic.add(this.grupa);
    // hak światła kadłuba (cień ciał 3D, nowy / dawny wygląd — `swiatloKadluba.js`); dwa materiały na jednym grafie:
    // dawny z mapą otoczenia dema, nowy z mapą „kosmos” (przełącznik „Kadłub” podmienia materiał części — `ustawWyglad`)
    const mat = zastosujSwiatloKadluba(createShipMaterial({ panelW: 7, panelH: 3.5, name: 'wieże okrętów (gra)', materialClass: MaterialWiez,
      emissiveScaleNode: jasnoscAkcentow, palettes: [null, WIEZYCZKI_W_FARBIE_KADLUBA], paletteIndex: nrPalety, extraPalette: [...PALETA_WIEZ_TN, ...PALETA_WIEZ_OLIMPA, ...(paletaPiracka(pirat) || [])] }), { tag: 'wieze', osobneMapy: true });
    if (envMap) { mat.envMap = envMap; mat.envMapIntensity = envMapIntensity; }
    this.materialDawny = widokWAtmosferze(mat);
    const matN = klonZHakami(mat);
    matN.name = 'wieże okrętów (gra, nowy)';
    if (envMapNowy) { matN.envMap = envMapNowy; matN.envMapIntensity = envMapIntensity; }
    this.materialNowy = matN;
    if (obrotOtoczenia) mat.envMapRotation = matN.envMapRotation = obrotOtoczenia;
    this.nowy = true;
    this.material = matN;
    this.rodziny = new Map();
    this.partie = [];
    this.kadr = new KadrWiez();
    this.gotowe = false;
    this.wolne = null;                 // wieże poza gniazdami: [{ rodzina, skala, o, P, M, yaw, pitch }]
    this.stat = { wieze: 0, wLocie: 0, maxWsp: 0, wirniki: 0, lod0: 0, lod1: 0, male: 0, pozaKadrem: 0, pominiete: 0 };
    this.wirniki = new Map();          // id okrętu → { kat, w, ost } (Float32Array na wieżę) — rozpędzanie luf obrotowych
    this._tObrazu = NaN;
    this._maxWsp = 0; this._liczWsp = true;
    this._akcenty = 1;                 // jasność akcentów bieżącej wieży (`klatka` → `_baza`)
    this._paleta = 0;                  // i numer jej palety
  }

  /** Modele GLB broni (przed pierwszym `buildWeapon3D`), potem partie wszystkich rodzin z `RODZINY_WIEZ`. */
  async przygotuj() {
    try { await loadWeaponGlbs(); } catch { /* budowniczy */ }
    for (const r of Object.keys(RODZINY_WIEZ)) {
      const model = buildWeapon3D(r), piracka = wiezaPiracka(this.pirat, model);
      const R = new RodzinaWiez(piracka || model, this.material, this.grupa);
      const maLod = model.wlasnyLod || weaponGlbAutoLod(r);
      const daleka = piracka ? dalekaPiracka(this.pirat, model, piracka) : maLod ? buildWeapon3D(r, { lod: 1 }) : uproszczonaWieza(R);
      R.daleka = new RodzinaWiez(daleka, this.material, this.grupa);
      R.prog = piracka || maLod ? 40 : 18;
      R.promien = Math.max(R.promien, R.daleka.promien);
      this.rodziny.set(r, R);
      this.partie.push(R, R.daleka);
    }
    this.gotowe = true;
  }

  /**
   * Klatka: wieże wszystkich okrętów (obrazy z ramą obrazu tej klatki — po `SwiatOkretow3D.klatka`). czasObrazu — chwila
   * obrazu (lot obiektów), alpha — interpolacja kursu i pochylenia między krokami.
   */
  /** Strzał wieży (zdarzenie kroku): wirnik okrętu `id`, wieży `i` (z `n` wież) na pełnych obrotach od chwili `czas`. */
  strzal(id, i, n, czas) {
    let s = this.wirniki.get(id);
    if (!s || s.ost.length !== n) { s = { kat: new Float32Array(n), w: new Float32Array(n), ost: new Float32Array(n).fill(-1e9) }; this.wirniki.set(id, s); }
    if (i >= 0 && i < n) s.ost[i] = czas;
  }
  /** Wirniki okrętów, których nie ma w świecie (usunięte, reset) — precz (przy zmianie listy okrętów). */
  wyczyscWirniki(fiz) {
    for (const id of this.wirniki.keys()) if (!fiz.okrety.some((o) => o.id === id)) this.wirniki.delete(id);
    if (!fiz.okrety.length) this.wirniki.clear();
  }
  // kąty wirników na chwilę obrazu (dt obrazu; pauza — stoi)
  _wirnikiKrok(czas) {
    const dt = Number.isFinite(this._tObrazu) ? Math.max(0, Math.min(0.1, czas - this._tObrazu)) : 0;
    this._tObrazu = czas;
    let n = 0;
    for (const s of this.wirniki.values()) {
      const K = s.kat, W = s.w, O = s.ost;
      for (let i = 0; i < K.length; i++) {
        const cel = czas - O[i] < WIRNIK.trwa ? WIRNIK.pelne : 0, w = W[i];
        W[i] = cel > w ? Math.min(cel, w + WIRNIK.rozped * dt) : Math.max(cel, w - WIRNIK.hamowanie * dt);
        if (W[i] > 0) { K[i] = (K[i] + W[i] * dt) % (Math.PI * 2); n++; }
      }
    }
    this.stat.wirniki = n;
  }

  klatka(fiz, obrazOkretu, czasObrazu, alpha, cam = null) {
    if (!this.gotowe) return;
    this._wirnikiKrok(czasObrazu);
    for (const R of this.partie) R.poczatek();
    if (cam) this.kadr.ustaw(cam, this.grupa.parent.position);
    this._maxWsp = 0;
    // DUŻE LICZBY (wzór dysz kroku 2, reguła `naped-gry`): macierze instancji we float32 względem początku przy graczu
    // (rama obrazu gracza tej klatki), początek w `position` grupy (double) — po locie do Jowisza wieże nie drgają
    const og = fiz.gracz ? obrazOkretu(fiz.gracz) : null, pc = this._pocz;
    if (og && og.rama) { pc[0] = og.rama.pos[0]; pc[1] = og.rama.pos[1]; pc[2] = og.rama.pos[2]; }
    if (this.grupa.position.x !== pc[0] || this.grupa.position.y !== pc[1] || this.grupa.position.z !== pc[2]) this.grupa.position.set(pc[0], pc[1], pc[2]);
    let nW = 0, nL = 0, male = 0, poza = 0, lod0 = 0, lod1 = 0, pominiete = 0;
    for (const ok of fiz.okrety) {
      const W = ok.walka, ob = obrazOkretu(ok);
      if (!ob || !ob.okret || !ob.partie.grupa.visible) continue;
      // Przywołanie w pauzie. Do pierwszej migawki walki gniazda mają kąty spoczynkowe z modelu.
      const def = W?.def || wiezeModelu(ok.d);
      // miara precyzji: tylko okręty blisko gracza (daleki okręt ma duże współrzędne, ale na ekranie jest mały)
      { const rp = ob.rama.pos, dx = rp[0] - pc[0], dy = rp[1] - pc[1], dz = rp[2] - pc[2]; this._liczWsp = dx * dx + dy * dy + dz * dz < 2e4 * 2e4; }
      const st = ok.stan.stan, wir = this.wirniki.get(ok.id) || null;
      // Akcenty wież wiszą na obwodach lamp okrętu (`ZasilanieObrazu`): gasną i wracają falą od reaktora, w rozruchu migoczą.
      // W pracy (czoło fali 2) i bez prądu (−1, także wrak) cały okręt ma jedną wartość, bez liczenia na wieżę.
      const Z = ob.partie.zasilanie, czolo = Z ? Z.faza.x : 2;
      this._paleta = MODELE_SZKIELETU[ok.d?.klucz]?.farbaWiez === 'kadlub' ? 1 : 0;
      for (let i = 0; i < def.length; i++) {
        const w = def[i];
        if (!w.rodzinaObrazu) continue;
        let R = this.rodziny.get(w.rodzinaObrazu);
        if (!R) continue;
        const s = st[w.o];
        if (s === 0) this._mocowanie(ob, ok, w);
        else if (s === 1) { this._wLocie(ok, w, czasObrazu); nL++; }
        else continue;
        nW++;
        // Kula całego okrętu obejmuje też odległe odłamki. Sprawdzamy bieżące mocowanie
        // niezależnie od niej, przed interpolacją kursu i budową macierzy części.
        if (cam) {
          const px = this.kadr.piksele(_P, R.promien * w.skala, R.dlugosc * w.skala);
          if (px < 0) { poza++; continue; }
          const lod = ob.lodWiez[i] = lodWiezy(px, ob.lodWiez[i], R.prog);
          if (lod === 2) { male++; continue; }
          if (lod === 1) R = R.daleka;
        }
        if (R.n >= POJEMNOSC) { pominiete++; continue; }
        R.n++;
        if (R.model.lod === 1) lod1++; else lod0++;
        let yaw = W ? W.yaw[i] : w.yaw0, pitch = W ? W.pitch[i] : 0;
        if (W?.yawPoprz) {
          let dy = yaw - W.yawPoprz[i];
          if (dy > Math.PI) dy -= 2 * Math.PI; else if (dy < -Math.PI) dy += 2 * Math.PI;
          yaw = W.yawPoprz[i] + dy * alpha; pitch = W.pitchPoprz[i] + (pitch - W.pitchPoprz[i]) * alpha;
        }
        _P[0] -= pc[0]; _P[1] -= pc[1]; _P[2] -= pc[2];
        // wieża oderwana od kadłuba nie ma prądu, tak jak lampy na oderwanych płytach
        this._akcenty = s === 1 || czolo === -1 ? 0 : czolo === 2 ? 1 : Z.mocObwodu(w.p[0], w.o);
        this._instancje(R, w, yaw, pitch, wir && i < wir.kat.length ? wir.kat[i] : 0, ob.ostatniStrzal, i, czasObrazu);
      }
    }
    // wieże poza gniazdami: broń na suwnicy, na dronach i na barce doku okrętu (`src/gra/dok/modul.js` podaje je w układzie fizyki)
    if (this.wolne) for (const w of this.wolne) {
      let R = this.rodziny.get(w.rodzina);
      if (!R) continue;
      _P.set(w.P); _M.set(w.M);
      if (cam) { const px = this.kadr.piksele(_P, R.promien * w.skala, R.dlugosc * w.skala); if (px < 0) continue; const lod = lodWiezy(px, 0, R.prog); if (lod === 2) continue; if (lod === 1) R = R.daleka; }
      if (R.n >= POJEMNOSC) continue;
      R.n++; _P[0] -= pc[0]; _P[1] -= pc[1]; _P[2] -= pc[2];
      this._liczWsp = true; this._paleta = this._akcenty = 0;      // bez prądu: lampki i paski zapala dopiero gniazdo
      this._instancje(R, w, w.yaw, w.pitch, 0, null, 0, czasObrazu);
    }
    for (const R of this.partie) R.koniec();
    this.stat.maxWsp = this._maxWsp;      // największa współrzędna przesunięcia w macierzach instancji (float32)
    this.stat.wieze = nW; this.stat.wLocie = nL;
    this.stat.lod0 = lod0; this.stat.lod1 = lod1;
    this.stat.pozaKadrem = poza; this.stat.male = male; this.stat.pominiete = pominiete;
  }

  // mocowanie przypiętego obiektu: rama obrazu okrętu × poza obiektu (lustro) × B → _P, _M
  _mocowanie(ob, ok, w) {
    const rama = ob.rama, Rm = rama.R, A = ok.stan.poza, b = w.o * POZA_FLOAT, p = w.p, sh = rama.sh;
    const qx = A[b] * p[0] + A[b + 1] * p[1] + A[b + 2] * p[2] + A[b + 3] + sh[0];
    const qy = A[b + 4] * p[0] + A[b + 5] * p[1] + A[b + 6] * p[2] + A[b + 7] + sh[1];
    const qz = A[b + 8] * p[0] + A[b + 9] * p[1] + A[b + 10] * p[2] + A[b + 11] + sh[2];
    _P[0] = rama.pos[0] + Rm[0] * qx + Rm[1] * qy + Rm[2] * qz;
    _P[1] = rama.pos[1] + Rm[3] * qx + Rm[4] * qy + Rm[5] * qz;
    _P[2] = rama.pos[2] + Rm[6] * qx + Rm[7] * qy + Rm[8] * qz;
    const O = w.osie, g = O ? 1 : w.gora;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const v = Rm[r * 3] * A[b + c] + Rm[r * 3 + 1] * A[b + 4 + c] + Rm[r * 3 + 2] * A[b + 8 + c];
      _M[r * 3 + c] = c === 0 ? v : v * g;
    }
    if (O) osieMocowania(O);
  }

  // obiekt w locie: poza z rekordu lotu (świat = kotwica + rekord) w chwili obrazu
  _wLocie(ok, w, czasObrazu) {
    const st = ok.stan, L = st.lot, b = w.o * LOT_FLOAT, K = st.kotwica;
    const dt = czasObrazu - st.tBazy - L[b + 3];
    const px = L[b] + K[0] + L[b + 4] * dt, py = L[b + 1] + K[1] + L[b + 5] * dt, pz = L[b + 2] + K[2] + L[b + 6] * dt;
    _q[0] = L[b + 8]; _q[1] = L[b + 9]; _q[2] = L[b + 10]; _q[3] = L[b + 11];
    obrotZOmega(_q, 0, L[b + 12], L[b + 13], L[b + 14], dt, _q, 0);
    kwatNaMacierz(_q, 0, _Rw);
    const cx = w.p[0] - L[b + 16], cy = w.p[1] - L[b + 17], cz = w.p[2] - L[b + 18];
    _P[0] = px + _Rw[0] * cx + _Rw[1] * cy + _Rw[2] * cz;
    _P[1] = py + _Rw[3] * cx + _Rw[4] * cy + _Rw[5] * cz;
    _P[2] = pz + _Rw[6] * cx + _Rw[7] * cy + _Rw[8] * cz;
    const O = w.osie, g = O ? 1 : w.gora;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) _M[r * 3 + c] = c === 0 ? _Rw[r * 3 + c] : _Rw[r * 3 + c] * g;
    if (O) osieMocowania(O);
  }

  // macierz części: [M · a · s | P + M · t · s] (a — osie części w układzie wieży, t — przesunięcie w układzie wieży)
  _baza(s, a00, a01, a02, a10, a11, a12, a20, a21, a22, tx, ty, tz) {
    const M = _M, P = _P;
    _m.set(
      (M[0] * a00 + M[1] * a10 + M[2] * a20) * s, (M[0] * a01 + M[1] * a11 + M[2] * a21) * s, (M[0] * a02 + M[1] * a12 + M[2] * a22) * s, P[0] + (M[0] * tx + M[1] * ty + M[2] * tz) * s,
      (M[3] * a00 + M[4] * a10 + M[5] * a20) * s, (M[3] * a01 + M[4] * a11 + M[5] * a21) * s, (M[3] * a02 + M[4] * a12 + M[5] * a22) * s, P[1] + (M[3] * tx + M[4] * ty + M[5] * tz) * s,
      (M[6] * a00 + M[7] * a10 + M[8] * a20) * s, (M[6] * a01 + M[7] * a11 + M[8] * a21) * s, (M[6] * a02 + M[7] * a12 + M[8] * a22) * s, P[2] + (M[6] * tx + M[7] * ty + M[8] * tz) * s,
      0, 0, this._paleta, this._akcenty);
    const e = _m.elements, a = Math.max(Math.abs(e[12]), Math.abs(e[13]), Math.abs(e[14]));
    if (this._liczWsp && a > this._maxWsp) this._maxWsp = a;
    return _m;
  }

  // instancje części: pierścień (mocowanie), obudowa (kurs), lufy (kurs + pochylenie wokół czopu, przesunięcie lufy)
  _instancje(R, w, yaw, pitch, kat, ostatniStrzal, i, czas) {
    const s = w.skala, m = R.model;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(kat), sr = Math.sin(kat);
    const C = R.czesci;
    for (let ci = 0; ci < C.length; ci++) {
      const c = C[ci];
      if (c.nazwa === 'ring') { R.dodaj(c, this._baza(s, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0)); continue; }
      if (c.nazwa === 'housing') {
        if (!m.wariant || m.wariant[w.o] === c.wariant) R.dodaj(c, this._baza(s, cy, -sy, 0, sy, cy, 0, 0, 0, 1, 0, 0, 0));
        continue;
      }
      // lufa / wirnik: Rz(yaw) · (czop + Ry(pitch) · (v + przesunięcie)); Ry podnosi +X ku +Z: [cp 0 −sp; 0 1 0; sp 0 cp]
      const tx = m.trunnion[0], tz = m.trunnion[1];
      for (let k = 0; k < c.na; k++) {
        const L = m.barrels[k], oy = L[0], oz = L[1];
        let ox = m.barrelShift ? m.barrelShift[k] : 0;
        if (ostatniStrzal && m.odrzut) ox -= odrzutLufy(m, czas - ostatniStrzal[LUF_NA_WIEZE * i + k]);
        const rx = cp * ox - sp * oz + tx, ry = oy, rz = sp * ox + cp * oz + tz;
        const tx2 = cy * rx - sy * ry, ty2 = sy * rx + cy * ry;
        if (c.nazwa === 'spin' && kat !== 0) {
          // wirnik: osie lufy × Rx(kąt) — kolumny 1 i 2 obrócone wokół osi lufy (kolumna 0)
          const a01 = -sy, a11 = cy, a21 = 0, a02 = -cy * sp, a12 = -sy * sp, a22 = cp;
          R.dodaj(c, this._baza(s, cy * cp, a01 * cr + a02 * sr, -a01 * sr + a02 * cr, sy * cp, a11 * cr + a12 * sr, -a11 * sr + a12 * cr,
            sp, a21 * cr + a22 * sr, -a21 * sr + a22 * cr, tx2, ty2, rz));
        } else R.dodaj(c, this._baza(s, cy * cp, -sy, -cy * sp, sy * cp, cy, -sy * sp, sp, 0, cp, tx2, ty2, rz));
      }
    }
  }

  /**
   * Siatki do rozgrzewki: każda część obu poziomów. Shader i pipeline mają wspólne, ale bufory i wiązania własne —
   * rodzina, która pierwszy raz wchodzi w kadr w trakcie gry, nie zakłada ich w klatce.
   */
  siatkiRozgrzewki() { return this.partie.flatMap((R) => R.czesci.map((c) => c.mesh)); }
  /** Wygląd kadłuba (przełącznik „Kadłub”): materiał wszystkich części — nowy albo dawny (oba rozgrzane). */
  ustawWyglad(nowy) {
    this.nowy = !!nowy;
    this.material = this.nowy ? this.materialNowy : this.materialDawny;
    for (const R of this.partie) { R.material = this.material; for (const c of R.czesci) if (c.mesh && c.mesh.material !== this.material) c.mesh.material = this.material; }
  }
  zglosRozgrzewke() {
    // gra ma jedną kamerę — perspektywę (`ortho: false`)
    Core3D.warmup.add({ name: 'wieże okrętów (gra)', objects: () => this.siatkiRozgrzewki(), phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
    // drugi wygląd kadłuba: te same części z drugim materiałem (instancje ≥ 2 jak WARIANT_INSTANCJI)
    const drugi = { apply: (s) => {
      const przywrocI = WARIANT_INSTANCJI.apply(s);
      const m0 = s.material;
      s.material = m0 === this.materialNowy ? this.materialDawny : this.materialNowy;
      return () => { s.material = m0; if (typeof przywrocI === 'function') przywrocI(); };
    } };
    Core3D.warmup.add({ name: 'wieże okrętów (gra, drugi wygląd kadłuba)', objects: () => this.siatkiRozgrzewki(), phase: 'loading', variant: drugi, ortho: false });
  }
}

// Mocowanie pochylone (`w.osie`, gniazda.js): _M = S · O, gdzie S = _M liczone bez znaku dolnej wieży (g = 1 przy `osie`).
// Ta sama orientacja co `ramaWiezy` rdzenia.
const _S = new Float64Array(9);
function osieMocowania(O) {
  _S.set(_M);
  for (let r = 0; r < 3; r++) {
    const s0 = _S[r * 3], s1 = _S[r * 3 + 1], s2 = _S[r * 3 + 2];
    _M[r * 3] = s0 * O[0] + s1 * O[3] + s2 * O[6];
    _M[r * 3 + 1] = s0 * O[1] + s1 * O[4] + s2 * O[7];
    _M[r * 3 + 2] = s0 * O[2] + s1 * O[5] + s2 * O[8];
  }
}
