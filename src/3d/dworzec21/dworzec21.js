// OBRAZ DWORCÓW RINGU (reguła `dworzec-ringu`): bryły z Blendera, pociągi, statki, zegary, tablice, drzewa i ludzie.
//
//   const D = await wczytajDworce21({ orbita, uklad, slonce, tarcza });      // `slonce` — węzeł vec3 z kierunkiem ku Słońcu, `tarcza` — { x, y }
//   grupa.add(...D.siatki)                                                   // do grupy `RingStocznia`, rozgrzewka z `WARIANT_INSTANCJI`
//   D.pozycja(oko, czas, gotowe, cam)                                        // raz na klatkę; `czas` — czas gry, z niego jest cały ruch
//
// POSTACIE. Moduł przy oku jest pełny, dalej uproszczony (jeden egzemplarz na moduł, partia na część), a od `PROGI_DWORCA.daleko` cały dworzec
// jest jedną siatką scaloną przy wczytaniu. Próg liczy się od piksela, a w wąskim pasie wokół niego dwie postacie dzielą piksele szumem.
// Dworzec miejski nie jest scalony: jego najprostsza postać to osobna partia.
// Listy modułów powstają od nowa dopiero, gdy oko odjedzie albo się obróci. Pociągi, statki i ludzie mają nowe miejsca w każdej klatce.
import * as THREE from 'three/webgpu';
import { przesuniecieSwiatla } from '../../data/kierunekSwiatlaSlonca.js';
import { DLUGOSC_SKLADU, WYMIARY_DWORCA as W, dworce21 } from '../../game/dworzec21/miejsca21.js';
import { bryly21, cumy21, pasy21, pasyWezla21, statek21, wezel21 } from '../../game/dworzec21/bryly21.js';
import { JAZDA, kursPrzyPeronie, pociagi21 } from '../../game/dworzec21/jazda21.js';
import { LINIA_RUCHU, kluczRuchu } from '../../game/ringStocznia/ruchRingu21.js';
import { KOLEJKA, punktKolejki, skladyKolejki } from '../../game/dworzec21/kolejka21.js';
import { OSOB, POLE_X, TLUM, drogi21, osoba21 } from '../../game/dworzec21/tlum21.js';
import { wyslijGeometrie, zwolnijCzesc, zwolnijSiatke } from '../tsl/kopiaCpu.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { MAPA, bazaCienia, rysujCien, widacSlonce } from './cien.js';
import { drzewaZapas, wczytajDrzewaDworca, materialDrzewDworca } from './drzewa.js';
import { materialFali, siatkaFali } from './fala.js';
import { materialLinii } from './linie.js';
import { dnoDworca } from './dno.js';
import { BLISKO, POLA_LUDZI, ZASIEG_LUDZI, ludzieDworca } from './ludzie.js';
import { NACHYLENIE, PAS, POLA, RODZAJ, WARSTW, WNETRZE, materialDworca, materialSzybDworca, uniformyDworca, wpiszBaze, wspolny } from './material.js';
import { katyZegarow, kodTablic, materialTablic, materialZegarow, plansza, siatkaZegara } from './tablice.js';
import { STATKI_DWORCA, wczytajZestawDworca } from './zestaw.js';

/** Odległości [m] przy kadrze 1080 wierszy i kącie 50°: do kiedy pełny model, uproszczony, cały dworzec i drobiazgi. */
export const PROGI_DWORCA = Object.freeze({
  blisko: { sciana: 2500, wieza: 3300, hala: 2700, taras: 2300, molo: 1900, plyta: 1800, koniec: 2100, miejski: 1500, meble: 850, 'hala-meble': 600 }, daleko: 7200, dalekoMebli: 2600, koniecZasiegu: 340000,
  drzewa: 2400, zegary: 26000, tablice: 9000, dalekoMiasta: 60000, wagon: [650, 2500, 9000], kolejka: [260, 900, 9000], sklad: 60000, statek: [1700, 6500], kurier: 16000, statki: 60000, fala: 14000
});
const NAZWA = 'RingStocznia:dworzec:', KROK_OKA = 40, KROK_KATA = Math.cos(3 * Math.PI / 180), ZAPAS = KROK_OKA + 5, OKRES_TABLIC = 15, Z_POCIAGU = 2.2;
const fr = (v) => v - Math.floor(v);
const oddech = () => new Promise((ok) => setTimeout(ok));
const rodzajCzesci = (id) => { const n = id.replace(/^perla-/, ''); return n === 'hala-meble' ? n : /koniec/.test(n) ? 'koniec' : /^(miejski|wezel)/.test(n) ? 'miejski' : n.split('-')[0]; };

class Lista { constructor(max, pola = POLA) { this.d = new Float32Array(max * pola); this.max = max; this.pola = pola; this.ile = 0; this.brak = 0; } dodaj() { if (this.ile >= this.max) { this.brak++; return -1; } return this.ile++ * this.pola; } }

/** Skład z daleka: jedna bryła na cały pociąg w barwach modelu. */
function skladZDaleka() {
  const h = DLUGOSC_SKLADU / 2, b = W.pociag.szerokosc / 2, z0 = 3, z1 = 10, z2 = 18, z3 = W.pociag.wysokosc, P = [], N = [], K = [], I = [];
  const kw = (p, n, k) => { const o = P.length / 3; for (const q of p) { P.push(...q); N.push(...n.map((v) => Math.round(v * 32767)), 0); K.push(...k.map((v) => Math.round(v * 65535))); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const s of [-1, 1]) for (const [a, c, k] of [[z0, z1, [.74, .72, .68, .035]], [z1, z2, [.20, .135, .08, .035]], [z2, z3 - 3, [.80, .785, .745, .035]]]) { const p = [[-h, s * b, a], [h, s * b, a], [h, s * b, c], [-h, s * b, c]]; kw(s < 0 ? p : p.reverse(), [0, s, 0], k); }
  kw([[-h, -b, z3], [h, -b, z3], [h, b, z3], [-h, b, z3]], [0, 0, 1], [.80, .785, .745, .035]); kw([[-h, -1.6, z3 + .5], [h, -1.6, z3 + .5], [h, 1.6, z3 + .5], [-h, 1.6, z3 + .5]], [0, 0, 1], [.9, .95, 1, .85]);
  for (const s of [-1, 1]) { const p = [[s * h, -b, z0], [s * h, b, z0], [s * h, b, z3], [s * h, -b, z3]]; kw(s > 0 ? p : p.reverse(), [s, 0, 0], [.014, .030, .085, 0]); }
  return { pos: new Float32Array(P), nor: new Int16Array(N), kol: new Uint16Array(K), uv: null, idx: new Uint16Array(I), n: P.length / 3, trojkaty: I.length / 3, pudlo: [-h, -b, z0, h, b, z3 + .5] };
}

/** Cały dworzec w najprostszej postaci: jedna siatka w osiach dworca, na łuku ringu, z cieniem Słońca wypieczonym w wierzchołkach. */
function* scal(D, ktora, r, widac) {
  const M = D.moduly.filter((m) => ktora(m.czesc)); let nw = 0, ni = 0; for (const m of M) { nw += ktora(m.czesc).n; ni += ktora(m.czesc).idx.length; }
  const pos = new Float32Array(nw * 3), nor = new Int16Array(nw * 4), kol = new Uint16Array(nw * 4), slon = new Float32Array(nw), waga = new Float32Array(nw), idx = new Uint32Array(ni); let v = 0, k = 0;
  for (const m of M) {
    const g = ktora(m.czesc), b = m.brzeg;
    for (let i = 0; i < g.n; i++) {
      const u = (m.u + b * g.pos[i * 3]) / r, R = r + b * g.pos[i * 3 + 1], o = v + i; pos[o * 3] = R * Math.sin(u); pos[o * 3 + 1] = R * Math.cos(u) - r; pos[o * 3 + 2] = g.pos[i * 3 + 2];
      nor[o * 4] = b * g.nor[i * 4]; nor[o * 4 + 1] = b * g.nor[i * 4 + 1]; nor[o * 4 + 2] = g.nor[i * 4 + 2]; nor[o * 4 + 3] = g.nor[i * 4 + 3];
    }
    kol.set(g.kol, v * 4);
    if (!widac) { for (let t = 0; t < g.idx.length; t++) idx[k++] = v + g.idx[t]; v += g.n; continue; }
    for (let t = 0; t < g.idx.length; t += 3) {      // średnia widoczność Słońca na trójkącie: sześć próbek
      const q = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], P = (e, c) => g.pos[q[e] * 3 + c], n = [0, 1, 2].map((c) => (g.nor[q[0] * 4 + c] + g.nor[q[1] * 4 + c] + g.nor[q[2] * 4 + c]) / 98301); let s = 0;
      for (const [x, y] of [[.33, .33], [.1, .1], [.8, .1], [.1, .8], [.45, .45], [.45, .1]]) { const z = 1 - x - y, p = [0, 1, 2].map((c) => P(0, c) * z + P(1, c) * x + P(2, c) * y + n[c] * 3); s += widac(m, m.u + b * p[0], b * p[1], p[2]); }
      for (const e of q) { slon[v + e] += s / 6; waga[v + e]++; }
      for (let e = 0; e < 3; e++) idx[k++] = v + q[e];
    }
    v += g.n; yield;
  }
  for (let i = 0; i < nw; i++) slon[i] /= Math.max(1, waga[i]);
  return { pos, nor, kol, slon, idx, trojkaty: ni / 3 };
}

/**
 * `tarcza` { x, y } — żywe miejsce Słońca w scenie. `dno` — { zebra: siatki żeber ringu, miejsca: `dno21`, sektor() }, bez niego kanał nie ma dna.
 * `zestaw` — gotowy wynik `wczytajZestawDworca` (testy). `cienie: false` — bez map cienia.
 */
export async function wczytajDworce21({ orbita: o, uklad, slonce, tarcza = null, dno = null, zestaw = null, cienie = true }) {
  const Z = zestaw ?? await wczytajZestawDworca(), czesci = Z.czesci, srodek = uklad.srodekRingu, poczatek = uklad.poczatek ?? { x: 0, y: 0 }, r = o.r, braki = new Set();
  const drzewa = await wczytajDrzewaDworca(Z.drzewa).catch((e) => { console.warn('dworzec21: ' + e.message); return null; });

  // ── Dworce i moduły: miejsca względem środka ringu w podwójnej precyzji ──
  const kulaPudla = (p) => ({ x: (p[0] + p[3]) / 2, y: (p[1] + p[4]) / 2, z: (p[2] + p[5]) / 2, r: Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]) / 2 });
  const modul = (id, x, y, z, kat, reszta) => {
    const c = czesci.get(id); if (!c) { braki.add(id); return null; }
    const K = c.kula ??= kulaPudla(c.poziomy[0].pudlo), ck = Math.cos(kat), sk = Math.sin(kat); return { czesc: c, x, y, z, kat, ck, sk, kx: x + K.x * ck - K.y * sk, ky: y + K.x * sk + K.y * ck, kz: z + K.z, kr: K.r, ekran: 0, tor0: 0, wariant: 1, u: 0, brzeg: 1, ...reszta };
  };
  const dworce = dworce21(o).map((d, nr) => {
    const miejski = d.rodzaj === 'miejski', s = (d.od + d.do) / 2, a = o.kat - s / r, R = r + (miejski ? d.bok : 0), D = { d, nr, s, a, miejski, R, z: miejski ? d.z : 0, polowa: miejski ? 1300 : d.dl / 2, szer: miejski ? 150 : 1500, okres: miejski ? 1000 : 2 * d.pole, x: R * Math.cos(a), y: R * Math.sin(a), moduly: [], pasy: [...pasy21(d), ...pasyWezla21(d, o)], wezly: [], cumy: cumy21(d), mapy: null, baza: null, L: null, odl: Infinity }, ile = { 1: 0, [-1]: 0 };
    for (const b of bryly21(d)) {
      const q = o.kat - b.s / r, hala = b.czesc.startsWith('hala'), ekran = b.czesc.endsWith('sciana-ekran') ? ile[b.brzeg]++ % 4 : 0;
      const m = modul(b.czesc, R * Math.cos(q), R * Math.sin(q), D.z, q - Math.PI / 2 + (b.brzeg < 0 ? Math.PI : 0), { brzeg: b.brzeg, u: b.s - s, bezCienia: /linia/.test(b.czesc), kod: miejski ? 1000 : 0, wariant: b.czesc.endsWith('taras-rotunda') ? 0 : 1, ekran, tor0: Math.max(0, d.tory.findIndex((t) => t.brzeg === b.brzeg && (hala ? t.poziom === 3 : t.poziom === 0))) });
      if (m) D.moduly.push(m);
    }
    for (const b of wezel21(d, o)) { const q = o.kat - b.s / r, m = modul(b.czesc, r * Math.cos(q), r * Math.sin(q), b.z, q + Math.PI / 2, { brzeg: -1, u: b.s - s, kod: 1000, wnetrze: true }); if (m) D.wezly.push(m); }
    for (const p of D.pasy) { const q = o.kat - p.s / r; p.a = q; p.x = R * Math.cos(q); p.y = R * Math.sin(q); p.u = p.s - s; p.wariant = p.rodzaj === 1 && Math.abs(p.xS) > 1 ? 0 : 1; }
    return D;
  });
  if (braki.size) console.warn('dworzec21: w zestawie brakuje części: ' + [...braki].join(', '));

  // ── Uniformy, mapa cienia, plansza ──
  const U = { ...uniformyDworca(), oko: wspolny(new THREE.Vector3(), 'dwOko'), katy: wspolny(new THREE.Vector3(), 'dwKaty') }; U.krzywizna.value = 1 / r;
  const daneCienia = new Float32Array(MAPA.nx * MAPA.ny * WARSTW).fill(-1e9), mapaCienia = new THREE.DataArrayTexture(daneCienia, MAPA.nx, MAPA.ny, WARSTW);
  Object.assign(mapaCienia, { name: 'Dworzec • cień Słońca', format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, needsUpdate: true });
  const tablica = plansza(), vL = [0, 0, 0];

  /** Kierunek ku Słońcu w osiach dworca (wzdłuż, w poprzek, w górę). */
  function kuSloncu(D) {
    const L = tarcza ? przesuniecieSwiatla(tarcza.x - srodek.x - D.x, tarcza.y - srodek.y - D.y, vL) : [slonce.value.x, slonce.value.y, slonce.value.z], n = Math.hypot(L[0], L[1], L[2]) || 1, s = Math.sin(D.a), c = Math.cos(D.a);
    return [(L[0] * s - L[1] * c) / n, (L[0] * c + L[1] * s) / n, L[2] / n];
  }
  /** Mapy obu odmian tarasu dla dworca `D`. Rzucają uproszczone moduły dwóch sąsiednich pól i wieża między nimi. */
  function* licz(D) {
    const L = kuSloncu(D);
    if (D.miejski) { const c = czesci.get('miejski-' + D.d.styl), B = bazaCienia(L, D.okres, [-130, 130, D.z - 40, D.z + 260]), m = yield* rysujCien(c ? [{ g: c.poziomy[1], x: 0, y: 0, z: D.z, c: -1, s: 0 }] : [], B); return { mapy: [m, m], B, L }; }
    const kosmos = D.d.brzegi.includes(1), B = bazaCienia(L, D.okres, [-2210, kosmos ? 8100 : 1700, -2705, -225]), mapy = [];
    for (let w = 0; w < WARSTW; w++) {
      const lista = [], u0 = D.d.od - D.s, P = D.d.styl === 'perla' ? 'perla-' : '', rzuca = (id, u, b) => { const c = czesci.get(id); if (c) lista.push({ g: c.poziomy[1] ?? c.poziomy[0], x: u, y: 0, z: 0, c: b, s: 0 }); };
      for (const b of D.d.brzegi) { rzuca(P + 'wieza', u0, b); for (let k = 0; k < 2; k++) { const u = u0 + (k + .5) * D.d.pole; rzuca(P + 'sciana-' + (k ? 'loggia' : 'ekran'), u, b); if (b > 0) { rzuca('hala', u, b); rzuca('molo', u, b); } else rzuca(P + 'taras-' + (w ? 'ogrody' : 'rotunda'), u, b); } }
      mapy.push(yield* rysujCien(lista, B));
    }
    return { mapy, B, L };
  }
  // AGENT: mapy trzyma tylko dworzec najbliższy oku, w buforze tekstury (jeden dworzec to 16 MB); reszta liczy je, gdy oko się zbliży.
  const doKonca = async (g, co) => { let q = g.next(), n = 0; while (!q.done) { if (++n % co === 0) await oddech(); q = g.next(); } return q.value; };

  // ── Materiały i partie ──
  const wspolneM = { U, slonce, mapaCienia }, M = { bryly: materialDworca({ ...wspolneM, nazwa: 'Dworzec / bryły' }), prog: materialDworca({ ...wspolneM, maska: true, nazwa: 'Dworzec / bryły, próg' }), dal: materialDworca({ ...wspolneM, maska: true, dal: true, nazwa: 'Dworzec / z daleka' }), linie: materialLinii({ U }),
    szyby: materialSzybDworca(wspolneM), tablice: materialTablic({ U, tekstura: tablica.tekstura }), zegary: materialZegarow({ U, slonce, katy: U.katy }), fala: materialFali({ U }), drzewa: drzewa ? materialDrzewDworca({ U, D: drzewa, slonce, mapaCienia }) : null };
  const partie = [], siatki = [], KULA = new THREE.Sphere(new THREE.Vector3(), 1e7);
  function partia(nazwa, geo, mat, max, kolejnosc, { pola = POLA, prefiks = 'dw', trojkaty = 0, ruch = false } = {}) {
    const l = new Lista(max, pola), b = new THREE.InstancedInterleavedBuffer(l.d, pola, 1); for (let k = 0; k < pola / 4; k++) geo.setAttribute(prefiks + k, new THREE.InterleavedBufferAttribute(b, 4, k * 4)); geo.instanceCount = 0; geo.boundingSphere = KULA;
    const mesh = new THREE.Mesh(geo, mat); mesh.name = NAZWA + nazwa; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = kolejnosc; const p = { mesh, l, b, trojkaty, ruch }; partie.push(p); siatki.push(mesh); return p;
  }
  const atrybuty = (g) => (g.atrybuty ??= { position: new THREE.BufferAttribute(g.pos, 3), norm4: new THREE.BufferAttribute(g.nor, 4, true), kolor: new THREE.BufferAttribute(g.kol, 4, true), ...(g.uv ? { uv: new THREE.BufferAttribute(g.uv, 2) } : {}), index: new THREE.BufferAttribute(g.idx, 1) });
  const zSiatki = (g) => { const a = atrybuty(g), q = new THREE.InstancedBufferGeometry(); q.setIndex(a.index); for (const k of Object.keys(a)) if (k !== 'index') q.setAttribute(k, a[k]); return q; };
  const potrzebne = new Set(dworce.flatMap((D) => [...D.moduly, ...D.wezly]).map((m) => m.czesc)), zMiasta = new Set(dworce.flatMap((D) => (D.miejski ? D.moduly : D.wezly)).map((m) => m.czesc)), rusza = new Map(), P_ = PROGI_DWORCA;
  for (const c of potrzebne) {
    const [a, b, z] = c.poziomy, q = c.partie = { l0: partia(c.id, zSiatki(a), M.bryly, 24, 0, a), l0P: partia(c.id + '-P', zSiatki(a), M.prog, 16, .4, a) }; c.prog = P_.blisko[rodzajCzesci(c.id)] ?? 2200; c.odKanalu = /sciana|^(perla-)?(meble|koniec)/.test(c.id); c.zaSciana = /taras|molo|plyta|^hala/.test(c.id); c.sam = !b; c.szybyDaleko = c.id === 'hala' || c.id === 'hala-kladka'; c.daleko = c.id === 'hala-meble' ? P_.dalekoMebli : P_.daleko;
    if (b) { q.l1 = partia(c.id + '-1', zSiatki(b), M.bryly, 40, .1, b); q.l1P = partia(c.id + '-1P', zSiatki(b), M.prog, 24, .42, b); }
    if (z && zMiasta.has(c)) q.l2P = partia(c.id + '-2P', zSiatki(z), M.prog, 24, .44, z);
    if (c.linie) q.linie = partia(c.id + '-linie', zSiatki(c.linie), M.linie, 56, .55, c.linie); if (c.linie2 && zMiasta.has(c)) q.linie2 = partia(c.id + '-2linie', zSiatki(c.linie2), M.linie, 24, .56, c.linie2);
    if (c.szklo) q.szklo = partia(c.id + '-szyby', zSiatki(c.szklo), M.szyby, 40, 0, c.szklo); if (c.tablice) q.tablice = partia(c.id + '-tablice', zSiatki(c.tablice), M.tablice, 48, .05, c.tablice);
  }
  for (const id of ['wagon', 'czlo', 'kolejka-czlo', 'kolejka-srodek', ...STATKI_DWORCA.map((n) => 'statek-' + n)]) { const c = czesci.get(id); if (!c) { braki.add(id); continue; } const max = id === 'wagon' ? [160, 420, 900] : id === 'czlo' ? [48, 96, 200] : [12, 40, 160]; rusza.set(id, c.poziomy.map((g, i) => partia(`${id}-${i}`, zSiatki(g), M.bryly, max[i], .02 + i * .01, { ...g, ruch: true, pola: POLA }))); }
  const linieRuchu = new Map(['wagon', 'czlo', 'kolejka-czlo', 'kolejka-srodek'].map((id) => [id, czesci.get(id)?.linie]).filter(([, g]) => g).map(([id, g]) => [id, partia(id + '-linie', zSiatki(g), M.linie, 900, .56, { trojkaty: g.trojkaty, ruch: true })]));
  const skladG = skladZDaleka(), sklad = partia('skład z daleka', zSiatki(skladG), M.bryly, 160, .06, { trojkaty: skladG.trojkaty, ruch: true }), fala = partia('fala', siatkaFali(), M.fala, 160, 1, { trojkaty: 2, ruch: true }), zegary = partia('wskazówki', siatkaZegara(), M.zegary, 96, .3, { pola: 8, prefiks: 'zg', trojkaty: 2 });
  const partiaDrzew = drzewa ? partia('drzewa', (() => { const q = new THREE.InstancedBufferGeometry(); q.setDrawRange(0, 6 * Math.max(1, ...[...potrzebne].map((c) => c.drzewa?.[1] ?? 0))); return q; })(), M.drzewa, 48, .35, { trojkaty: 2 * drzewaZapas }) : null;
  const ludzie = ludzieDworca(wspolneM); siatki.push(ludzie.daleko, ludzie.blisko, ludzie.cien); const ludzieL = new Lista(ludzie.najwiecej, POLA_LUDZI), ludzieB = new Lista(ludzie.NB, 12); ludzieL.d = ludzie.bufor.array; ludzieB.d = ludzie.buforBlisko.array;

  const plytyDna = dno?.zebra?.length === 3 ? dnoDworca({ ...dno, orbita: o, srodek, poczatek }) : null; if (plytyDna) siatki.push(...plytyDna.siatki);

  // ── Cały dworzec z daleka ──
  const warstwaMapy = (m) => (m.wariant === 0 ? 0 : 1);
  for (const D of dworce) if (!D.miejski) {
    const C = cienie ? await doKonca(licz(D), 6) : null, s = await doKonca(scal(D, (c) => c.poziomy[2], r, (m, u, v, z) => (C ? widacSlonce(C.mapy[warstwaMapy(m)], C.B, u, v, z, 9) : 1)), 40), geo = new THREE.InstancedBufferGeometry(); geo.setIndex(new THREE.BufferAttribute(s.idx, 1)); geo.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); geo.setAttribute('norm4', new THREE.BufferAttribute(s.nor, 4, true)); geo.setAttribute('kolor', new THREE.BufferAttribute(s.kol, 4, true)); geo.setAttribute('slon', new THREE.BufferAttribute(s.slon, 1));
    const p = partia('z daleka:' + D.d.id, geo, M.dal, 1, .5, { trojkaty: s.trojkaty }); p.D = D; p.mesh.position.set(D.x + srodek.x - poczatek.x, D.y + srodek.y - poczatek.y, 0); p.mesh.updateMatrix(); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2500, -1500), D.d.dl / 2 + 8200); p.mesh.frustumCulled = true;
    p.l.d.set([0, 0, 0, D.a - Math.PI / 2, P_.daleko, P_.koniecZasiegu, RODZAJ.budowla + 8 * WARSTW, 1, 0, 0, 0, 0]); p.l.ile = 1; D.dal = p;
    const l = scal(D, (c) => c.linie2, r, null).next().value; if (l.trojkaty) {
      const gl = new THREE.InstancedBufferGeometry(); gl.setIndex(new THREE.BufferAttribute(l.idx, 1)); gl.setAttribute('position', new THREE.BufferAttribute(l.pos, 3)); gl.setAttribute('norm4', new THREE.BufferAttribute(l.nor, 4, true)); gl.setAttribute('kolor', new THREE.BufferAttribute(l.kol, 4, true));
      const q2 = partia('z daleka, linie:' + D.d.id, gl, M.linie, 1, .57, { trojkaty: l.trojkaty }); q2.D = D; q2.mesh.position.copy(p.mesh.position); q2.mesh.updateMatrix(); gl.boundingSphere = geo.boundingSphere; q2.mesh.frustumCulled = true; q2.l.d.set(p.l.d); q2.l.ile = 1; D.dalLinie = q2;
    }
  }

  // ── Stan klatki ──
  const stan = { widoczny: false, rysunki: 0, instancje: 0, trojkaty: 0, brak: 0, najblizszy: null, odleglosc: Infinity, pociagi: 0, ludzie: 0, przebudowy: 0, plansze: 0, braki: [...braki] };
  const E = { x: NaN, y: NaN, z: 0, x0: NaN, y0: NaN, px: NaN, py: NaN, pz: NaN, fx: 0, fy: 0, fz: 0, q: 0, sin: 1, cos: 0, wsz: true };
  let kolo = BLISKO, mapaDla = null, praca = null, ostatniaPlansza = -1, kiedyCien = NaN; const T = { kurs: 0, t: 0 }, S = {}, O = {}, drogi = [0, 0, 0, 0], KATY = [0, 0, 0], TLUMY = [[ludzie.daleko, ludzieL, ludzie.bufor], [ludzie.blisko, ludzieB, ludzie.buforBlisko]];

  const wStozku = (dx, dy, dz, rr) => { if (E.wsz) return true; const w = dx * E.fx + dy * E.fy + dz * E.fz, k2 = dx * dx + dy * dy + dz * dz - w * w; return w * E.sin - Math.sqrt(Math.max(0, k2)) * E.cos > -rr; };
  function wpisz(p, x, y, z, kat, a, b, rodzaj, moc, u, v, w, obrot) { const i = p.l.dodaj(); if (i < 0) return; const d = p.l.d; d[i] = x - E.x0; d[i + 1] = y - E.y0; d[i + 2] = z; d[i + 3] = kat; d[i + 4] = a; d[i + 5] = b; d[i + 6] = rodzaj; d[i + 7] = moc; d[i + 8] = u; d[i + 9] = v; d[i + 10] = w; d[i + 11] = obrot; }

  /** Rekord członu pociągu bez przekazywania liczb przez argumenty: silnik JS pakowałby każdą w osobny obiekt, tysiące na klatkę. */
  const REK = new Float64Array(POLA);
  function wpiszREK(p) { const l = p.l; if (l.ile >= l.max) { l.brak++; return; } const d = l.d, i = l.ile++ * POLA; for (let k = 0; k < POLA; k++) d[i + k] = REK[k]; }
  /** Czego z tego miejsca prawie nie widać: ściany zza dworca, tarasów i mola z dna wyrwy. Taki moduł schodzi na prostszą postać dużo bliżej. */
  const zaPlecami = (c, y, z) => (c.odKanalu ? y > 1545 : c.zaSciana && z < -720 && y < 1420);
  /** Jeden moduł w listach: postacie według odległości najbliższego i najdalszego punktu jego pudła. */
  function dodajModul(m, warstwa) {
    if (!wStozku(m.kx - E.x, m.ky - E.y, m.kz - E.z, m.kr + ZAPAS)) return; const c = m.czesc, p = c.partie, q = E.q, B = c.poziomy[0].pudlo, dx = E.x - m.x, dy = E.y - m.y, lx = dx * m.ck + dy * m.sk, ly = dy * m.ck - dx * m.sk, lz = E.z - m.z;
    let a2 = 0, b2 = 0; for (let k = 0; k < 3; k++) { const v = k === 0 ? lx : k === 1 ? ly : lz, lo = B[k], hi = B[k + 3], d = v < lo ? lo - v : v > hi ? v - hi : 0, e = Math.max(Math.abs(v - lo), Math.abs(v - hi)); a2 += d * d; b2 += e * e; }
    const dMin = Math.max(0, Math.sqrt(a2) - ZAPAS), dMax = Math.sqrt(b2) + ZAPAS, bl = c.prog * q * (zaPlecami(c, ly, lz) ? .3 : 1), da = c.daleko * q, rodz = RODZAJ.budowla + 8 * (m.wnetrze ? WNETRZE : warstwa), pas = 1 + PAS, obrot = m.brzeg < 0 ? Math.PI : 0;
    const w = (co, a, b, moc = 1) => wpisz(co, m.x, m.y, m.z, m.kat, a, b, rodz, moc, m.u, 0, m.z, obrot);
    if (dMin < bl * pas) w(dMax > bl * (2 - pas) ? p.l0P : p.l0, 0, bl);
    if (p.l1 && dMax > bl * (2 - pas) && dMin < da * pas) w(dMin < bl * pas || dMax > da * (2 - pas) ? p.l1P : p.l1, bl, da);
    if (p.l2P && dMax > da * (2 - pas) && dMin < P_.dalekoMiasta * q) w(p.l2P, da, P_.dalekoMiasta * q);
    if (p.linie && dMin < da * pas) w(p.linie, 0, da); if (p.linie2 && dMax > da * (2 - pas) && dMin < P_.dalekoMiasta * q) w(p.linie2, da, P_.dalekoMiasta * q);
    const sz = c.szybyDaleko ? da * 1.06 : bl * 1.08; if (p.szklo && dMin < sz) w(p.szklo, 0, sz);
    if (p.tablice && dMin < P_.tablice * q) w(p.tablice, 0, 1e9, kodTablic(m.ekran, m.tor0) + m.kod);
    if (partiaDrzew && c.drzewa && dMin < P_.drzewa * q) { const pr = Math.min(P_.drzewa, c.prog) * q; wpisz(partiaDrzew, m.x, m.y, m.z, m.kat, c.drzewa[0], c.drzewa[1], m.wnetrze ? WNETRZE : warstwa, pr, m.u, 0, m.z, obrot); }
    if (c.zegary.length && dMin < P_.zegary * q) for (const z of c.zegary) { const i = zegary.l.dodaj(); if (i < 0) break; const d = zegary.l.d, x = m.x + z.x * m.ck - z.y * m.sk, y = m.y + z.x * m.sk + z.y * m.ck, a = m.kat + z.kat; d[i] = x - E.x0; d[i + 1] = y - E.y0; d[i + 2] = m.z + z.z; d[i + 3] = z.r; d[i + 4] = Math.cos(a); d[i + 5] = Math.sin(a); d[i + 6] = Math.sin(a); d[i + 7] = -Math.cos(a); }
  }
  function budujStale() {
    for (const p of partie) if (!p.ruch && !p.D) { p.l.ile = p.l.brak = 0; p.nowe = true; } const zas = (P_.daleko * 1.1 + 1000) * E.q;
    for (const D of dworce) if (D.odl < (D.miejski ? P_.dalekoMiasta * E.q : Math.max(zas, P_.zegary * E.q))) for (const m of D.moduly) dodajModul(m, D === mapaDla && !m.bezCienia ? warstwaMapy(m) : WARSTW);
    // perony w nawie widać tylko z tunelu szybkiego toru, spod dna kanału
    if (E.z < -2700) for (const D of dworce) if (D.odl < 12000) for (const m of D.wezly) dodajModul(m, WNETRZE);
    stan.przebudowy++;
  }

  // Wywołania zwrotne ruchu powstają raz: w klatce nie ma nowych obiektów. Dworzec bieżącego wywołania czeka w `J`.
  const J = { D: null, w: WARSTW, kat: 0, ck: 1, sk: 0 }, wag = rusza.get('wagon'), cz = rusza.get('czlo'), liWag = linieRuchu.get('wagon'), liCz = linieRuchu.get('czlo');
  const jedenSklad = (tor, k, s, v) => {
      const { D, w } = J, q = E.q, g = W.pociag, pr = P_.wagon;
      const R = r + tor.bok, a = o.kat - s / r, z = tor.z + Z_POCIAGU, x = R * Math.cos(a), y = R * Math.sin(a), dx = x - E.x, dy = y - E.y, dz = z - E.z, odl = Math.sqrt(dx * dx + dy * dy + dz * dz); if (odl > P_.sklad * q || !wStozku(dx, dy, dz, DLUGOSC_SKLADU / 2 + 20)) return; stan.pociagi++;
      const zasieg = tor.poziom >= 3 ? 60 : 0, od = D.d.od - zasieg, kon = D.d.do + zasieg, kat = a - Math.PI / 2;
      if (odl < P_.fala * q && s > od && s < kon) { wpisz(fala, x, y, tor.z, kat, DLUGOSC_SKLADU / 2 + 30, 15, .30 + .70 * Math.abs(v) / JAZDA.v, tor.kier, Math.max(od - s, -DLUGOSC_SKLADU), Math.min(kon - s, DLUGOSC_SKLADU), 0, 0); }
      if (odl > pr[2] * q) { if (s > od && s < kon) wpisz(sklad, x, y, z, kat, 0, 1e9, RODZAJ.pociag + 8 * w, 1, s - D.s, tor.bok, z, 0); return; }
      for (let i = -1; i <= g.wagonow; i++) {
        const czolo = i < 0 || i === g.wagonow, off = i < 0 ? -(g.wagonow * g.wagon + g.czlo) / 2 : i === g.wagonow ? (g.wagonow * g.wagon + g.czlo) / 2 : (i + .5 - g.wagonow / 2) * g.wagon, sw = s + off; if (sw < od || sw > kon) continue;
        const b = o.kat - sw / r, X = R * Math.cos(b), Y = R * Math.sin(b), ex = X - E.x, ey = Y - E.y, dd = Math.sqrt(ex * ex + ey * ey + dz * dz); if (!wStozku(ex, ey, dz, 62)) continue;
        const n = dd < pr[0] * q ? 0 : dd < pr[1] * q ? 1 : 2, obrot = i < 0 ? Math.PI : 0; REK[0] = X - E.x0; REK[1] = Y - E.y0; REK[2] = z; REK[3] = b - Math.PI / 2 + obrot; REK[4] = 0; REK[5] = 1e9; REK[6] = RODZAJ.pociag + 8 * w; REK[7] = 1; REK[8] = sw - D.s; REK[9] = tor.bok; REK[10] = z; REK[11] = obrot; wpiszREK(czolo ? cz[n] : wag[n]); const li = czolo ? liCz : liWag; if (li) wpiszREK(li);
      }
  };
  function budujPociagi(D, czas) { if (!wag || !cz) return; J.D = D; J.w = D === mapaDla ? 1 : WARSTW; pociagi21(D.d, czas, jedenSklad); }
  const KP = {}, kCzl = rusza.get('kolejka-czlo'), kSr = rusza.get('kolejka-srodek'), kLiCzl = linieRuchu.get('kolejka-czlo'), kLiSr = linieRuchu.get('kolejka-srodek');
  /** Kolejka dworca miejskiego: człony siedzą na torze środkami, na rampach pochylają się razem z nim. */
  const jednaKolejka = (nr, T, k, d) => {
      const { D, kat, ck, sk } = J, q = E.q, pr = P_.kolejka, n = KOLEJKA.czlonow;
      stan.pociagi++;
      for (let i = 0; i < n; i++) {
        punktKolejki(T, d + (i - (n - 1) / 2) * KOLEJKA.czlon, KP); if (KP.z < KOLEJKA.znika) continue; const X = -KP.x, x = D.x + X * ck - KP.g * sk, y = D.y + X * sk + KP.g * ck, z = D.z + KP.z, dx = x - E.x, dy = y - E.y, dz = z - E.z, odl = Math.sqrt(dx * dx + dy * dy + dz * dz); if (odl > pr[2] * q || !wStozku(dx, dy, dz, 20)) continue;
        const tyl = i === 0, a = kat + Math.atan2(KP.kg, -KP.kx) + (tyl ? Math.PI : 0); const kraniec = tyl || i === n - 1, wz = Math.asin(KP.kz) * (tyl ? -1 : 1), li = kraniec ? kLiCzl : kLiSr; wpisz((kraniec ? kCzl : kSr)[odl < pr[0] * q ? 0 : odl < pr[1] * q ? 1 : 2], x, y, z, a, 0, 1e9, RODZAJ.pociag + 8 * NACHYLENIE, 1, wz, 0, 0, 0); if (li) wpisz(li, x, y, z, a, 0, 1e9, RODZAJ.pociag + 8 * NACHYLENIE, 1, wz, 0, 0, 0);
      }
  };
  function budujKolejke(D, czas) { if (!kCzl || !kSr) return; J.D = D; J.kat = D.a + Math.PI / 2; J.ck = Math.cos(J.kat); J.sk = Math.sin(J.kat); skladyKolejki(czas, jednaKolejka); }
  for (const D of dworce) for (const c of D.cumy) { c.partie = rusza.get('statek-' + c.rodzaj); c.pudlo = czesci.get('statek-' + c.rodzaj)?.poziomy[0].pudlo; }
  /** Ruch ringu (`ruchRingu21.js`), gdy rdzeń liczy zderzenia: statek uderzony przez okręt znika z tej wizyty. */
  const ruch = { statki: null };
  function budujStatki(D, czas) {
    const q = E.q; for (let i = 0; i < D.cumy.length; i++) {
      const c = D.cumy[i], p = c.partie; if (!p) continue; statek21(c, czas, S); if (!S.jest || ruch.statki !== null && ruch.statki.brak(kluczRuchu(LINIA_RUCHU.DWORZEC, dworce.indexOf(D), S.obieg * 256 + c.nr))) continue; const a = o.kat - S.s / r, R = r + S.bok, g = c.pudlo, x = R * Math.cos(a), y = R * Math.sin(a), z = S.z - g[2], dx = x - E.x, dy = y - E.y, dz = z - E.z, odl = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (odl > (c.rodzaj === 'kurier' ? P_.kurier : P_.statki) * q || !wStozku(dx, dy, dz, (g[3] - g[0]) / 2)) continue; wpisz(p[odl < P_.statek[0] * q ? 0 : odl < P_.statek[1] * q ? 1 : 2], x, y, z, a - Math.PI / 2 + S.kurs, 0, 1e9, RODZAJ.statek + 8 * WARSTW, 1, S.s - D.s, S.bok, z, S.kurs);
    }
  }
  /** Pasy posadzki przy oku i pełne sylwetki na ostatnich metrach. */
  function budujLudzi(D, czas, wiersz) {
    ludzieB.pelna = ludzieB.brak > 0; ludzieB.zostalo = 1 - ludzieB.ile / ludzie.NB; ludzieL.ile = ludzieL.brak = ludzieB.ile = ludzieB.brak = 0; drogi21(czas, drogi); ludzie.drogi.value.fromArray(drogi); ludzie.oko.value.copy(U.oko.value); ludzie.wiersz.value = wiersz;
    // Pełne sylwetki stoją tak daleko, na ile wystarcza listy: w gęstym tłumie koło się zwęża, a dalej od razu stoją obrazki, więc nikt nie znika.
    if (ludzieB.pelna) kolo = Math.max(20, kolo * .78); else if (ludzieB.zostalo > .3 && kolo < BLISKO) kolo = Math.min(BLISKO, kolo * 1.04); ludzie.promien.value = kolo; const zas = Math.min(2200, ZASIEG_LUDZI * E.q), wm = D === mapaDla, kolo2 = kolo * kolo;
    for (let nr = 0; nr < D.pasy.length; nr++) {
      const p = D.pasy[nr], dx = E.x - p.x, dy = E.y - p.y, ca = Math.sin(p.a) * p.brzeg, sa = -Math.cos(p.a) * p.brzeg, lx = dx * ca + dy * sa, ly = dy * ca - dx * sa, y0 = Math.min(p.yA, p.yB), y1 = Math.max(p.yA, p.yB), ex = Math.max(0, Math.abs(lx) - POLE_X / 2), ey = ly < y0 ? y0 - ly : ly > y1 ? ly - y1 : 0, ez = Math.max(0, p.z - E.z, E.z - p.z - (p.rodzaj === 1 ? 281 : 0)), odl = Math.sqrt(ex * ex + ey * ey + ez * ez); if (odl > zas) continue;
      const sr = (y0 + y1) / 2, px = p.x - sa * sr - E.x, py = p.y + ca * sr - E.y; if (!wStozku(px, py, p.z - E.z, 640)) continue;
      const i = ludzieL.dodaj(), d = ludzieL.d; if (i < 0) break; let tau = -1000; if (p.tor >= 0) { kursPrzyPeronie(p.tor, czas, T); tau = T.t <= JAZDA.postoj ? T.t : T.t - JAZDA.odstep; }
      const kat = Math.atan2(sa, ca), wr = wm ? p.wariant : WARSTW; d[i] = p.x - E.x0; d[i + 1] = p.y - E.y0; d[i + 2] = p.z; d[i + 3] = kat; d[i + 4] = p.yA; d[i + 5] = p.yB; d[i + 6] = tau; d[i + 7] = p.gestosc; d[i + 8] = p.rodzaj; d[i + 9] = p.xS; d[i + 10] = p.xP; d[i + 11] = zas; d[i + 12] = p.lampa; d[i + 13] = p.slonce; d[i + 14] = p.u; d[i + 15] = p.brzeg * (wr + 1);
      if (odl > kolo) continue;
      const pas = p, A = ludzie.osoby, oz = E.z - .9; p.tau = tau; p.odstep = JAZDA.odstep; p.postoj = JAZDA.postoj;
      for (let k = 0; k < OSOB * p.gestosc; k++) {
        osoba21(A, k, pas, drogi, O); if (!O.jest) continue; const wx = O.x * ca - O.y * sa + p.x, wy = O.x * sa + O.y * ca + p.y, wz = p.z + O.z, a = wx - E.x, b = wy - E.y, c = wz - oz; if (a * a + b * b + c * c > kolo2) continue;
        const j = ludzieB.dodaj(); if (j < 0) break; const B = ludzieB.d, l1 = A[k * 4 + 2], l2 = A[k * 4 + 3], sl = p.slonce && wm && D.mapy ? p.slonce * widacSlonce(D.mapy[wr], D.baza, p.u + O.x * p.brzeg, O.y * p.brzeg, wz + 1.4) : p.slonce;
        B[j] = wx - E.x0; B[j + 1] = wy - E.y0; B[j + 2] = wz; B[j + 3] = kat + O.kat; B[j + 4] = fr((O.x + O.y) * .62 + l1 * 9) * 2 * Math.PI; B[j + 5] = O.idzie; B[j + 6] = (fr(l2 * 17.31) * .16 + .93) * TLUM.wzrost; B[j + 7] = 0; B[j + 8] = fr(l1 * 37.7); B[j + 9] = fr(l2 * 5.3); B[j + 10] = sl; B[j + 11] = p.lampa;
      }
    }
  }

  /** Mapa cienia należy do najbliższego dworca. Zmiana dworca i zmiana kierunku Słońca liczą ją porcjami, na końcu idzie jedna wysyłka. */
  function wyslijCien(D, { mapy, B, L }) {
    if (mapaDla) mapaDla.mapy = null; const n = MAPA.nx * MAPA.ny; for (let i = 0; i < WARSTW; i++) { daneCienia.set(mapy[i], i * n); wpiszBaze(U, i, B); }
    D.mapy = mapy.map((_, i) => daneCienia.subarray(i * n, (i + 1) * n)); D.baza = B; D.L = L; mapaCienia.needsUpdate = true; U.jestCien.value = 1; mapaDla = D; E.px = NaN;
  }
  function pilnujCienia(D, czas) {
    if (!cienie || !D) return; if (praca && praca.D !== D) praca = null; if (!praca && mapaDla !== D) praca = { D, g: licz(D) };
    if (praca) { const ms = mapaDla === D ? 1.2 : D.odl < 9000 ? 6 : 2, t0 = performance.now(); let q; do q = praca.g.next(); while (!q.done && performance.now() - t0 < ms); if (q.done) { praca = null; wyslijCien(D, q.value); } return; }      // po skoku pod sam dworzec szybciej, żeby cień nie wchodził na oczach
    const nr = Math.floor(czas * 2); if (nr === kiedyCien) return; kiedyCien = nr;      // kierunek Słońca wystarczy sprawdzić dwa razy na sekundę
    const L = kuSloncu(D); if (L[0] * D.L[0] + L[1] * D.L[1] + L[2] * D.L[2] < .99995) praca = { D, g: licz(D) };
  }

  /** `oko` — kamera w scenie, `cam` — { przod: [x, y, z], fov, aspect, wiersze }; bez niego bez odsiewu kadrem. */
  function pozycja(oko, czas, gotowe, cam = null) {
    E.x = oko.x - srodek.x; E.y = oko.y - srodek.y; E.z = oko.z; stan.rysunki = stan.instancje = stan.trojkaty = stan.brak = stan.pociagi = stan.ludzie = 0;
    const re = Math.sqrt(E.x * E.x + E.y * E.y), sO = (o.kat - Math.atan2(E.y, E.x)) * r; let naj = null;
    for (const D of dworce) { const ds = sO - D.s, ds2 = ds - o.obwod * Math.round(ds / o.obwod), poza = Math.max(0, Math.abs(ds2) - D.polowa), bok = Math.max(0, Math.abs(re - D.R) - D.szer), dz = E.z - D.z; D.odl = Math.sqrt(poza * poza + bok * bok + dz * dz * (D.miejski ? 1 : .5)); if (!naj || D.odl < naj.odl) naj = D; }
    stan.najblizszy = naj?.d.id ?? null; stan.odleglosc = naj?.odl ?? Infinity; const wiersze = Math.min(1600, Math.max(900, cam?.wiersze || 1080)), tg = Math.tan((cam?.fov || 50) * Math.PI / 360); E.q = wiersze / 1080 * Math.tan(Math.PI * 25 / 180) / tg;
    const blisko = stan.widoczny = gotowe && stan.odleglosc < P_.koniecZasiegu * 1.2;
    if (!blisko) { for (const m of siatki) m.visible = false; return; }
    if (cam?.przod) { const [a, b, c] = cam.przod, pol = Math.atan(tg * Math.sqrt(1 + (cam.aspect || 1.78) ** 2)) + .06; E.wsz = pol > 1.5; E.sin = Math.sin(pol); E.cos = Math.cos(pol); E.fx = a; E.fy = b; E.fz = c; } else E.wsz = true;
    pilnujCienia(naj, czas);
    // Wspólny początek siatek idzie za okiem skokami: liczby na karcie zostają małe, a listy stałe nie zmieniają się co klatkę.
    if (!(Math.abs(E.x - E.x0) + Math.abs(E.y - E.y0) < 4000)) { E.x0 = Math.round(E.x); E.y0 = Math.round(E.y); E.px = NaN; for (const m of siatki) { if (plytyDna?.siatki.includes(m) || dworce.some((D) => D.dal?.mesh === m || D.dalLinie?.mesh === m)) continue; m.position.set(E.x0 + srodek.x - poczatek.x, E.y0 + srodek.y - poczatek.y, 0); m.updateMatrix(); if (m.parent) m.updateMatrixWorld(); } }
    if (plytyDna) { plytyDna.ustaw(E.x0, E.y0, dno.sektor?.() ?? Math.round(sO / o.krok)); plytyDna.pokaz(true); }
    U.oko.value.set(E.x - E.x0, E.y - E.y0, E.z); U.czas.value = czas % 3600; U.piksel.value = 2 * tg / wiersze; katyZegarow(U.katy.value, czas, KATY);
    const ruszyl = !((E.x - E.px) ** 2 + (E.y - E.py) ** 2 + (E.z - E.pz) ** 2 < KROK_OKA * KROK_OKA), obrocil = !E.wsz && !(E.fx * E.lx + E.fy * E.ly + E.fz * E.lz > KROK_KATA);
    if (ruszyl || obrocil || Math.abs(E.q - E.lq) > .01) { E.px = E.x; E.py = E.y; E.pz = E.z; E.lx = E.fx; E.ly = E.fy; E.lz = E.fz; E.lq = E.q; budujStale(); }
    // zwykłe pętle z licznikiem: `for…of` robi obiekt na każdy krok, a kroków są tu setki na klatkę
    for (let i = 0; i < partie.length; i++) { const p = partie[i]; if (p.ruch) { p.l.ile = p.l.brak = 0; p.nowe = true; } }
    for (const D of dworce) if (D.odl < P_.sklad * E.q) { if (D.miejski) budujKolejke(D, czas); else { budujPociagi(D, czas); budujStatki(D, czas); } }
    if (naj.odl < 4000) budujLudzi(naj, czas, 2 * tg / wiersze); else ludzieL.ile = ludzieB.ile = 0;
    if (naj.odl < P_.tablice * 1.5 * E.q) { const nr = Math.floor(czas / OKRES_TABLIC); if (nr !== ostatniaPlansza) { ostatniaPlansza = nr; if (tablica.odswiez(naj.d, nr * OKRES_TABLIC)) stan.plansze++; } }
    for (let i = 0; i < partie.length; i++) {
      const p = partie[i];
      if (p.D) { const l = p.l.d, a = P_.daleko * E.q; p.mesh.geometry.instanceCount = 1; p.mesh.visible = p.D.odl < P_.koniecZasiegu * 1.05 && p.D.odl + p.D.d.dl + 9000 > a; if (Math.abs(l[4] - a) > 1 || !p.nadane) { l[4] = a; p.nadane = true; zbierzZakres(p.b, 0, POLA); } if (p.mesh.visible) { stan.rysunki++; stan.trojkaty += p.trojkaty; } continue; }
      const n = p.l.ile; p.mesh.visible = n > 0; p.mesh.geometry.instanceCount = n; stan.brak += p.l.brak; if (!n) continue; if (p.nowe) { zbierzZakres(p.b, 0, n * p.l.pola); p.nowe = false; } stan.rysunki++; stan.instancje += n; stan.trojkaty += n * p.trojkaty;
    }
    for (const [m, l, b] of TLUMY) { m.visible = l.ile > 0; m.geometry.instanceCount = l.ile; if (l.ile) { zbierzZakres(b, 0, l.ile * l.pola); stan.rysunki++; } }
    ludzie.cien.visible = ludzieL.ile > 0; ludzie.cien.geometry.instanceCount = ludzieL.ile; stan.ludzie = ludzieL.ile;
  }

  return { siatki, pozycja, stan, ruch, dworce, dno: plytyDna, uniformy: U, materialy: M, listy: { partie, ludzieL, ludzieB }, zestaw: Z,
    /** Kopie siatek, które są na karcie (`src/gra/pamiec.js`). W biegu procesor czyta tylko pozycje i indeksy modeli rzucających cień (`licz`: średni, bez niego pełny). */
    oddajKopie(renderer, wyslij = false) {
      let n = 0; for (const c of czesci.values()) { const rzuca = c.poziomy[1] ?? c.poziomy[0]; for (const g of new Set([...c.poziomy, c.linie, c.linie2, c.szklo, c.tablice])) n += zwolnijCzesc(renderer, g, g === rzuca ? ['pos', 'idx'] : [], wyslij); }
      for (const D of dworce) for (const p of [D.dal, D.dalLinie]) if (p) { if (wyslij) wyslijGeometrie(renderer, p.mesh.geometry); n += zwolnijSiatke(renderer, p.mesh, ['dw0', 'dw1', 'dw2']); } return n;
    },
    dispose() { plytyDna?.dispose(); for (const m of siatki) m.geometry.dispose(); for (const m of Object.values(M)) m?.dispose(); mapaCienia.dispose(); tablica.tekstura.dispose(); drzewa?.barwa.dispose(); drzewa?.ksztalt.dispose(); } };
}
