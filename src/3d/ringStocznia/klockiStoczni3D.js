// src/3d/ringStocznia/klockiStoczni3D.js
//
// OBRAZ STOCZNI ORBITALNEJ PRZY RINGU ZIEMI — MAKIETA Z KLOCKÓW (próba układu w nowej grze, 2026-12-14). Układ (lista
// prostopadłościanów: środek, połowy wymiarów, obrót wokół Z, rola, ruch) liczy CZYSTY moduł
// `src/game/ringStocznia/ukladStoczni.js`; tutaj tylko obraz z gotowej listy podanej jako dane (moduł nie czyta stanu gry,
// okna ani DOM — klejem jest `src/gra/stocznia/modul.js`).
//
// DWIE PARTIE + odpinany dach i ruch po zakrętach w C (Mesh z InstancedBufferGeometry — nie InstancedMesh, pułapka 24 reguły `webgpu-tsl`; jeden przepleciony bufor
// instancji, 16 floatów):
//   - BRYŁY (warstwa 0, pass gry, nieprzezroczyste, zapis głębi — okręty zasłaniają się z nimi prawdziwą głębią): barwa wg
//     roli (5 odcieni szarości + kilka akcentów), proste cieniowanie od Słońca jak bryły belek okrętów (Lambert z kierunku
//     DO słońca — wspólny Vector3 strony `SwiatOkretow3D.kierunekSlonca` — plus otoczenie), ciemniejsze krawędzie i siatka
//     płyt co 250 j. (gaśnie z odległością — śladem piksela), emitery (światła, ramki, znaczniki) HDR > 1 pod bloom;
//   - POLA SIŁOWE (warstwa 0, przezroczyste addytywne, bez zapisu głębi): niebieska tafla z siatką — przez pole widać wnętrze
//     hali i okręt w środku.
// Bryła o rzucie TRAPEZU (bastiony układu B — `ksztalt: 'trapez'`, zwężenie i przesunięcie krawędzi w atrybucie instancji)
// to ten sam sześcian ścieśniony w wierzchołkach (prawdziwy skos, normalne boków z kształtu), nie schodki z pudełek.
// W C pojazdy po zamkniętym torze mają własny mały bufor dynamiczny. W A/A2/B ruch liczy shader (tor po łuku z uniformu czasu — zero pracy CPU na klatkę poza jednym
// uniformem); czas obrazu z `Core3D.frameNowMs()` (zasada przekrojowa: animacja renderu — czas klatki).
// DUŻE LICZBY: `mesh.position` = początek łuku w scenie (miliony j., three składa modelViewMatrix w double), instancje —
// względem niego (float32, kilkanaście tys. j.).
// Rozgrzewka: wpis `Core3D.warmup` (kamera perspektywy), siatki ukryte do końca wpisu — 0 pipeline'ów w klatce.
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, length, uniform, vec2, vec3, vec4, float, sign, cos, sin, floor, max, min, abs, dot, normalize, normalGeometry,
  positionGeometry, varyingProperty, step, mix, fract, fwidth, clamp, smoothstep
} from 'three/tsl';
import { Core3D } from '../core3d.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { siatkiPortowC } from './portyC.js';
import { GlebiaStoczni } from './glebiaStoczni.js';
import { sloncePunktu, swiatloPortu, ustawSwiatloKanalu } from '../swiatloKanalu.js';
import { poleRingu } from './poleSwiatla21.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { lukRuchu21 } from './lukTN.js';
import { ustawOdbiciaRingu } from './swiatloRingu.js';

export const STRIDE_STOCZNI = 16;

/** Barwy ról (liniowe) i emisja (0 — powierzchnia cieniowana; > 1 — emiter HDR pod bloom). */
export const BARWY_STOCZNI = Object.freeze({
  hala: [[0.15, 0.155, 0.165], 0],
  dach: [[0.2, 0.205, 0.215], 0],
  podloga: [[0.1, 0.1, 0.105], 0],
  maszyny: [[0.25, 0.25, 0.245], 0],
  poklad: [[0.105, 0.11, 0.115], 0],
  plyta: [[0.2, 0.2, 0.19], 0],
  pasy: [[0.55, 0.38, 0.05], 0],
  dnoDoku: [[0.06, 0.062, 0.066], 0],
  okret: [[0.4, 0.41, 0.43], 0],
  okretNadbudowa: [[0.46, 0.46, 0.47], 0],
  ramie: [[0.26, 0.24, 0.17], 0],
  portal: [[0.24, 0.23, 0.2], 0],
  droga: [[0.06, 0.062, 0.065], 0],
  dnoWawozu: [[0.055, 0.058, 0.064], 0],
  kregoslup: [[0.19, 0.19, 0.2], 0],
  rura: [[0.32, 0.29, 0.25], 0],
  most: [[0.22, 0.22, 0.225], 0],
  scianaZew: [[0.16, 0.165, 0.17], 0],
  maszynownia: [[0.24, 0.24, 0.235], 0],
  wieza: [[0.26, 0.265, 0.275], 0],
  ruch: [[0.5, 0.5, 0.48], 0],
  // układ B: zakłady przy ringu, nabrzeża, bastiony, warstwa obronna
  fabryka: [[0.17, 0.165, 0.16], 0],
  huta: [[0.2, 0.15, 0.12], 0],
  magazyn: [[0.19, 0.19, 0.17], 0],
  pirs: [[0.24, 0.22, 0.18], 0],
  pacholek: [[0.08, 0.08, 0.08], 0],
  bastion: [[0.15, 0.155, 0.165], 0],
  dachBastionu: [[0.21, 0.215, 0.225], 0],
  dzialo: [[0.13, 0.135, 0.14], 0],
  lufa: [[0.08, 0.08, 0.085], 0],
  radar: [[0.28, 0.28, 0.29], 0],
  pancerzC: [[0.105, 0.133, 0.176], 0],
  metalC: [[0.25, 0.285, 0.32], 0],
  pomostC: [[0.23, 0.245, 0.26], 0],
  plytaC: [[0.16, 0.19, 0.22], 0],
  glebiaC: [[0.018, 0.024, 0.036], 0],
  miedzC: [[0.93, 0.31, 0.043], 0.51],
  lampkaC: [[1.0, 0.59, 0.19], 0.74],
  nawigacjaC: [[0.17, 0.54, 1.0], 0.72],
  ramaC: [[0.36, 0.39, 0.42], 0],
  szynaC: [[0.046, 0.061, 0.082], 0],
  dzwigC: [[0.67, 0.31, 0.055], 0],
  ladunekC: [[0.44, 0.13, 0.06], 0],
  turkusC: [[0.05, 0.66, 1.0], 1.15],
  bursztynC: [[1.0, 0.4, 0.04], 1.15],
  bielC: [[0.78, 0.9, 1.0], 0.92],
  oknoC: [[1.0, 0.72, 0.32], 0.55],
  piecC: [[1.0, 0.19, 0.01], 0.85],
  czerwienC: [[1.0, 0.04, 0.01], 2.2],
  // emitery (HDR)
  ramka: [[1.0, 0.1, 0.06], 3.0],
  emiter: [[0.3, 0.7, 1.0], 2.6],
  swiatlo: [[1.0, 0.88, 0.6], 3.5],
  swiatloProg: [[1.0, 0.35, 0.12], 3.5],
  swiatloHali: [[0.8, 0.9, 1.0], 2.2],
  znakDrogi: [[0.9, 0.9, 0.85], 1.3],
  znakPasa: [[1.0, 0.6, 0.15], 1.3],          // przygaszone o połowę (uwaga po oblocie 2026-12-14: „za jaskrawe”)
  swiatloPirsu: [[1.0, 0.55, 0.08], 3.2],     // nabrzeża dostaw (B) — bursztyn
  swiatloBramy: [[0.9, 0.95, 1.0], 3.2],      // krawędzie bram między bastionami (B)
  okna: [[1.0, 0.82, 0.5], 2.4],
  ruchSwiatlo: [[0.45, 0.75, 1.0], 4.0],
  pole: [[0.2, 0.55, 1.0], 1]
});
const SZARY = [[0.2, 0.2, 0.2], 0];

/**
 * Dane instancji (Float32Array, `STRIDE_STOCZNI` na bryłę) z listy układu — czyste (test w Node).
 * a0 (x, y, z, yaw) — środek względem `poczatek` i obrót; dla ruchomych: (a wzdłuż toru, 0, z, 0)
 * a1 (sx, sy, sz, emisja) — połowy wymiarów
 * a2 (r, g, b, faza)
 * a3 (R toru, theta0, omega, span) — ruchome; bryły stojące (span 0): (zwężenie k, przesunięcie p, spadek, 0) rzutu trapezu
 *    (`ksztalt: 'trapez'` układu — krawędź lokalnego −y: pół szerokości sx, środek −p/2; krawędź +y: k·sx, +p/2; prostopadłościan k = 1, p = 0)
 */
export function daneInstancji(bryly, ruchome, poczatek, filtr = () => true) {
  const lista = bryly.filter(filtr), lr = ruchome.filter(filtr);
  const d = new Float32Array((lista.length + lr.length) * STRIDE_STOCZNI);
  let o = 0;
  const kolor = (rola) => BARWY_STOCZNI[rola] || SZARY;
  for (const b of lista) {
    const [c, e] = kolor(b.rola);
    const tr = b.ksztalt === 'trapez';
    d.set([b.x - poczatek.x, b.y - poczatek.y, b.z, b.yaw, b.sx, b.sy, b.sz, e, c[0], c[1], c[2], 0, tr ? b.zwezenie : 1, tr ? b.przesuniecie : 0, b.spadek || 0, 0], o);
    o += STRIDE_STOCZNI;
  }
  for (const r of lr) {
    const [c, e] = kolor(r.rola);
    // Pas C korzysta z pozy aktualizowanej w buforze. Dla shadera jest zwykłą bryłą.
    if (r.pas != null) d.set([0, 0, r.z, 0, r.sx, r.sy, r.sz, e, c[0], c[1], c[2], 0, 1, 0, 0, 0], o);
    else d.set([r.a || 0, 0, r.z, 0, r.sx, r.sy, r.sz, e, c[0], c[1], c[2], r.faza, r.R, r.theta0, r.omega, r.span], o);
    o += STRIDE_STOCZNI;
  }
  return { data: d, count: lista.length + lr.length };
}

// Próbki są względem początku stacji. Dystans po torze zamiast kąta daje równy ruch na łukach i prostej.
// Kadłub, nadbudówka i dysza lecą razem, więc wystarcza jedno wyszukanie na pojazd.
export function ustawRuchDrogi(dane, ruchome, droga, czas) {
  if (droga.pula) return ustawRuchOrbity(dane, ruchome, droga, czas);
  const { tor, dlugosc } = droga;
  let x, y, z, ux, uy, yaw;
  for (let i = 0, o = 0; i < ruchome.length; i++, o += STRIDE_STOCZNI) {
    const r = ruchome[i];
    if (i === 0 || r.faza !== ruchome[i - 1].faza || r.omega !== ruchome[i - 1].omega) {
      const dt = r.faza + czas * r.omega, d = dt - Math.floor(dt / dlugosc) * dlugosc;
      let a = 0, b = tor.length - 1;
      while (b - a > 1) {
        const j = (a + b) >> 1;
        if (tor[j].d <= d) a = j; else b = j;
      }
      const p = tor[a], q = tor[b], t = (d - p.d) / (q.d - p.d);
      ux = p.ux + t * (q.ux - p.ux);
      uy = p.uy + t * (q.uy - p.uy);
      const k = 1 / Math.sqrt(ux * ux + uy * uy);
      ux *= k; uy *= k;
      yaw = Math.atan2(uy, ux);
      x = p.x + t * (q.x - p.x) - r.pas * uy;
      y = p.y + t * (q.y - p.y) + r.pas * ux;
      z = p.z + t * (q.z - p.z) + 1110;
    }
    const bok = r.b ?? 0;
    dane[o] = x + r.a * ux - bok * uy;
    dane[o + 1] = y + r.a * uy + bok * ux;
    dane[o + 2] = z + r.z;
    dane[o + 3] = yaw;
  }
}

function ustawRuchOrbity(dane, ruchome, { orbita, pula }, czas) {
  let x, y, ux, uy, yaw;
  for (let i = 0, o = 0; i < ruchome.length; i++, o += STRIDE_STOCZNI) {
    const r = ruchome[i];
    if (!i || r.faza !== ruchome[i - 1].faza || r.omega !== ruchome[i - 1].omega) {
      // Przenosimy tylko pojazdy za horyzontem puli. Zmiana sektora, kierunku
      // albo przejście przez zero koła nie zmienia fazy widocznych statków.
      const luk = lukRuchu21(r, czas, pula);
      const a = orbita.kat - luk / orbita.r;
      ux = Math.sin(a); uy = -Math.cos(a);
      x = pula.cx - (orbita.r + r.pas) * uy;
      y = pula.cy + (orbita.r + r.pas) * ux;
      yaw = a - Math.PI / 2;
    }
    const bok = r.b ?? 0;
    dane[o] = x + r.a * ux - bok * uy;
    dane[o + 1] = y + r.a * uy + bok * ux;
    dane[o + 2] = r.z;
    dane[o + 3] = yaw;
  }
}

/** Partia sześcianów 1 × 1 × 1 z danymi `daneInstancji` (atrybuty iA…iD). */
export function geometria(data, count) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(box.index);
  geo.setAttribute('position', box.getAttribute('position'));
  geo.setAttribute('normal', box.getAttribute('normal'));
  const buf = new THREE.InstancedInterleavedBuffer(data, STRIDE_STOCZNI);
  geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  geo.setAttribute('iC', new THREE.InterleavedBufferAttribute(buf, 4, 8));
  geo.setAttribute('iD', new THREE.InterleavedBufferAttribute(buf, 4, 12));
  geo.instanceCount = count;
  // obwiednia nie ma znaczenia (siatka bez odcinania kadrem — instancje rozłożone na ~18 tys. j.)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  box.dispose();
  return geo;
}

/**
 * Graf położenia (wspólny dla obu partii — każda partia buduje go raz, przy materiale): bryła stojąca albo jadąca po łuku.
 * Zapisuje varyingi: normalna (scena), położenie lokalne w bryle [j.], połowy wymiarów, barwa, emisja.
 */
function wezlyPolozenia(U, pref) {
  const v = {
    n: varyingProperty('vec3', `v${pref}N`),
    lok: varyingProperty('vec3', `v${pref}Lok`),
    pol: varyingProperty('vec3', `v${pref}Pol`),
    col: varyingProperty('vec3', `v${pref}Col`),
    emis: varyingProperty('float', `v${pref}Emis`)
  };
  const positionNode = Fn(() => {
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4');
    // maska ruchu 0 / 1 (bez gałęzi — pułapka 39)
    const m = step(1e-6, iD.w).toVar();
    const span = max(iD.w, float(1e-3)).toVar();
    const x = iC.w.add(iD.z.mul(U.czas)).toVar();
    const th = iD.y.add(x.sub(span.mul(floor(x.div(span))))).toVar();
    const ct = cos(th).toVar(), st = sin(th).toVar();
    // tor: środek ringu + R · (cos, sin) + a · styczna (−sin, cos)
    const px = U.srodek.x.add(iD.x.mul(ct)).sub(iA.x.mul(st)).toVar();
    const py = U.srodek.y.add(iD.x.mul(st)).add(iA.x.mul(ct)).toVar();
    const srodek = vec3(mix(iA.x, px, m), mix(iA.y, py, m), iA.z).toVar();
    // kierunek jazdy: znak omega (tył świateł liczy układ), oś x bryły wzdłuż toru
    const yaw = mix(iA.w, th.add(1.5707963), m).toVar();
    const cy = cos(yaw).toVar(), sy = sin(yaw).toVar();
    const lok = positionGeometry.mul(iB.xyz.mul(2.0)).toVar();
    // rzut TRAPEZU (bryły stojące): x × lerp(1, k, f) + p · (f − ½), f = 0 przy −y, 1 przy +y (ruchome i prostopadłościany:
    // k = 1, p = 0 — tożsamość); normalna boków ±x z prawdziwego skosu, reszta ścian bez zmian
    const kz = mix(iD.x, float(1.0), m).toVar(), pz = mix(iD.y, float(0.0), m).toVar();
    const f = positionGeometry.y.add(0.5).toVar();
    const xl = lok.x.mul(mix(float(1.0), kz, f)).add(pz.mul(f.sub(0.5))).toVar();
    // Wariant C używa wolnej składowej iD.z dla pochylenia ramp. W A i B mieści się tam prędkość kątowa.
    const z = U.droga ? lok.z.add(xl.mul(iD.z)) : lok.z;
    const p = vec3(xl.mul(cy).sub(lok.y.mul(sy)), xl.mul(sy).add(lok.y.mul(cy)), z).add(srodek);
    const ng = normalGeometry;
    const bok = step(0.5, abs(ng.x)).toVar(), sg = sign(ng.x).toVar();
    const nb = normalize(vec2(sg.mul(iB.y).mul(2.0), iB.x.mul(float(1.0).sub(kz)).sub(sg.mul(pz))).add(vec2(1e-6, 0.0))).toVar();
    const nx = mix(ng.x, nb.x, bok), ny = mix(ng.y, nb.y, bok);
    const xN = U.droga ? nx.sub(ng.z.mul(iD.z)) : nx;
    const n = vec3(xN.mul(cy).sub(ny.mul(sy)), xN.mul(sy).add(ny.mul(cy)), ng.z);
    v.n.assign(U.droga ? normalize(n) : n);
    v.lok.assign(lok);
    v.pol.assign(iB.xyz);
    v.col.assign(iC.xyz);
    v.emis.assign(iB.w);
    return p;
  })();
  return { positionNode, v };
}

const LAMPY_HALI = 1.2, ODSUN = 90;      // moc wypieku na bryłach i odczyt przed ścianą [m]: w jej wnętrzu pole ma średnią z obu stron
export function materialBryl(U) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'ringStocznia/bryły';
  const { positionNode, v } = wezlyPolozenia(U, 'Sb');
  m.positionNode = positionNode;
  m.colorNode = Fn(() => {
    const n = normalize(vec3(v.n)).toVar();
    const lok = vec3(v.lok).toVar(), pol = vec3(v.pol).toVar();
    // ślad piksela w j. (przed jakimkolwiek wyborem — pułapka 15)
    const fw = fwidth(lok).toVar();
    // odległość do najbliższej krawędzi ściany (osie leżące w ścianie — waga 1 − |n|)
    const an = abs(n).toVar();
    const dk = pol.sub(abs(lok)).add(an.mul(1e6)).toVar();
    const dKraw = min(dk.x, min(dk.y, dk.z)).toVar();
    const fK = max(max(fw.x, max(fw.y, fw.z)), 1.0).toVar();
    const kraw = float(1.0).sub(smoothstep(fK, fK.add(18.0), dKraw)).mul(0.35).toVar();
    // siatka płyt co 250 j. (linie ~6 j.), gasnąca, gdy ślad piksela > ~20 j.
    const g = abs(fract(lok.div(250.0).add(0.5)).sub(0.5)).mul(250.0).add(an.mul(1e6)).toVar();
    const dG = min(g.x, min(g.y, g.z)).toVar();
    const siatka = float(1.0).sub(smoothstep(3.0, fK.add(6.0), dG)).mul(clamp(float(1.0).sub(fK.div(22.0)), 0.0, 1.0)).mul(0.12).toVar();
    // poziom dobrany do zrzutów w grze (post gry: ACES z ekspozycją — szarości 0,2 przy pełnym Lambercie wychodziły białe)
    const otoczenie = float(0.07).add(n.z.mul(0.5).add(0.5).mul(0.045));
    const punkt = sloncePunktu(n), swiatlo = vec3(swiatloPortu(n, U.slonce, .36, otoczenie, U.droga, { punkt })).toVar();
    // Hala C ma dach, więc Słońce jej nie rozjaśnia: jej lampy sufitu, szyldy i okna świecą na ściany i pokłady z tego samego wypieku, co na okręty.
    // Tylko w cieniu i do 30 km od oka: na ścianach w Słońcu lamp nie widać, a odczyt pola kosztuje.
    if (U.droga) {
      const lampy = float(0).toVar(); lampy.assign(max(smoothstep(.4, .7, punkt.okolica).oneMinus(), smoothstep(.02, .2, punkt.lum).oneMinus()).mul(smoothstep(20000, 30000, length(punkt.P)).oneMinus()));
      If(lampy.greaterThan(.001), () => { swiatlo.addAssign(poleRingu(punkt.P.add(n.mul(ODSUN))).natezenie(n).mul(LAMPY_HALI).mul(lampy)); });
    }
    const cien = swiatlo.mul(float(1.0).sub(kraw)).mul(float(1.0).sub(siatka));
    const col = vec3(v.col).toVar();
    const em = float(v.emis).toVar();
    const jestEm = step(0.001, em);
    return vec4(mix(col.mul(cien), col.mul(em), jestEm), 1.0);
  })();
  m.side = THREE.FrontSide;
  return m;
}

function materialPola(U) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'ringStocznia/pole siłowe';
  const { positionNode, v } = wezlyPolozenia(U, 'Sp');
  m.positionNode = positionNode;
  m.colorNode = Fn(() => {
    // tafla: osie x (wzdłuż) i z (pion) bryły; siatka 260 j., brzeg jaśniejszy, lekkie przelewanie w czasie
    const lok = vec3(v.lok).toVar(), pol = vec3(v.pol).toVar();
    const fw = fwidth(lok).toVar();
    const fK = max(max(fw.x, fw.z), 1.0).toVar();
    const gx = abs(fract(lok.x.div(260.0)).sub(0.5)).mul(260.0).toVar();
    const gz = abs(fract(lok.z.div(260.0).add(U.czas.mul(0.08))).sub(0.5)).mul(260.0).toVar();
    const linia = float(1.0).sub(smoothstep(4.0, fK.add(9.0), min(gx, gz))).mul(clamp(float(1.0).sub(fK.div(30.0)), 0.0, 1.0)).toVar();
    const dB = min(pol.x.sub(abs(lok.x)), pol.z.sub(abs(lok.z))).toVar();
    const brzeg = float(1.0).sub(smoothstep(0.0, fK.add(70.0), dB)).toVar();
    const fala = sin(lok.z.mul(0.012).add(U.czas.mul(2.2))).mul(0.5).add(0.5);
    const sila = float(0.05).add(fala.mul(0.03)).add(linia.mul(0.3)).add(brzeg.mul(1.4));
    const c = vec3(v.col).mul(sila).toVar();
    return vec4(c, max(c.x, max(c.y, c.z)));
  })();
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.FrontSide;
  blendAddytywnePremul(m);
  return m;
}

/**
 * Obraz stoczni. Użycie (klej strony): `const s = new KlockiStoczni3D(uklad, { kierunekSlonca }); s.dodaj();` — po
 * `Core3D.ready`, przed `Core3D.warmup.flush` (rozgrzewka). `kierunekSlonca` — THREE.Vector3 strony (kierunek DO słońca,
 * aktualizowany co klatkę przez stronę — wspólny obiekt, bez przebudowy).
 */
export class KlockiStoczni3D {
  constructor(uklad, { kierunekSlonca = null, porty = [] } = {}) {
    this.porty = porty;
    this.dok = porty.find(m => m.kanal)?.p;
    this.uklad = uklad;
    this.grupa = null;
    this.dach = null;
    this.siatki = [];
    this.rozgrzany = false;
    this._krok = null;
    /** Przebieg głębi stoczni R01 (`glebiaStoczni.js`); `wlaczona` ustawia przełącznik w grze. */
    this.glebia = null;
    /** Przebudowa list miasta ringu 21 w porcjach (false — naraz; tylko narzędzia pomiaru: `__gra.stocznia.porcje`). */
    this.porcjeMiasta = true;
    /** Czas gry [s] tej klatki (klej strony): z niego jest ruch małych statków po lewej stronie, więc pauza go zatrzymuje. */
    this.czasGry = 0;
    const p = uklad.poczatek;
    const s = uklad.srodekRingu;
    this.U = {
      atlas: uniform(new THREE.Vector3(0,0,1e6)),
      kurs: uniform(new THREE.Vector2(0,-1)),
      czas: uniform(0),
      droga: !!uklad.droga,
      srodek: uniform(new THREE.Vector2(s.x - p.x, s.y - p.y)),
      slonce: uniform(kierunekSlonca && kierunekSlonca.isVector3 ? kierunekSlonca : new THREE.Vector3(0.4, -0.3, 0.86).normalize())
    };
    this.stats = { bryly: 0, ruchome: 0, instancjeBryl: 0, instancjePol: 0, rysunki: 0, rozgrzany: false };
  }

  /** Siatki do sceny Core3D (warstwa 0), krok czasu, wpis rozgrzewki. Drugi raz — nic. */
  dodaj() {
    if (this.grupa) return true;
    if (!Core3D.isInitialized || !Core3D.scene) return false;
    const U = this.U, u = this.uklad;
    const bezPol = (b) => b.rola !== 'pole' && !b.dach, pola = (b) => b.rola === 'pole';
    const stale = u.droga ? u.bryly.concat(u.droga.bryly) : u.bryly;
    const A = daneInstancji(stale, u.droga ? [] : u.ruchome, u.poczatek, bezPol);
    const B = daneInstancji(u.bryly, [], u.poczatek, pola);
    const grupa = new THREE.Group();
    grupa.name = 'RingStocznia';
    grupa.position.set(u.poczatek.x, u.poczatek.y, 0);
    const zrob = (d, mat, nazwa, kolejnosc) => {
      if (!d.count) return null;
      const mesh = new THREE.Mesh(geometria(d.data, d.count), mat);
      mesh.name = nazwa;
      mesh.frustumCulled = false;
      mesh.renderOrder = kolejnosc;
      mesh.layers.set(0);
      mesh.visible = false;
      grupa.add(mesh);
      this.siatki.push(mesh);
      return mesh;
    };
    const pancerz = materialBryl(U);
    zrob(A, pancerz, 'RingStocznia:bryly', 0);
    zrob(B, materialPola(U), 'RingStocznia:pola', 5);
    let ruch = null;
    if (u.droga && !this.przesla?.tabor) {
      const pojazdy = daneInstancji([], u.ruchome, u.poczatek);
      const siatka = zrob(pojazdy, pancerz, 'RingStocznia:ruch', 0);
      ruch = siatka.geometry.getAttribute('iA').data;
      ustawRuchDrogi(ruch.array, u.ruchome, u.droga, 0);
    }
    if (u.wariant === 'C') {
      const D = daneInstancji(u.bryly, [], u.poczatek, b => b.dach);
      this.dach = zrob(D, pancerz, 'RingStocznia:dach', 0);
      this.stats.instancjeDachu = D.count;
    }
    if (this.porty.length || u.droga?.korpus) {
      if (u.droga?.korpus) { u.droga.korpus.bezPokladu = !!this.przesla?.lewa; u.droga.korpus.brzeg = this.przesla?.lewa?.brzeg ?? null; }      // poziome pole od strony kosmosu ma własną siatkę (`src/3d/lewa21/`), a kadłub wykończenie według jej brzegu
      const modele = siatkiPortowC(this.porty, u.poczatek, U.slonce, u.droga?.korpus, BARWY_STOCZNI, U.czas, U.atlas, U.kurs);
      for (const m of modele) { grupa.add(m); this.siatki.push(m); }
      this.glebia = new GlebiaStoczni(grupa, modele);
      this.stats.porty = this.porty.map(({ p }) => 'RingStocznia:' + p.id);
    }
    if (this.przesla) {
      for (const m of this.przesla.siatki) {
        m.visible = false;
        grupa.add(m);
        this.siatki.push(m);
      }
      this.stats.przesla = this.przesla.stan;
    }
    grupa.updateMatrixWorld(true);
    grupa.matrixAutoUpdate = false;
    for (const m of this.siatki) m.matrixAutoUpdate = false;
    Core3D.scene.add(grupa);
    this.grupa = grupa;
    this.tunel = grupa.getObjectByName('RingStocznia:R01:tunel');
    this.stats.bryly = stale.length; this.stats.ruchome = u.ruchome.length;
    this.stats.instancjeBryl = A.count + (ruch ? u.ruchome.length : 0); this.stats.instancjePol = B.count; this.stats.rysunki = this.siatki.length;
    // czas obrazu (zastępniki ruchu, falowanie pola) — raz na klatkę, przed passami; zawinięty, żeby float32 nie gubił kroku
    this._krok = { name: 'ringStocznia', update: () => {
      const czas = Core3D.frameNowMs() / 1000;
      U.czas.value = czas % 3600;
      if (ruch && grupa.visible) {
        ustawRuchDrogi(ruch.array, u.ruchome, u.droga, czas);
        ruch.needsUpdate = true;
      }
      if (grupa.visible) this.glebia?.krok(Core3D.cameraPersp);
    } };
    Core3D.addFxStep(this._krok);
    // Światło odbite miasta ringu 21: `warm` kroku tworzy kernele synchronicznie, więc musi iść tutaj, pod kurtyną.
    this._lewa = this.przesla?.lewa ?? null;
    if (this._lewa) Core3D.addFxStep(this._lewa.krok);
    this._odbicia = this.przesla?.miasto?.odbicia ?? null;
    if (this._odbicia) Core3D.addFxStep(this._odbicia.krok);
    const gotowe = () => { this.rozgrzany = true; this.stats.rozgrzany = true; for (const m of this.siatki) m.visible = true; };
    const wpis = Core3D.warmup?.add?.({ name: 'stocznia ringu (klocki)', objects: () => this.siatki, ortho: false,
      variant: this.przesla ? WARIANT_INSTANCJI : undefined });
    if (wpis && wpis.promise && typeof wpis.promise.then === 'function') wpis.promise.then(gotowe, gotowe);
    else gotowe();
    const g = this.glebia;
    if (g?.pary.length) Core3D.warmup?.add?.({ name: 'stocznia ringu: sama głębia R01', objects: () => g.siatki, ortho: false })
      ?.promise.then((ok) => { g.gotowa = ok === true; });
    return true;
  }

  // Przekrój przy dolocie i w hali. Z niskiej kamery pozostają widoczne strop i wręgi.
  // `budzet` — { ms, teraz() } na porcje przebudowy list miasta ringu 21 w tej klatce (liczy go klej strony z zapasu
  // czasu klatki — `src/gra/stocznia/modul.js`); null — przebudowa naraz.
  przekroj(x, y, z, okoZ, rama, oko = null, budzet = null) {
    const droga = this.uklad.droga;
    // `podMiastem` — oko w tunelu toru szybkiego ruchu: przęseł i miasta stamtąd nie widać, więc jedna klatka je chowa, a dalsze nic nie liczą.
    const pod = this.podMiastem === true, liczy = !(pod && this._pod);
    this._pod = pod;
    if (droga?.pula && liczy) {
      const s = this.uklad.srodekRingu;
      droga.pula.luk = (droga.orbita.kat - Math.atan2(y - s.y, x - s.x)) * droga.orbita.r;
      this.przesla?.pozycja(x, y, z, Core3D.frameNowMs() / 1000, this.rozgrzany && !pod, oko, this.porcjeMiasta ? budzet : null, this.czasGry);
    }
    if (this.dok) {
      const d = this.dok, c = Math.cos(d.kurs), s = Math.sin(d.kurs);
      const dx = x - d.x, dy = y - d.y;
      this.U.atlas.value.set(c * dx + s * dy, c * dy - s * dx, z);
      if (this.tunel && this.rozgrzany) {
        // Niezależny przekrój dworca. Kamera zza rufy zachowuje pełne sklepienie.
        const r = this.uklad.rim + this.uklad.droga.przekroj.os;
        const a = this.U.atlas.value.x, b = this.U.atlas.value.y + r + 2060;
        const h = Math.atan2(a, b) * r;
        this.tunel.visible = !(okoZ > 1480 && z < 2240 && h > 8620 && h < 15300
          && Math.abs(Math.sqrt(a * a + b * b) - r) < 3560);
      }
      if (rama) this.U.kurs.value.set(rama[0] * c + rama[3] * s, rama[3] * c - rama[0] * s).normalize();
    }
    if (!this.dach || !this.rozgrzany) return;
    const p = this.uklad.punkty.srodek;
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs), dx = x - p.x, dy = y - p.y;
    const a = Math.abs(dx * c + dy * s), v = dy * c - dx * s;
    const hala = a < this.uklad.wymiary.dlugosc / 2 + 2200 && Math.abs(v) < 5100;
    const wlot = a < 6200 && v >= 5000 && v < this.uklad.wymiary.doBramy + 2200;
    this.dach.visible = !((hala || wlot) && z < 1840 && okoZ > 1210);
  }

  /** Widoczność makiety (narzędzia: zrzut i pomiar z i bez); `ktora` — 'bryly' | 'pola' (jedna partia) albo cała grupa. */
  pokaz(wl = true, ktora = null) {
    if (!this.grupa) return false;
    if (!ktora && !wl && this.uklad.droga) ustawSwiatloKanalu();
    if (ktora === 'bryly' || ktora === 'pola') {
      const m = this.siatki.find((q) => q.name === (ktora === 'bryly' ? 'RingStocznia:bryly' : 'RingStocznia:pola'));
      if (m) m.visible = !!wl && this.rozgrzany;
      return m ? m.visible : false;
    }
    this.grupa.visible = !!wl;
    return this.grupa.visible;
  }

  dispose() {
    if (this.uklad.droga) ustawSwiatloKanalu();
    if (this._krok) Core3D.fx?.removeStep?.(this._krok);
    this._krok = null;
    this.glebia?.zwolnij();
    this.glebia = null;
    if (this.grupa) {
      this.grupa.parent?.remove(this.grupa);
      for (const m of this.siatki) m.geometry.dispose();
      for (const mat of new Set(this.siatki.map(m => m.material))) mat.dispose();
    }
    if (this._lewa) {
      Core3D.fx?.removeStep?.(this._lewa.krok);
      this._lewa.dispose();
      this._lewa = null;
    }
    if (this._odbicia) {
      Core3D.fx?.removeStep?.(this._odbicia.krok);
      this._odbicia.dispose();
      ustawOdbiciaRingu(null);
      this._odbicia = null;
    }
    this.grupa = null;
    this.dach = null;
    this.tunel = null;
    this.przesla = null;
    this.siatki = [];
  }
}
