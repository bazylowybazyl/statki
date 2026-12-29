// DOK OKRĘTU — OBRAZ: sprzęt obu doków R01 w jednej grupie w środku portu, obróconej o jego kurs. Ruch liczy `ruchDoku.js`, tu są siatki, światła,
// iskry i suwnica portu wypożyczona na czas wymiany broni. Moduł nie zna strony ani stanu gry: klej (`src/gra/dok/modul.js`) podaje migawkę i zdarzenia.
import * as THREE from 'three/webgpu';
import { Core3D } from '../core3d.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { zbierzCaly, zbierzZakres } from '../zakresyWysylki.js';
import { fxRandom } from '../fx/fxRandom.js';
import { wydzielCzescTN, MONTAZ_TN } from '../ringStocznia/montazTN.js';
import { RODZAJ_ZD, ZD_DOKU } from '../../okrety-szkielet/dok/naprawa.js';
import { GNIAZDO_W } from '../../okrety-szkielet/dok/stanowiska.js';
import { KOSCI, ZESPOLY, wczytajCzesci, zlozZespol } from './zespoly.js';
import { materialDoku, uniformyDoku } from './materialDoku.js';
import { RuchDoku, UKLAD_GNIAZDA, UKLAD_R01 } from './ruchDoku.js';
import { LukiDoku } from './lukiDoku.js';
import { WezeDoku } from './wezeDoku.js';

/** Dalej niż tyle od doku sprzętu nie widać: 100 m ma tam kilka pikseli. */
const ZASIEG = 15000, SWIATEL = 6;
/** Siatki zespołów leżą na karcie raz, także gdy sprzęt stoi w kilku portach. */
let siatkiZespolow = null;
const zespoly = () => siatkiZespolow ??= wczytajCzesci().then((C) => Object.fromEntries(Object.entries(ZESPOLY).map(([n, z]) => { const s = zlozZespol(C, z.czesci); return [n, { poz: new THREE.BufferAttribute(s.poz, 3), nor: new THREE.BufferAttribute(s.nor, 4, true), kol: new THREE.BufferAttribute(s.kol, 4, true), ind: new THREE.BufferAttribute(s.ind, 1), trojkaty: s.trojkaty }]; }))).catch((e) => { siatkiZespolow = null; throw e; });
/** Gniazdo stoczni (`stanowisko` w scenie) → położenie i kurs grupy sprzętu: środek jego układu leży daleko za tylną ścianą, bo postój ma tę samą liczbę co w R01. */
export function portGniazda({ x, y, kat }) { const d = GNIAZDO_W.postoj - UKLAD_GNIAZDA.postoj * UKLAD_GNIAZDA.skala; return { x: x + d * Math.cos(kat), y: y + d * Math.sin(kat), kurs: kat - Math.PI / 2 }; }

export class DokObraz {
  /** `uklad` — `UKLAD_R01` albo `UKLAD_GNIAZDA` (`ruchDoku.js`), jego metry są w grupie, a skalę do metrów gry niesie sama grupa. `port` { x, y, kurs }, `okrety` — `SwiatOkretow3D` (mapa otoczenia, iskry), `model` — siatka portu R01 (suwnica), `slonce` — Vector3 ku Słońcu. */
  constructor({ port, okrety, model, slonce, uklad = UKLAD_R01 }) {
    this.port = port; this.uklad = uklad; this.f = uklad.skala; this.okrety = okrety; this.slonce = slonce; this.c = Math.cos(port.kurs); this.s = Math.sin(port.kurs); this.gotowy = false; this.wl = true; this.mocLukow = 1;
    this.grupa = new THREE.Group(); this.grupa.name = 'DokOkretu'; this.grupa.position.set(port.x, port.y, 0); this.grupa.rotation.z = port.kurs; this.grupa.scale.setScalar(this.f); this.grupa.updateMatrixWorld(true);
    this.kosci = new THREE.StorageBufferAttribute(new Float32Array(KOSCI * 12), 4);
    this.ruch = new RuchDoku(this.kosci.array, uklad); this.U = uniformyDoku(uklad.osie[0]); this.siatki = []; this.model = model;
    this.iskryStan = { co: 0, nr: 0 }; this.stat = { luki: 0, drony: 0, wieze: 0, swiatla: 0, trojkaty: 0 }; this._lokSlonce = new THREE.Vector3();
  }
  async wczytaj() {
    const C = await zespoly(), O = this.okrety, env = { envMap: O.envMapNowy ?? O.envMap, envMapIntensity: 1, obrotOtoczenia: O.obrotOtoczenia }, mat = this.material = materialDoku({ kosci: this.kosci, U: this.U, ...env });
    this.zespoly = {};
    for (const n of Object.keys(ZESPOLY)) {
      const s = C[n], g = new THREE.InstancedBufferGeometry(), d = new THREE.InstancedBufferAttribute(this.ruch.dane[n], 4);
      g.setAttribute('position', s.poz); g.setAttribute('norm4', s.nor); g.setAttribute('kolor', s.kol); g.setAttribute('iDok', d); g.setIndex(s.ind);
      g.instanceCount = this.ruch.n[n]; const m = new THREE.Mesh(g, mat); m.name = 'DokOkretu:' + n; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
      this.zespoly[n] = { m, d, trojkaty: s.trojkaty }; this._dodaj(m);
    }
    this.weze = new WezeDoku(8, { czas: this.U.czas, ...env }); this._dodaj(this.weze.siatka);
    this.luki = new LukiDoku(); this._dodaj(this.luki.siatka);
    if (this.model) this._suwnice();
    this.grupa.updateMatrixWorld(true); Core3D.scene.add(this.grupa);
    const gotowe = () => { this.gotowy = true; }, rzuca = () => this.siatki.filter((m) => m.castShadow);
    const wpisy = [Core3D.warmup.add({ name: `dok okrętu: sprzęt${this.f === 1 ? '' : ' gniazda'}`, objects: () => this.siatki, ortho: false, variant: WARIANT_INSTANCJI }), Core3D.warmup.add({ name: `dok okrętu: cień sprzętu${this.f === 1 ? '' : ' gniazda'}`, objects: rzuca, ortho: false, shadow: true, variant: WARIANT_INSTANCJI })];
    Promise.all(wpisy.map((w) => w?.promise)).then(gotowe, gotowe);
    Core3D.addFxStep({ name: this.f === 1 ? 'dok okrętu' : 'dok okrętu: gniazdo', lights: (f) => this._swiatla(f.lights) });
    return this;
  }
  _dodaj(m) { m.visible = false; this.siatki.push(m); this.grupa.add(m); }

  // ------------------------------------------------------------------------------------------- suwnica portu
  /**
   * Suwnica to część zlewki R01. Na czas pracy jej zakres indeksów w porcie gaśnie, a rusza kopia z tym samym materiałem: most jedzie wzdłuż doku, wózek
   * w poprzek, a dolne wierzchołki lin i chwytak opadają. W spoczynku rysuje ją port, jak zawsze.
   */
  _suwnice() {
    const geo = this.model.geometry, opis = MONTAZ_TN.R01, mat = this.model.material; this.suwnice = [];
    for (const [D, l] of ['a', 'b'].entries()) {
      const nazwy = ['podwozia-i-podpory', 'most-kratownicowy', 'sterowka', 'wozek-z-chwytakiem'].map((n) => `r01-${l}-${n}`), od = opis[nazwy[0]].start, ile = nazwy.reduce((s, n) => s + opis[n].ile, 0);
      const zloz = (N) => {
        const P = N.map((n) => wydzielCzescTN(geo, n)), g = new THREE.BufferGeometry(), zl = (k, Typ = Float32Array) => { const w = new Typ(P.reduce((s, p) => s + p[k].length, 0)); let o = 0; for (const p of P) { w.set(p[k], o); o += p[k].length; } return w; };
        let o = 0; const ind = []; for (const p of P) { for (const i of p.indeksy) ind.push(i + o); o += p.pozycje.length / 3; }
        g.setAttribute('position', new THREE.BufferAttribute(zl('pozycje'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(zl('normalne'), 3)); g.setAttribute('color', new THREE.BufferAttribute(zl('kolor'), 4)); g.setIndex(ind); return g;
      };
      const siatka = (g, n) => { const m = new THREE.Mesh(g, mat); m.name = `DokOkretu:suwnica ${n}`; m.frustumCulled = false; m.castShadow = true; m.renderOrder = this.model.renderOrder; m.visible = false; this.siatki.push(m); return m; };
      const most = siatka(zloz(nazwy.slice(0, 3)), 'most'), wozek = siatka(zloz(nazwy.slice(3)), 'wózek'), z = wozek.geometry.attributes.position, z0 = Float32Array.from({ length: z.count }, (_, i) => z.getZ(i));
      // siatka portu ma osie sceny i początek w porcie, więc suwnice wiszą w grupie bez obrotu
      const g = new THREE.Group(); g.position.copy(this.grupa.position); g.add(most, wozek); Core3D.scene.add(g); g.updateMatrixWorld(true);
      this.suwnice.push({ D, od, ile, ind: geo.index.array.slice(od, od + ile), most, wozek, z0, hak: 0, jest: false, grupa: g });
    }
  }
  _zakresSuwnicy(S, wl) {
    const I = this.model.geometry.index; if (wl) I.array.fill(0, S.od, S.od + S.ile); else I.array.set(S.ind, S.od); zbierzZakres(I, S.od, S.ile); S.jest = wl; S.most.visible = S.wozek.visible = wl;
  }
  _klatkaSuwnic() {
    const w = this.ruch.suwnica;
    for (const S of this.suwnice ?? []) {
      const jest = !!w && w.D === S.D; if (jest !== S.jest) this._zakresSuwnicy(S, jest); if (!jest) continue;
      const { c, s } = this, px = -s * w.d, py = c * w.d, bx = c * w.b, by = s * w.b;
      S.most.position.set(px, py, 0); S.wozek.position.set(px + bx, py + by, 0); S.grupa.updateMatrixWorld(true);
      if (w.hak !== S.hak) { S.hak = w.hak; const P = S.wozek.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, S.z0[i] < 1700 ? S.z0[i] + w.hak : S.z0[i]); P.needsUpdate = true; }
    }
  }

  // ------------------------------------------------------------------------------------------- klatka
  /** Punkt portu → scena. */
  wScenie(p, wy) { const f = this.f, x = p[0] * f, y = p[1] * f; wy[0] = this.port.x + this.c * x - this.s * y; wy[1] = this.port.y + this.s * x + this.c * y; wy[2] = p[2] * f; return wy; }
  /** Scena → osie portu. */
  wPorcie(x, y, z, wy) { const f = 1 / this.f, dx = (x - this.port.x) * f, dy = (y - this.port.y) * f; wy[0] = dx * this.c + dy * this.s; wy[1] = dy * this.c - dx * this.s; wy[2] = z * f; return wy; }
  /**
   * Co klatkę: `dt` gry, `oko` — kamera w scenie, reszta jak w `RuchDoku.klatka`. `zd` — zdarzenia pracy zebrane od poprzedniej klatki.
   */
  klatka({ dt, czas, oko, st, D, okret, cofnij, poza, rozmiar, zd, iskry }) {
    const R = this.ruch, q = this.wPorcie(oko.x, oko.y, oko.z, _q), widac = this.wl && Math.abs(q[0]) < ZASIEG + this.uklad.osie[0] && q[1] > -ZASIEG && q[1] < ZASIEG + 10000 && Math.abs(q[2]) < ZASIEG;
    this.grupa.visible = widac && this.gotowy;
    if (!widac && !st?.faza) { if (R.suwnica || R.wieze.length || R.luki.length) { R.zgas(); this.stat.luki = this.stat.drony = this.stat.wieze = 0; } this._klatkaSuwnic(); return; }
    this.U.czas.value = czas % 3600; const L = this.slonce; this._lokSlonce.set(L.x * this.c + L.y * this.s, L.y * this.c - L.x * this.s, L.z).normalize(); this.U.slonce.value.copy(this._lokSlonce);
    this.luki.czas.value = czas % 3600;
    R.klatka(dt, st, D, okret, cofnij, poza, rozmiar, zd);
    if (zd && R.okret) this._zdarzenia(zd, czas, iskry);
    if (R.luki.length && dt > 0) this._iskryPalnikow(czas, dt, iskry);
    if (R.hi >= R.lo) zbierzZakres(this.kosci, R.lo * 12, (R.hi - R.lo + 1) * 12);
    let tr = 0;
    for (const n in this.zespoly) { const z = this.zespoly[n], ile = R.n[n]; z.m.geometry.instanceCount = ile; z.m.visible = this.gotowy && ile > 0; if (ile && !R.stoi) zbierzCaly(z.d); tr += ile * z.trojkaty; }
    if (!R.stoi) this.weze.klatka(R.weze, dt); this.weze.siatka.visible = this.gotowy;
    this.luki.klatka(czas % 3600, R.luki); this.luki.siatka.visible = this.gotowy && this.luki.zywe;
    this._klatkaSuwnic();
    const S = this.stat; let drony = 0; for (let i = 0; i < R.drony.length; i++) if (R.drony[i].stan > 0) drony++;
    S.luki = R.luki.length; S.drony = drony; S.wieze = R.wieze.length; S.trojkaty = tr; S.faza = st?.faza ?? null;
  }
  /** Spoiny i osadzone płyty: stygnący ślad i snop iskier w miejscu pracy. */
  _zdarzenia(zd, czas, iskry) {
    const R = this.ruch, O = R.okret;
    for (let i = 0; i < zd.length; i += ZD_DOKU) {
      const rodzaj = zd[i]; if (rodzaj === RODZAJ_ZD.START) continue;
      const p = R._wPorcie(zd[i + 3], zd[i + 4], zd[i + 5], _p), nx = O.strona * zd[i + 7], nz = zd[i + 8], siada = rodzaj === RODZAJ_ZD.SIADA, r = Math.min(30, siada ? zd[i + 9] * .42 : 7);
      if (siada) for (let k = 0; k < 4; k++) { const a = Math.PI / 2 * k + .4; this.luki.slad(p[0] + Math.cos(a) * r * .8 * (1 - nx * nx), p[1] + Math.sin(a) * r * .8, p[2] - nx * nz * Math.cos(a) * r * .8, nx, 0, nz, r * .8); }
      else this.luki.slad(p[0], p[1], p[2], nx, 0, nz, r);
      this._snop(p, nx, nz, siada ? 26 : 5, czas, iskry, siada ? 1.25 : 1);
    }
  }
  _iskryPalnikow(czas, dt, iskry) {
    this.iskryStan.co += dt; if (this.iskryStan.co < 1 / 40) return; this.iskryStan.co = 0;
    const slad = this.iskryStan.nr = (this.iskryStan.nr + 1) % 3;
    for (const l of this.ruch.luki) { this._snop(l.p, l.n[0], l.n[2], 4, czas, iskry, 1); if (!slad) this.luki.slad(l.p[0], l.p[1], l.p[2], l.n[0], 0, l.n[2], 6); }
  }
  _snop(p, nx, nz, ile, czas, iskry, moc) {
    if (!iskry) return; const w = this.wScenie(p, _w); moc *= Math.max(this.f, .32);
    for (let k = 0; k < ile; k++) {
      const a = fxRandom.next() * 6.2832, b = (.25 + .75 * fxRandom.next()), v = (28 + 95 * fxRandom.next()) * moc, lx = nx * v * .8 + Math.cos(a) * b * v * .8, ly = Math.sin(a) * b * v * .8, lz = nz * v * .8 + (fxRandom.next() - .3) * b * v * .6;
      iskry(w[0], w[1], w[2], this.c * lx - this.s * ly, this.s * lx + this.c * ly, lz, .35 + .9 * fxRandom.next() * fxRandom.next(), .7 + .5 * fxRandom.next(), 3.1 + 1.1 * fxRandom.next());
    }
  }
  /** Światło łuków na kadłubie, wieżach, sprzęcie i ścianach doku: najmocniejsze palniki tej klatki. */
  _swiatla(swiatla) {
    const L = this.ruch.luki; this.stat.swiatla = 0; if (!this.grupa.visible || !L.length) return;
    for (let i = 0; i < Math.min(SWIATEL, L.length); i++) { const l = L[i], w = this.wScenie([l.p[0] + l.n[0] * 9, l.p[1], l.p[2] + l.n[2] * 9], _w); swiatla.point(w[0], -w[1], .62, .82, 1, 5.2 * l.moc * this.mocLukow, Math.max(60, 240 * this.f), w[2]); this.stat.swiatla++; }
  }
  /** F9 i przestawienie świata: ślady znikają, sprzęt wraca na miejsce sam. */
  reset() { this.luki?.czysc(); }
}
const _p = [0, 0, 0], _q = [0, 0, 0], _w = [0, 0, 0];
