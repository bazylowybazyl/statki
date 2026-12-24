// EKRANY NA CZOŁACH MIAST — obraz: Brama i Klif toru szybkiego ruchu, po jednym rysunku na czoło. Graf ten sam co ciągów (`materialCiagu`), ale z własną
// taśmą i własnymi tablicami treści: hasła czół są ułożone na miarę ekranu, a wspólna taśma miasta zostaje taka sama z torem i bez niego.
// Miejsca i siatki: src/game/propaganda/ukladCzol.js; trzyma je `Ciagi3D` w polu `czola`, widoczność podaje klej (src/gra/propaganda/modul.js).
import * as THREE from 'three/webgpu';
import { TASMY_CZOL, TASMY_FRAKCJI } from '../../data/propagandaCiagi.js';
import { FLOTA, materialCiagu, obrazyCiagow, uniformyCiagow } from './materialyCiagow.js';
import { TASMA, zlozTasmy } from './tasma.js';

/** Rzędy reakcji: jedno hasło na środku ekranu. */
const REAKCJE = ['alarm', 'zwyciestwo'], PREDKOSC_ALARMU = 5200, mod1 = (x) => x - Math.floor(x);
/** Dalej niż tyle [m] czoło ma już tylko sylwetkę, w której ekranów nie ma. */
const ZASIEG_CZOL = 460000;

export class EkranyCzol {
  constructor({ uklad, srodek }) { Object.assign(this, { uklad, srodek }); this.siatki = []; this.widac = false; }

  /** `obrazy`, `C` — węzły ciągów miasta (panorama, flota i barwy są wspólne); woła `Ciagi3D.wczytaj`. */
  zbuduj({ obrazy, C, U, frakcja, core }) {
    const { ekrany, czola } = this.uklad; this.rzedy = [...ekrany.map((e) => e.nazwa), ...REAKCJE]; this._zloz(frakcja);
    const t = this.tasma = new THREE.DataTexture(this.zlozone.dane, this.zlozone.W, this.zlozone.H, THREE.RGBAFormat);
    Object.assign(t, { name: 'propaganda taśmy czół', wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, core?.getMaxAnisotropy?.() || 8), needsUpdate: true });
    const wlasne = uniformyCiagow(); this.C = { ...C, ...Object.fromEntries(['w', 'bieg', 'pas', 'tlo', 'ruch', 'krycie', 'ped', 'alarm', 'biegAlarmu'].map((k) => [k, wlasne[k]])) };
    this.material = materialCiagu({ obrazy: { ...obrazy, tasma: obrazyCiagow({ tasma: t, pano: t, flota: t }).tasma }, C: this.C, U, rzedow: this.rzedy.length }); this.material.name = 'Propaganda / czoła';
    const w = this.C.w; ekrany.forEach((e, i) => { const { d } = e; w.bieg[i].set(.5, .5, e.u, 1); w.pas[i].set(i, d.pas[0], d.pas[1], 0); w.tlo[i].set(d.tlo === 'panorama' ? 1 : 0, d.glebia ?? 0, d.wycinek ?? 0, d.wycinek ?? 0); w.ruch[i].set(0, d.flota ? 1 : 0, d.szyk ?? 1, d.lot ?? 0); });
    for (const q of czola) {
      const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 1; g.setIndex(q.idx); for (const [n, a, k] of [['position', q.pos, 3], ['normal', q.nor, 3], ['lico', q.lico, 4], ['tresc', q.tresc, 4]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
      g.setAttribute('osadzenie', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, q.obrot]), 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.sx, q.sy, q.sz), q.promien);      // obrót siedzi w shaderze, kula już obrócona
      const s = new THREE.Mesh(g, this.material); s.name = `Propaganda:Czoło:${q.nazwa}`; s.visible = false; s.position.set(this.srodek.x + q.x, this.srodek.y + q.y, 0); this.siatki.push(s);
    }
    return this;
  }
  _zloz(frakcja) {
    const T = TASMY_CZOL[frakcja], R = TASMY_FRAKCJI[frakcja], tabela = { ...T, ...Object.fromEntries(REAKCJE.map((r) => [r, [{ ...R[r][0], ...(r === 'alarm' && { tlo: 2 }) }]])) };
    this.zlozone = zlozTasmy(frakcja, { rzedy: this.rzedy, tabela, dlugosc: this.uklad.dlugosci(REAKCJE, TASMA.W), pola: this.uklad.pola(TASMA.W), na: this.zlozone ?? null });
    // reakcja wchodzi tylko tam, gdzie jej hasło mieści się w całości
    const z = this.zlozone.hasla.zwyciestwo[0].pol * TASMA.W; this.miesci = this.uklad.ekrany.map((e) => z < e.dlugosc / 2 - 40);
  }
  ustawFrakcje(id) { this._zloz(id); this.tasma.needsUpdate = true; }
  dodajDo(rodzic) { for (const s of this.siatki) { rodzic.add(s); s.updateMatrixWorld(true); } }

  /** Widoczność na klatkę: `oko` — kamera w scenie, `jest` — tor w kadrze, rozgrzany, a oko poza tunelem i rampą. */
  klatka(oko, jest) {
    this.widac = false; const { czola } = this.uklad;
    for (let i = 0; i < czola.length; i++) {
      const q = czola[i], m = this.siatki[i], X = this.srodek.x + q.x, Y = this.srodek.y + q.y, dx = oko.x - X, dy = oko.y - Y, d2 = dx * dx + dy * dy + oko.z * oko.z;
      m.visible = jest && dx * q.nx + dy * q.ny > -2500 && d2 < ZASIEG_CZOL * ZASIEG_CZOL; if (!m.visible) continue; this.widac = true;
      // z daleka głębia nie rozróżnia kilku metrów do ściany, a najdalszy model czoła ma ją do 100 m bliżej
      const w = Math.min(150, d2 * 8e-10); m.position.set(X + q.nx * w, Y + q.ny * w, 0); m.updateMatrixWorld();
    }
  }
  /** Treść: szyk i obłoki płyną za szybą, napisy stoją. `alarm` — stan reakcji albo null, `rzad` — taśma reakcji, `krycie` — przygaszenie na zmianę haseł. */
  krok(t, alarm, rzad, krycie) {
    if (!this.widac) return; const { C, uklad: { ekrany, czola } } = this, w = C.w, zw = rzad === 'zwyciestwo' ? ekrany.length + 1 : -1; C.krycie.value = krycie;
    for (let i = 0; i < ekrany.length; i++) {
      const { d } = ekrany[i]; w.pas[i].x = zw >= 0 && this.miesci[i] ? zw : i; if (!d.flota) continue;
      w.ruch[i].x = mod1(-t * d.flota / (FLOTA.dl * d.szyk)); w.tlo[i].z = w.tlo[i].w = mod1(d.wycinek + Math.sin(t * .006) * .03);      // krajobraz odpływa i wraca, więc wybrany wycinek zostaje w oknie
    }
    if (!alarm) { C.alarm.value.set(0, -1, 0, 0); return; }
    let naj = Infinity; for (let i = 0; i < czola.length; i++) if (this.siatki[i].visible) { const D = alarm.s - czola[i].s; if (Math.abs(D) < Math.abs(naj)) naj = D; }
    C.alarm.value.set(naj, (t - alarm.t0) * PREDKOSC_ALARMU, ekrany.length, alarm.koniec === undefined ? 1 : Math.max(0, 1 - (t - alarm.koniec) / 1.6));
  }
  dispose() { for (const s of this.siatki) { s.removeFromParent(); s.geometry.dispose(); } this.material?.dispose(); this.tasma?.dispose(); }
}
