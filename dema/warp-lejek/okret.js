// dema/warp-lejek/okret.js — ATLAS NOWEJ GRY w demie lejka: obraz okrętu na szkielecie z płytami (Core3D —
// `src/3d/okretySzkielet/obrazOkretow.js`, dane `assets/statki-szkielet/atlas/`, szkielet rzadki jak w grze).
//
// Dlaczego bez fizyki workera: skok prowadzi statek po torze sceny z prędkością do ~400 tys. j/s (napęd Mk II z planem
// prędkości gry), a fizyka szkieletu leci w workerze wokół początku z modelem lotu bojowego — prowadzenie jej po torze to
// teleport ramy co klatkę i dług float32 płyt daleko od początku (krok 2 dopiero go zdejmuje). Obraz okrętu jest tu tym
// samym obrazem co w grze (płyty, bryły belek z widocznością spod płyt, materiały, mapa otoczenia), ale z lustra
// `ScenaSzkieletu` w stanie początkowym (bez kroków) przesuwanego SZTYWNO: grupa obrazu (`SwiatOkretow3D.grupa`) dostaje
// położenie i obrót wokół osi Z co klatkę, tak by środek kadłuba (środek obrysu) stał w punkcie toru, dziobem wzdłuż kursu.
// Bez dysz i iskier w ruchu (stan sterów z kroków fizyki — tu ich nie ma).
import * as THREE from 'three/webgpu';
import { daneModelu, ScenaSzkieletu } from '../../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../../src/okrety-szkielet/obraz/glb.js';
import { SwiatOkretow3D } from '../../src/3d/okretySzkielet/obrazOkretow.js';
import { yawZMacierzy } from '../../src/gra/uklad.js';

const KLUCZ = 'atlas';

async function pobierz(url, typ) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return typ === 'json' ? r.json() : r.arrayBuffer();
}
async function jest(url) {
  try { const r = await fetch(url, { method: 'HEAD' }); return r.ok && !/text\/html/.test(r.headers.get('content-type') || ''); } catch { return false; }
}

// widoczność belek spod płyt — worker gry (wzór `src/gra/start.js`)
let workerWid = null, nrWid = 0;
const czekaWid = new Map();
function liczWidocznosc(d, sz) {
  if (!workerWid) {
    workerWid = new Worker(new URL('../../src/okrety-szkielet/obraz/widocznoscBelek.worker.js', import.meta.url), { type: 'module' });
    workerWid.onmessage = (ev) => { const r = czekaWid.get(ev.data.id); if (r) { czekaWid.delete(ev.data.id); r(ev.data); } };
  }
  const id = ++nrWid, nOb = d.M.n, ukryte = new Uint8Array(nOb);
  for (let o = 0; o < nOb; o++) if (/^czesc__kratownica/.test(d.M.nazwa[o])) ukryte[o] = 1;
  const t = d.glb.trafienia, mp = d.mapa;
  workerWid.postMessage({ id, sz: { n: sz.n, pos: sz.pos, a: sz.a, b: sz.b, klasa: sz.klasa, przekroj: sz.przekroj }, com: d.com,
    traf: { pos: t.pos, triStart: t.triStart, tri: t.tri }, ukryte,
    mapa: { cell: mp.cell, x0: mp.x0, y0: mp.y0, W: mp.W, H: mp.H, top: mp.top, bot: mp.bot }, distWew: d.objetosc.distWew });
  return new Promise((ok) => czekaWid.set(id, ok));
}

export class AtlasDema {
  /** Dane modelu i obraz (wpisy rozgrzewki — przed Core3D.warmup.flush). */
  static async utworz(postep = () => {}) {
    postep('Atlas: szkielet, płyty, model…');
    const p = plikiModelu(KLUCZ);
    const maRzadki = (await Promise.all([jest(p.rzadki.szkielet), jest(p.rzadki.plyty)])).every(Boolean);
    const [sj, pj, ab, sjR, pjR] = await Promise.all([pobierz(p.szkielet, 'json'), pobierz(p.plyty, 'json'), pobierz(p.glb),
      maRzadki ? pobierz(p.rzadki.szkielet, 'json') : null, maRzadki ? pobierz(p.rzadki.plyty, 'json') : null]);
    const m = MODELE_SZKIELETU[KLUCZ];
    const d = daneModelu(sj, pj, parsujGlb(ab), { uklad: m.uklad, klucz: KLUCZ, nazwa: m.nazwa, rzadki: maRzadki ? { sj: sjR, pj: pjR } : null });
    const opcje = { gracz: KLUCZ, kukly: [], pudlaT: null, stezenia: true, siatka: 'pelna', tryb: 'okret', trybKukiel: 'dzialajace',
      stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: maRzadki ? 'rzadki' : 'pelny' };
    const fiz = new ScenaSzkieletu({ [KLUCZ]: d }, opcje);
    return new AtlasDema(fiz);
  }

  constructor(fiz) {
    this.fiz = fiz;
    this.okr3d = new SwiatOkretow3D({ liczWidocznosc });
    this.okr3d.podepnijScene(fiz);
    this.okr3d.zglosRozgrzewke();
    const ob = fiz.gracz.d.obrys;
    this.dlugosc = ob.x1 - ob.x0;
    this.szerokosc = ob.y1 - ob.y0;
    this._srodek = [(ob.x0 + ob.x1) * 0.5, (ob.y0 + ob.y1) * 0.5, 0];
    this._q = new THREE.Quaternion();
    this._z = new THREE.Vector3(0, 0, 1);
    this._kamFwd = [0, 0.64, -0.77];
    this.yaw0 = 0;
    this._klatka(true);
  }

  _klatka(pierwsza = false) {
    // rama obrazu (lustro bez kroków — stan początkowy)
    this.okr3d.klatka(1, 0, this._kamFwd);
    const og = this.okr3d.obrazGracza();
    if (pierwsza && og) this.yaw0 = yawZMacierzy(og.rama.R);
    return og;
  }

  /**
   * Klatka obrazu: środek kadłuba w punkcie sceny (X, Y, Z), kurs sceny (yaw — od +X przeciwnie do zegara), kierunek
   * kamery (do dysz), kierunek do słońca (bryły belek). Woła się przed Core3D.render.
   */
  klatka(X, Y, Z, yaw, kamFwd, kierSlonca) {
    if (kamFwd) { this._kamFwd[0] = kamFwd[0]; this._kamFwd[1] = kamFwd[1]; this._kamFwd[2] = kamFwd[2]; }
    if (kierSlonca) this.okr3d.kierunekSlonca.copy(kierSlonca);
    const og = this._klatka();
    if (!og) return;
    const R = og.rama.R, P = og.rama.pos, c = this._srodek;
    // punkt środka kadłuba w układzie lustra: rama.pos + R · środek obrysu (R wierszami)
    const lx = P[0] + R[0] * c[0] + R[1] * c[1] + R[2] * c[2];
    const ly = P[1] + R[3] * c[0] + R[4] * c[1] + R[5] * c[2];
    const lz = P[2] + R[6] * c[0] + R[7] * c[1] + R[8] * c[2];
    const d = yaw - this.yaw0, cs = Math.cos(d), sn = Math.sin(d);
    const g = this.okr3d.grupa;
    g.quaternion.setFromAxisAngle(this._z, d);
    g.position.set(X - (cs * lx - sn * ly), Y - (sn * lx + cs * ly), Z - lz);
    g.updateMatrixWorld(true);
  }

  set widoczny(v) { this.okr3d.pokazGracza = !!v; }
}
