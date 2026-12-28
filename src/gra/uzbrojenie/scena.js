// ============================================================
// NOWA GRA — OKRĘT 3D W ZBROJOWNI: własna scena (światła, tło, kamera), którą pętla rysuje przez `Core3D.renderZone` zamiast świata.
//
// GEOMETRIE SĄ Z GRY: kadłub z puli płyt (`zasoby.geometrie`), wieże z partii wież (`WiezeObraz.rodziny`). Własne są macierze i trzy
// lekkie materiały, więc ekran nie kosztuje drugiego kompletu pamięci. Kadłub czyta pozy płyt tego okrętu: wyrwana płyta zostawia
// dziurę, a płyta z naprawy wraca na miejsce. Światło kadłuba gry (cień planet) tu nie działa, ekran świeci swoim.
// GNIAZDO stoi tam, gdzie w walce (`ramaWiezy`), a wygląd i skalę broni daje dok (`wygladBroni`): tak samo stanie na okręcie.
// UKŁAD: rama okrętu, x — dziób, y — lewa burta, z — w górę, środek masy w zerze.
// Zestaw świateł jest stały, cieni nie ma, każda część wież ma te same atrybuty (jedna budowa shadera). Pipeline'y: `rozgrzewka()`.
// ============================================================
import * as THREE from 'three/webgpu';
import { attribute, clamp, float, int, length, mat4, max, min, mix, normalLocal, positionGeometry, positionLocal, screenUV, smoothstep, transformNormal, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { renderCzyszczac } from '../../3d/czyszczenieWPassie.js';
import { OBJ_MAT, WEKTORY_NA_MATERIAL } from '../../3d/okretySzkielet/partia.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { zbierzZakres } from '../../3d/zakresyWysylki.js';
import { createShipMaterial } from '../../3d/ships3d/shipMaterials3D.tsl.js';
import { WEAPON3D_FAMILY, buildWeapon3D } from '../../3d/ships3d/weapons/weapons3D.js';
import { PALETA_WIEZ_TN } from '../../3d/ships3d/weapons/wiezeTN.js';
import { PALETA_WIEZ_OLIMPA } from '../../3d/ships3d/weapons/wiezeMarsa.js';
import { MAGAZYN, wygladBroni } from '../../okrety-szkielet/dok/uzbrojenie.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { ramaWiezy } from '../../okrety-szkielet/walka/walka.js';

const RAD = Math.PI / 180, OBROT = 2 * Math.PI, IKONA = Object.freeze({ w: 256, h: 144 });     // 256 px: wiersze odczytu z karty nie mają dopełnienia
/**
 * Najmniejszy promień obręczy [px przy 1080 wysokości]: działka jachtu mają 1,7 m i bez niego nie widać, gdzie stoją. Obręcz większa od podstawy
 * podchodzi ku kamerze o `OBRECZ_WYSUW` nadwyżki: na ekranie zostaje w swoim miejscu, a nie tonie w poszyciu wokół gniazda.
 */
const OBRECZ_PX = 8, OBRECZ_WYSUW = 3;
const gladko = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** Kąt `a` przesunięty o pełne obroty najbliżej `od`: kamera nie okrąża okrętu. */
const najblizej = (a, od) => a + Math.round((od - a) / OBROT) * OBROT;

// ---- instancje: pełna macierz w czterech kolumnach jednego bufora, na zwykłej siatce (`InstancedMesh` to budowa shadera na siatkę)
const ATRYBUTY = ['position', 'normal', 'uv', 'aMat'], KOLUMNY = ['iMac0', 'iMac1', 'iMac2', 'iMac3'];
const macierz = mat4(...KOLUMNY.map((n) => attribute(n, 'vec4')));
const zMacierza = (Baza, typ) => class extends Baza {
  static get type() { return typ; }
  setupPosition() { positionLocal.assign(macierz.mul(positionLocal).xyz); normalLocal.assign(transformNormal(normalLocal, macierz)); return positionLocal; }
};
const MaterialWiez = zMacierza(THREE.MeshStandardNodeMaterial, 'WiezeZbrojowni'), MaterialObreczy = zMacierza(THREE.MeshBasicNodeMaterial, 'ObreczeZbrojowni');

/** Siatka z `ile` miejscami na macierze; `dodatki` — [nazwa, tablica, rozmiar] na instancję. */
function instancje(geo, atrybuty, material, nazwa, ile, dodatki = []) {
  const g = new THREE.InstancedBufferGeometry(), M = new THREE.InstancedInterleavedBuffer(new Float32Array(16 * ile), 16);
  for (const n of atrybuty) g.setAttribute(n, geo.attributes[n]);
  KOLUMNY.forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(M, 4, 4 * k)));
  for (const [n, T, r] of dodatki) g.setAttribute(n, new THREE.InstancedBufferAttribute(T, r));
  g.setIndex(geo.index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.instanceCount = 0;
  const m = new THREE.Mesh(g, material); m.name = `zbrojownia: ${nazwa}`; m.frustumCulled = m.castShadow = m.receiveShadow = false; m.visible = false; m.userData.macierze = M; m.userData.n = 0;
  return m;
}
const dodaj = (s, mac) => { mac.toArray(s.userData.macierze.array, 16 * s.userData.n++); };
const koniec = (s) => { const n = s.userData.n; s.geometry.instanceCount = n; s.visible = n > 0; if (n) zbierzZakres(s.userData.macierze, 0, 16 * n); };

const _g = new THREE.Matrix4(), _k = new THREE.Matrix4(), _l = new THREE.Matrix4(), _t = new THREE.Matrix4(), _v = new THREE.Vector3(), _P = new Float64Array(3), _M = new Float64Array(9);

/** Wieże jednej rodziny: `R` — jej części w grze ({ model, czesci: [{ nazwa, geo, na }] }). */
class Rodzina {
  constructor(R, material, grupa, ile) {
    this.model = R.model; this.czesci = R.czesci;
    this.siatki = R.czesci.map((c) => { const s = instancje(c.geo, ATRYBUTY, material, `${R.model.family}/${c.nazwa}`, ile * c.na); grupa.add(s); return s; });
    // promień obręczy: pierścień wieży, a przy niskich obudowach (Terra Nova) także ich szerokość, żeby obręcz wystawała spod wieży
    this.promien = 0; for (const c of R.czesci) { const b = c.geo.boundingBox, k = c.nazwa === 'ring' ? 1 : c.nazwa === 'housing' ? 0.92 : 0; this.promien = Math.max(this.promien, k * Math.max(b.max.y, -b.min.y)); }
  }
  poczatek() { for (const s of this.siatki) s.userData.n = 0; }
  koniec() { for (const s of this.siatki) koniec(s); }
  /** Wieża na mocowaniu `baza` (macierz), `h` metrów nad nim w osi gniazda; lufy podniesione o `kat`. */
  dodaj(baza, skala, yaw, kat, h = 0) {
    const m = this.model, C = this.czesci;
    _g.copy(baza).multiply(_t.makeTranslation(0, 0, h)).multiply(_t.makeScale(skala, skala, skala)); _k.copy(_g).multiply(_t.makeRotationZ(yaw));
    _l.copy(_k).multiply(_t.makeTranslation(m.trunnion[0], 0, m.trunnion[1])).multiply(_t.makeRotationY(-kat));
    for (let i = 0; i < C.length; i++) {
      if (C[i].nazwa === 'ring') dodaj(this.siatki[i], _g); else if (C[i].nazwa === 'housing') dodaj(this.siatki[i], _k);
      else for (let q = 0; q < C[i].na; q++) dodaj(this.siatki[i], _g.copy(_l).multiply(_t.makeTranslation(m.barrelShift?.[q] || 0, m.barrels[q][0], m.barrels[q][1])));
    }
  }
}
/** Rodzina, której gra nie rysuje na okrętach (wyrzutnie bez wieży mają model tylko do ikony). */
function rodzinaZBudowniczego(nazwa) {
  const model = buildWeapon3D(nazwa), czesci = [];
  for (const [n, p] of [['ring', model.parts.ring], ['housing', model.parts.housing], ['barrel', model.parts.barrel], ['spin', model.parts.spin]]) if (p?.vcount?.() > 0) { const geo = p.toGeometry(THREE, 1); geo.computeBoundingBox(); czesci.push({ nazwa: n, geo, na: n === 'barrel' || n === 'spin' ? model.barrels.length : 1 }); }
  return { model, czesci };
}

/** Kadłub: farba i świecenie z puli materiałów gry, pozycja z póz płyt (`ZasobyPlyt._pozycja`), światła tej sceny. */
function materialKadluba(zasoby, envMap) {
  const m = new THREE.MeshStandardNodeMaterial(); m.name = 'zbrojownia: kadłub'; m.side = THREE.DoubleSide; m.map = m.alphaMap = null;
  const kolor = varying(attribute('color', 'vec4'), 'vZbKolor').setInterpolation('perspective', 'centroid').rgb, nr = int(attribute('obj', 'float')).div(OBJ_MAT).mul(WEKTORY_NA_MATERIAL).add(int(zasoby.u.bazaMat));
  const a = varying(zasoby.wezelPbr.element(nr), 'vZbFarba').setInterpolation('flat'), b = varying(zasoby.wezelPbr.element(nr.add(1)), 'vZbSwiatlo').setInterpolation('flat');
  m.colorNode = vec4(a.xyz.mul(kolor), 1); m.metalnessNode = a.w; m.roughnessNode = clamp(b.w.mul(0.92), 0.06, 1);
  // lampy i okna świecą spokojniej niż w kosmosie, najmocniejsze mają wspólny sufit
  const s = b.xyz.mul(0.5); m.emissiveNode = s.mul(min(float(1), float(3.4).div(max(max(s.x, max(s.y, s.z)), 1e-3)))).mul(kolor);
  m.positionNode = zasoby._pozycja(false); m.envMap = envMap; m.envMapIntensity = 0.5; m.uniforms = {};
  return m;
}

export class ScenaZbrojowni {
  /** core — `Core3D`, okr3d — obraz okrętów, wieze — partie wież gry (`WiezeObraz`), barwaKlasy(grupa) → kolor obręczy. */
  constructor({ core, okr3d, wieze, barwaKlasy }) {
    this.core = core; this.okr3d = okr3d; this.wiezeGry = wieze; this.barwaKlasy = barwaKlasy; this.gotowa = false; this.brudna = true; this.t = 0; this.okoUlozone = new THREE.Vector3();
    const S = this.scena = new THREE.Scene(), envMap = okr3d.envMap; S.name = 'zbrojownia';
    // kamera: kąt wokół okrętu, wysokość nad pokładem, odległość i punkt, na który patrzy; `_x` — dokąd dąży
    this.kam = new THREE.PerspectiveCamera(26, 1.6, 20, 24000); this.kam.up.set(0, 0, 1); this.cel = new THREE.Vector3(); this._cel = new THREE.Vector3(); this.srodek = new THREE.Vector3(); this._PV = new THREE.Matrix4();
    this.az = this._az = -2.12; this.el = this._el = 0.86; this.R = this._R = 3700; this.odlCalosci = 0; this.W = 1; this.H = 1;
    // tło: dwa odcienie frakcji od środka wolnego miejsca ku brzegom
    this.uTlo = [uniform(new THREE.Vector3()), uniform(new THREE.Vector3())]; this.uSrodek = uniform(new THREE.Vector2(0.5, 0.5)); this.uAspekt = uniform(1.78);
    const tlo = new THREE.MeshBasicNodeMaterial(); tlo.name = 'zbrojownia: tło'; tlo.depthTest = tlo.depthWrite = false; tlo.vertexNode = vec4(positionGeometry.xy, 1, 1);
    tlo.colorNode = vec4(mix(this.uTlo[0], this.uTlo[1], smoothstep(0.05, 0.95, length(screenUV.sub(this.uSrodek).mul(vec2(this.uAspekt, 1.25))))), 1);
    this.tlo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tlo); this.tlo.name = 'zbrojownia: tło'; this.tlo.renderOrder = -1000; this.tlo.frustumCulled = false;
    // światła (zawsze te same cztery): słońce, boczne w barwie frakcji, od spodu, otoczenie
    this.slonce = new THREE.DirectionalLight(0xfff0dc, 3.1); this.bok = new THREE.DirectionalLight(0xffffff, 1); this.spod = new THREE.DirectionalLight(0xffffff, 1); this.niebo = new THREE.HemisphereLight(0xb8c4d6, 0x1a0c10, 0.42);
    this.matKadluba = materialKadluba(okr3d.zasoby, envMap);
    this.kadlub = new THREE.Mesh(new THREE.BufferGeometry(), this.matKadluba); this.kadlub.name = 'zbrojownia: kadłub'; this.kadlub.userData.bezOdlamkow = true; this.kadlub.frustumCulled = this.kadlub.castShadow = this.kadlub.receiveShadow = false;
    this.matWiez = createShipMaterial({ panelW: 7, panelH: 3.5, name: 'zbrojownia: wieże', materialClass: MaterialWiez, extraPalette: [...PALETA_WIEZ_TN, ...PALETA_WIEZ_OLIMPA] }); this.matWiez.envMap = envMap; this.matWiez.envMapIntensity = 0.7;
    this.grupa = new THREE.Group(); this.rodziny = new Map();
    S.add(this.tlo, this.kadlub, this.grupa, this.slonce, this.slonce.target, this.bok, this.bok.target, this.spod, this.spod.target, this.niebo);
  }

  /** Okręt gracza `ok` (lustro) i jego obraz `ob`; `bronie` — wszystkie bronie, które mogą na nim stanąć. */
  ustawOkret(ok, ob, bronie) {
    this.ok = ok; this.matKadluba.uniforms = ob.partie.u; this.przelicz(); if (this.szyby) this.szyby.material = ob.partie.szyby.material;
    if (this.F === wiezeModelu(ok.d)) return;
    const o = ok.d.obrys, F = this.F = wiezeModelu(ok.d), n = F.length;
    this.dl = o.x1 - o.x0; this.szer = o.y1 - o.y0; this.srodek.set((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2); this.cel.copy(this.srodek); this._cel.copy(this.srodek);
    this.bron = F.map((f) => f.bron); this.wyglad = F.map((f) => wygladBroni(f, f.bron)); this.kasety = F.map((f, i) => this._kaseta(i)); this.spada = new Float32Array(n).fill(1); this.stany = new Array(n).fill('spokoj'); this.podstawy = new Float32Array(n); this.bazy = F.map(() => new THREE.Matrix4()); this.rzuty = { x: new Float32Array(n), y: new Float32Array(n), r: new Float32Array(n), przod: new Float32Array(n) };
    this.pod = { i: -1, id: null, w: null, t: 0 }; this.punkty = new Float32Array(80); this.zywe = 0;
    for (const f of F) for (const id of bronie) { const r = wygladBroni(f, id).rodzina; if (r) this._rodzina(r); }
    this._obrecze(n); this._szyby(ob);
  }
  _rodzina(nazwa) {
    let R = this.rodziny.get(nazwa); if (R) return R;
    R = new Rodzina(this.wiezeGry.rodziny.get(nazwa) ?? rodzinaZBudowniczego(nazwa), this.matWiez, this.grupa, this.F.length + 1); this.rodziny.set(nazwa, R); return R;
  }
  /** Obręcze klas na kadłubie wokół podstaw wież: leżą na poszyciu, więc wieża i lufy je zasłaniają. */
  _obrecze(n) {
    const m = new MaterialObreczy({ side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true }), r = length(positionGeometry.xy), b = attribute('iBarwa', 'vec4'); m.name = 'zbrojownia: obręcze'; this.uPuls = uniform(1);
    m.colorNode = mix(vec3(0.006, 0.003, 0.004), b.rgb, smoothstep(1.15, 1.175, r).mul(smoothstep(1.265, 1.29, r).oneMinus())); m.opacityNode = mix(float(0.95), this.uPuls, b.a);
    this.barwyObreczy = new Float32Array(4 * n); const s = this.obrecze = instancje(new THREE.RingGeometry(1.11, 1.33, 72), ['position', 'normal', 'uv'], m, 'obręcze', n, [['iBarwa', this.barwyObreczy, 4]]); s.renderOrder = 2; this.scena.add(s);
  }
  /** Szkło okrętu (jacht): ten sam rysunek co w grze, bez niego w dachach byłyby dziury. */
  _szyby(ob) { const z = ob.partie.szyby; if (!z) return; const s = this.szyby = new THREE.Mesh(z.S.geo, z.material); s.name = 'zbrojownia: szyby'; s.userData.bezOdlamkow = true; s.frustumCulled = s.castShadow = s.receiveShadow = false; s.renderOrder = 3; this.scena.add(s); }

  /**
   * Pipeline'y tej sceny w tle (rejestr Core3D) → Promise. Części wież mają jeden shader i jeden pipeline, więc wystarczy jedna z nich: krótka
   * kolejka kończy się, zanim gracz otworzy ekran, a bufory reszty powstają przy pierwszym rysunku.
   */
  rozgrzewka() {
    const w = this.core.warmup, o = { camera: this.kam, scene: this.scena };
    const L = [w.add({ ...o, name: 'zbrojownia: okręt', objects: () => { this._geometriaKadluba(); return [this.tlo, this.kadlub, ...(this.szyby ? [this.szyby] : [])]; } }),
      w.add({ ...o, name: 'zbrojownia: wieże i obręcze', objects: () => [this.rodziny.values().next().value.siatki[0], this.obrecze], variant: WARIANT_INSTANCJI })];
    return Promise.all(L.map((q) => q.promise)).then((ok) => { if (!ok.every(Boolean)) throw new Error('pipeline sceny nie powstał'); this.gotowa = true; });
  }
  /** Worker fazy podmienia geometrię modelu i zwalnia starą, więc kadłub trzyma zawsze bieżącą. */
  _geometriaKadluba() { const g = this.okr3d.zasoby.geometrie.get(this.ok.d.klucz).geo; if (this.kadlub.geometry !== g) this.kadlub.geometry = g; }

  /** Barwy frakcji (`scena3d()`): tło, światła boczne, kolor wybranego gniazda. */
  ustawNastroj(N) { this.N = N; N.tlo.forEach((k, i) => this.uTlo[i].value.set(...k)); this._swiatlaOkretu(); this.brudna = true; }
  _swiatlo(l, x, y, z, barwa, moc) { l.position.set(x, y, z); l.color.setHex(barwa); l.intensity = moc; }
  _swiatlaOkretu() { const N = this.N; this._swiatlo(this.slonce, -0.35, 0.55, 0.9, 0xfff0dc, 3.1); this._swiatlo(this.bok, 0.7, -0.9, 0.12, ...N.bok); this._swiatlo(this.spod, -0.5, -0.2, -1, ...N.spod); this._swiatlo(this.niebo, 0, 1, 0, 0xb8c4d6, 0.42); this.niebo.groundColor.setHex(0x1a0c10); }

  // ------------------------------------------------------------------------------------------- broń na gniazdach
  zywa(i) { return this.ok.stan.stan[this.F[i].o] === 0; }
  /** Broń na gnieździe; `ruch` — nowa opada na miejsce. */
  ustaw(i, id, ruch = true) { if (this.bron[i] === id) return; this.bron[i] = id; this.wyglad[i] = wygladBroni(this.F[i], id); this.spada[i] = ruch ? 0 : 1; this.brudna = true; }
  /** Niesiona broń `id` wisi nad gniazdem `i` zamiast tamtejszej (−1 — nigdzie). */
  podglad(i, id = null) { const P = this.pod; if (P.i === i && P.id === id) return; P.i = i; P.id = id; P.w = i < 0 ? null : wygladBroni(this.F[i], id); P.t = 0; this.brudna = true; }
  /** 'spokoj' — obręcz w barwie klasy, 'wybrane' — większa i pulsuje, 'ukryta'. */
  stanObreczy(i, stan) { if (this.stany[i] !== stan) { this.stany[i] = stan; this.brudna = true; } }
  /** Mocowania mogły się ruszyć (inny okręt, naprawa prostuje szkielet, gniazdo padło albo wróciło). */
  przelicz() { this.brudna = this.ruszone = true; }
  /** Mocowanie gniazda w ramie okrętu; gniazdo bez płyty stoi tam, gdzie w modelu. */
  _baza(i) {
    const w = this.F[i], B = this.bazy[i]; let p = w.p, R = w.osie ?? [1, 0, 0, 0, w.gora, 0, 0, 0, w.gora];
    if (this.zywa(i)) {
      ramaWiezy(this.ok, w, _P, _M); const r = this.ok.model.ramaM, Q = r.R, d = [_P[0] - r.o[0], _P[1] - r.o[1], _P[2] - r.o[2]], q = [0, 1, 2];
      p = q.map((c) => Q[c] * d[0] + Q[3 + c] * d[1] + Q[6 + c] * d[2]); R = q.flatMap((a) => q.map((b) => Q[a] * _M[b] + Q[3 + a] * _M[3 + b] + Q[6 + a] * _M[6 + b]));
    }
    return B.set(R[0], R[1], R[2], p[0], R[3], R[4], R[5], p[1], R[6], R[7], R[8], p[2], 0, 0, 0, 1);
  }
  /** Promień znaku wyrzutni bez wieży: mieści się między sąsiednimi klapami. */
  _kaseta(i) { const f = this.F[i]; let d = 80; this.F.forEach((q, j) => { if (j !== i && q.grupa === f.grupa) d = Math.min(d, Math.sqrt((q.p[0] - f.p[0]) ** 2 + (q.p[1] - f.p[1]) ** 2 + (q.p[2] - f.p[2]) ** 2)); }); return Math.min(24 * f.skala, d * 0.32); }
  _uloz() {
    const F = this.F, O = this.obrecze, P = this.pod, barwa = this._barwa ??= new THREE.Color(); this.brudna = false; this.okoUlozone.copy(this.kam.position); for (const R of this.rodziny.values()) R.poczatek(); O.userData.n = 0;
    if (this.ruszone) { this.ruszone = false; for (let i = 0; i < F.length; i++) this._baza(i); }
    for (let i = 0; i < F.length; i++) {
      const w = P.i === i ? P.w : this.wyglad[i], R = w.rodzina ? this._rodzina(w.rodzina) : null, B = this.bazy[i], st = this.stany[i], r0 = R ? R.promien * w.skala : this.kasety[i], rp = this.podstawy[i] = Math.max(r0, OBRECZ_PX * this.H / 1080 / this._pxNaMetr(B));
      if (this.spada[i] < 1 && P.i !== i) this.brudna = true;
      if (R && this.zywa(i)) R.dodaj(B, w.skala, F[i].yaw0, (R.model.launcher ? 12 : 3) * RAD, this.miara * (P.i === i ? 14 + 5 * Math.sin(P.t * 5) : (90 + 40 * w.skala) * (1 - gladko(this.spada[i]))));
      if (P.i === i) this.brudna = true;      // wisi i kołysze się, dopóki gracz jej nie upuści
      if (st === 'ukryta' || !this.zywa(i)) continue;
      const wyb = st === 'wybrane', r = rp * (wyb ? 1.14 : 1), n = O.userData.n * 4; barwa.set(wyb ? this.N.wybrana : this.barwaKlasy(F[i].grupa)).multiplyScalar(wyb ? 1.7 : 1.5);
      this.barwyObreczy[n] = barwa.r; this.barwyObreczy[n + 1] = barwa.g; this.barwyObreczy[n + 2] = barwa.b; this.barwyObreczy[n + 3] = wyb ? 1 : 0;
      _g.copy(B).multiply(_t.makeTranslation(0, 0, this.miara + r * 0.11)).multiply(_t.makeScale(r, r, 1));
      if (rp > r0) { _v.setFromMatrixPosition(_g).sub(this.kam.position); _v.setLength(-OBRECZ_WYSUW * (rp - r0)); for (let k = 0; k < 3; k++) _g.elements[12 + k] += _v.getComponent(k); }
      dodaj(O, _g);
    }
    for (const R of this.rodziny.values()) R.koniec(); koniec(O); if (O.userData.n) zbierzZakres(O.geometry.attributes.iBarwa, 0, 4 * O.userData.n);
  }

  // ------------------------------------------------------------------------------------------- kamera
  /** Ile pikseli ma metr w miejscu macierzy `B`. */
  _pxNaMetr(B) { const o = this.kam.position, e = B.elements; return this.H / (2 * Math.tan(this.kam.fov * RAD / 2) * Math.max(1, Math.sqrt((o.x - e[12]) ** 2 + (o.y - e[13]) ** 2 + (o.z - e[14]) ** 2))); }
  /** 1 dla superkapitałów; mniejszy okręt ogląda się z bliższa, a jego wieże opadają z mniejszej wysokości. */
  get miara() { return Math.min(1, this.dl / 1500); }
  obroc(dx, dy) { this._az -= dx * 0.0055; this._el = Math.max(-1.35, Math.min(1.45, this._el + dy * 0.0045)); }
  kolko(d) { this._R = Math.max(420 * this.miara, Math.min(this.dl * 3.4, this._R * Math.exp(d * 0.0011))); }
  /** Widok na cały okręt: `az`, `el` w radianach. */
  widok(az, el) { this._az = najblizej(az, this._az); this._el = el; this._R = this.odlCalosci * (Math.abs(Math.sin(az)) > 0.95 ? 1.1 : 1); this._cel.copy(this.srodek); }
  /** Najazd przy otwarciu ekranu: okręt podpływa z daleka do widoku ze skosa. */
  najazd() { this.az = -2.55; this.el = 0.62; this.widok(-2.12, 0.86); this.R = this.odlCalosci * 1.4; this.cel.copy(this.srodek); }
  /** Kamera do gniazda, od jego strony (gniazdo na dnie ogląda od spodu). */
  doGniazda(i) { const f = this.F[i], n = this._os(i); if (Math.abs(n.z) < 0.85) this._az = najblizej(Math.atan2(n.y, n.x), this._az); this._el = n.z < 0 ? -0.72 : 0.82; this._R = Math.min(this._R, (900 + 720 * f.skala) * this.miara); this._cel.set(f.p[0], f.p[1], f.p[2]); }
  odwroc(naDno) { this._el = naDno ? -0.8 : 0.86; }
  /** Oś gniazda (w górę od kadłuba). */
  _os(i) { const f = this.F[i]; return f.osie ? _v.set(f.osie[2], f.osie[5], f.osie[8]) : _v.set(0, 0, f.gora); }
  /** Okno W × H; (sx, sy) — środek wolnego miejsca między panelami [ułamki], `wolne` — jaka część szerokości jest wolna. */
  kadr(W, H, sx, sy, wolne) {
    const tg = Math.tan(this.kam.fov * RAD / 2), d = Math.max(this.dl * 0.97 / (2 * tg * W / H * wolne), this.szer * 1.5 / (2 * tg * 0.8));
    if (!this.odlCalosci || Math.abs(this._R - this.odlCalosci) < 1) this._R = d; this.odlCalosci = d; this.W = W; this.H = H;
    this.kam.aspect = W / H; this.uSrodek.value.set(sx, sy); this.uAspekt.value = Math.min(W / H, 1.9); this.kam.setViewOffset(W, H, (0.5 - sx) * W, (0.5 - sy) * H, W, H);
  }

  // ------------------------------------------------------------------------------------------- klatka
  /** dt [s]: kamera, opadanie broni, macierze (tylko po zmianie) i rzuty gniazd na ekran. */
  krok(dt) {
    this.t += dt; this.uPuls.value = 0.72 + 0.28 * Math.sin(this.t * 5); this._geometriaKadluba(); this.pod.t += dt;
    let z = 0; for (let i = 0; i < this.F.length; i++) { if (this.spada[i] < 1) this.spada[i] = Math.min(1, this.spada[i] + dt / 0.34); z = (z * 33 + (this.zywa(i) ? 1 : 2)) >>> 0; } if (z !== this.zywe) { this.zywe = z; this.przelicz(); }
    const e = 1 - Math.exp(-dt * 7.5), k = this.kam, c = this.cel; this.az += (this._az - this.az) * e; this.el += (this._el - this.el) * e; this.R += (this._R - this.R) * e; c.lerp(this._cel, e);
    const w = this.R * Math.cos(this.el); k.position.set(c.x + w * Math.cos(this.az), c.y + w * Math.sin(this.az), c.z + this.R * Math.sin(this.el)); k.near = Math.max(8, this.R * 0.06); k.far = this.R + this.dl * 2.4; k.lookAt(c); k.updateProjectionMatrix(); k.updateMatrixWorld();
    this._PV.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse); if (this.brudna || k.position.distanceToSquared(this.okoUlozone) > (0.02 * this.R) ** 2) this._uloz(); this._rzuty();
  }
  /** Gniazda na ekranie: x, y [px], r — promień podstawy [px], przod — czy patrzy w stronę kamery (> 0). */
  _rzuty() {
    const Z = this.rzuty, o = this.kam.position;
    for (let i = 0; i < this.F.length; i++) { const e = this.bazy[i].elements, dx = o.x - e[12], dy = o.y - e[13], dz = o.z - e[14]; Z.przod[i] = (e[8] * dx + e[9] * dy + e[10] * dz) / Math.sqrt(dx * dx + dy * dy + dz * dz); _v.set(e[12], e[13], e[14]).applyMatrix4(this._PV); Z.x[i] = (_v.x * 0.5 + 0.5) * this.W; Z.y[i] = (0.5 - _v.y * 0.5) * this.H; Z.r[i] = this.podstawy[i] * this._pxNaMetr(this.bazy[i]); }
  }
  /** Okrąg `k` podstaw wokół gniazda, leżący na kadłubie → 40 punktów ekranu [x, y, …] (tablica wspólna). */
  obrecz(i, k) { const L = this.punkty, r = this.podstawy[i] * k; for (let j = 0; j < 40; j++) { const a = j / 40 * OBROT; _v.set(Math.cos(a) * r, Math.sin(a) * r, 1).applyMatrix4(this.bazy[i]).applyMatrix4(this._PV); L[2 * j] = (_v.x * 0.5 + 0.5) * this.W; L[2 * j + 1] = (0.5 - _v.y * 0.5) * this.H; } return L; }

  // ------------------------------------------------------------------------------------------- ikony
  /**
   * Ikona broni `id` w barwach frakcji: ta sama wieża tymi samymi pipeline'ami co na okręcie, w małym celu. Rysuje się poza klatką gry,
   * po rozgrzewce → { w, h, dane RGBA } albo null, gdy broń nie ma modelu.
   */
  async ikona(id) {
    // broń bez własnego modelu (rakiety spod klap w poszyciu) pokazuje pierwszą broń swojej klasy z magazynu, nie pusty kafel
    const f = this.F.find((q) => q.bron === id && q.rodzina), g = this.F.find((q) => q.bron === id)?.grupa ?? Object.keys(MAGAZYN).find((k) => MAGAZYN[k].includes(id));
    const nazwa = f?.rodzina ?? WEAPON3D_FAMILY[id] ?? WEAPON3D_FAMILY[MAGAZYN[g]?.[0]]; if (!nazwa) return null;
    const { w, h } = IKONA, R = this._rodzina(nazwa), r = this.core.renderer, [cien, bok, moc] = this.N.ikona, cel = this._celIkon ??= new THREE.RenderTarget(w, h, { samples: this.core.composerTarget.samples, type: THREE.HalfFloatType }), k = this._kamIkon ??= new THREE.PerspectiveCamera(3, w / h, 1, 1e4);
    // kadr z narożników pudła w osiach kamery, żeby każda broń wypełniała ikonę tak samo; wąski kąt z daleka = prawie rzut równoległy
    const p = new THREE.Box3(), m = R.model; R.czesci.forEach((c) => { const b = c.geo.boundingBox; if (c.na === 1 && c.nazwa !== 'barrel' && c.nazwa !== 'spin') p.union(b); else for (let q = 0; q < c.na; q++) p.union(b.clone().translate(_v.set(m.trunnion[0] + (m.barrelShift?.[q] || 0), m.barrels[q][0], m.trunnion[1] + m.barrels[q][1]))); });
    const s = p.getCenter(new THREE.Vector3()), d = 60 * p.getSize(new THREE.Vector3()).length(); k.up.set(0, 0, 1); k.position.set(-0.5, -1, 0.72).setLength(d).add(s); k.lookAt(s); k.updateMatrixWorld();
    let mx = 0, my = 0; for (const x of [p.min.x, p.max.x]) for (const y of [p.min.y, p.max.y]) for (const z of [p.min.z, p.max.z]) { _v.set(x, y, z).applyMatrix4(k.matrixWorldInverse); mx = Math.max(mx, Math.abs(_v.x)); my = Math.max(my, Math.abs(_v.y)); }
    k.fov = 2 * Math.atan(Math.max(my, mx * h / w) * 1.03 / d) / RAD; k.near = d * 0.9; k.far = d * 1.1; k.updateProjectionMatrix();
    const inne = [this.tlo, this.kadlub, this.obrecze, ...(this.szyby ? [this.szyby] : [])], widac = inne.map((q) => q.visible); inne.forEach((q) => { q.visible = false; });
    for (const q of this.rodziny.values()) { q.poczatek(); if (q === R) q.dodaj(new THREE.Matrix4(), 1, 0, 0); q.koniec(); }
    this._swiatlo(this.slonce, -1, 1.4, 2, 0xfff0dc, 5); this._swiatlo(this.bok, 1, -2, 0.4, bok, moc); this.spod.intensity = 0; this._swiatlo(this.niebo, 0, 1, 0, 0xffffff, 1.6); this.niebo.groundColor.setHex(cien);
    const byl = r.getRenderTarget(), kolor = r.getClearColor(new THREE.Color()), alfa = r.getClearAlpha();
    try { this.scena.updateMatrixWorld(); r.setRenderTarget(cel); r.setClearColor(0x000000, 0); renderCzyszczac(r, this.scena, k, true, true, false); }
    finally { r.setRenderTarget(byl); r.setClearColor(kolor, alfa); inne.forEach((q, i) => { q.visible = widac[i]; }); this._swiatlaOkretu(); this._uloz(); }
    return { w, h, dane: barwyIkony(await r.readRenderTargetPixelsAsync(cel, 0, 0, w, h), w * h) };
  }
}

/** Światło liniowe z celu (połówki, pomnożone przez pokrycie) → RGBA na ekran: ACES i sRGB. */
function barwyIkony(d, n) {
  const o = new Uint8ClampedArray(4 * n), f = THREE.DataUtils.fromHalfFloat, T = barwyIkony.T ??= new Map();
  const naEkran = (x) => { const y = Math.min(1, Math.max(0, x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14))); return 255 * (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055); };
  for (let i = 0; i < 4 * n; i += 4) {
    const a = f(d[i + 3]); if (a < 0.004) continue; o[i + 3] = 255 * a;
    // środek wieży ma pełne pokrycie: te same połówki powtarzają się tysiące razy
    for (let k = 0; k < 3; k++) { const q = d[i + k]; if (a > 0.999) { let v = T.get(q); if (v === undefined) T.set(q, v = naEkran(f(q))); o[i + k] = v; } else o[i + k] = naEkran(f(q) / a); }
  }
  return o;
}
