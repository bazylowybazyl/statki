// Lot Bellatorem nad miastem — PRZEWROTY BEZ SOLVERA (bomby, dalszy pierścień fali uderzeniowej).
//
// Pula solvera mieści ~85 budynków kwartału, a fala bomby rusza setki. Budynek, którego bomba nie bierze do solvera
// (dalej od epicentrum, poza kadrem, bez szablonu albo brak miejsca w puli), przejmuje ten moduł: znika z partii miasta
// (`miasto.ukryj`, w tej samej klatce) i rysuje się TĄ SAMĄ geometrią modelu i TYM SAMYM grafem materiału (klon
// materiału partii `materialCcg`, inna jest tylko pozycja wierzchołka) — w chwili przejęcia obraz bez zmiany. Wierzchołek:
//  - WIEŻA (część szablonu `szablon.js`: kolumny wieży z `kolCzesc`, od wysokości podestu): obrót sztywny na zawiasie
//    przy krawędzi rzutu wieży po stronie upadku, NA ZEWNĄTRZ od epicentrum (oś pozioma ⟂ do kierunku upadku, wzór
//    Rodriguesa) — wieża pada w całości, kąt z dynamiki pręta (`bombyFala.js`: θ'' = 3g / (2L) · sin θ, lądowanie,
//    odbicie), potem zgniecenie;
//  - budynek bez szablonu: smukły (wysokość > 1,35 × szerokość) przewraca się cały, szeroki osiada;
//  - reszta (podest, bryła szeroka): osiadanie u → 1 (wysokość × 0,1–0,2 z haszu komórki 14 m, jak gruz miasta)
//    z przechyłem na zewnątrz.
// Stan miasta (rekord `iBmB`): sadza od fali (stan 1 — osmalenie, część okien gaśnie), po zgnieceniu spalony (2).
// BUDYNEK GIĘTY (model pierzei z `giecie` w `miasto.modele`, katalog zniszczeń: b.luk, b.kappa, b.yF): rekord dłuższy o
// `iPrD` = (κ, yF, 0, 0); przewrót i osiadanie liczą się w prostym modelu, a wynik gnie się po łuku (wzór `wygnijPunkt`,
// normalna obrócona o κ·x) przed obrotem instancji — w chwili przejęcia obraz jak instancja gięta partii miasta.
// Siatka na model (tekstury modelu — osobne wiązania), instancje = przejęte budynki tego modelu. Bez alokacji w klatce.
import * as THREE from 'three/webgpu';
import { Fn, attribute, storage, uniform, int, float, vec2, vec3, vec4, positionGeometry, normalGeometry, normalLocal, normalize, cross, dot, abs, max, min, mix, floor, fract, sin, cos, step, clamp, select } from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { nowyPrzewrot, krokPrzewrotu, PRZEWROT_DALEKI, WIEZ_DALEKICH, zawiasProstokata } from './bombyFala.js';
import { KAPPA_ZERO } from '../../src/game/cityPlan/giecieBudynkow.js';
import { zModelu } from './promien.js';

const REK = 16;                // (x, y, cos, sin) (ziarno, stan, k, tryb) (θ0, θ1, θ2, θ3) (lx, ly, u, θ całości)
const REK_G = 20;              // budynek gięty: + (κ, yF, 0, 0)
const KOMOREK_MAX = 64 * 64;   // kolumny szablonu na model (większy — tylko tryb całości)

/**
 * o: { scena, miasto (modele, plikPozycji, uklad.pozycje, ukryj), zn (szablony, ZNISZCZENIA), pliki (modele katalogu),
 * naUderzenie (b, x, y, z, fx, fy, dl, szer) — wierzch wieży uderzył w grunt }. Wynik: { siatki, dodaj(b, fx, fy, sila, B),
 * klatka(dt), odbuduj(), rozgrzewka() → przywróć, stats() }.
 */
export function utworzPrzewrotyDalekie({ scena, miasto, zn, pliki, naUderzenie = null }) {
  const P = miasto.uklad.pozycje;
  const modele = new Map();
  const siatki = [];
  const licznik = new Map();
  for (const b of zn.katalog) licznik.set(b.plik, (licznik.get(b.plik) || 0) + 1);

  for (const plik of pliki) {
    const m = miasto.modele.get(plik);
    if (!m?.material || !m.geo) continue;
    const cap = Math.max(2, licznik.get(plik) || 2);
    const giety = !!m.giecie;
    const rek = giety ? REK_G : REK;
    const dane = new Float32Array(rek * cap);
    const bufor = new THREE.InstancedInterleavedBuffer(dane, rek, 1);
    const g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'color', 'uv']) { const a = m.geo.getAttribute(k); if (a) g.setAttribute(k, a); }
    g.setIndex(m.geo.index);
    g.setAttribute('iPrA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
    g.setAttribute('iBmB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
    g.setAttribute('iPrB', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
    g.setAttribute('iPrC', new THREE.InterleavedBufferAttribute(bufor, 4, 12));
    if (giety) g.setAttribute('iPrD', new THREE.InterleavedBufferAttribute(bufor, 4, 16));
    g.instanceCount = 0;
    // AGENT: sfera i pudło z góry (three liczy `computeBoundingSphere` przy pierwszym rysunku; pozycje przestawia wierzchołek)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
    if (!m.geo.boundingBox) m.geo.computeBoundingBox();
    const bb = m.geo.boundingBox;

    // dane modelu: kolumny wież (slot 0…3, −1 — podest) z szablonu, siatka (gx0, gy0, dx, nx), wieże: cięcie i prostokąt
    const aKol = new THREE.StorageBufferAttribute(new Float32Array(KOMOREK_MAX).fill(-1), 1);
    const wKol = storage(aKol, 'float', KOMOREK_MAX).setName(`przewrotyKolumny`).toReadOnly();
    const uSiatka = uniform(new THREE.Vector4(0, 0, 10, 0));                    // gx0, gy0, dx, nx (0 — brak szablonu)
    const uNy = uniform(0);
    const uCiecie = uniform(new THREE.Vector4(1e9, 1e9, 1e9, 1e9));             // wysokość cięcia wież 0…3
    const uProst = [0, 1, 2, 3].map(() => uniform(new THREE.Vector4(0, 0, 1, 1)));
    const uCaly = uniform(new THREE.Vector4(bb.min.x, bb.min.y, bb.max.x, bb.max.y));

    const pozycja = Fn(() => {
      const A = attribute('iPrA', 'vec4');
      const Bm = attribute('iBmB', 'vec4');
      const T = attribute('iPrB', 'vec4');
      const C = attribute('iPrC', 'vec4');
      const p = vec3(positionGeometry).toVar('prP');
      const nl = vec3(normalGeometry).toVar('prN');
      const l = vec2(C.xy).toVar('prL');
      // część wierzchołka: kolumna szablonu → slot wieży (tryb części), nad cięciem tej wieży. Cztery próbki przesunięte
      // o ±0,6 m: ściana wieży leżąca na granicy komórek (zaokrąglenie floor) nie zostaje w podeście (rozdarta fasada)
      const kolumna = (ox, oy, nazwa) => {
        const gi = float(floor(p.x.add(ox).sub(uSiatka.x).div(uSiatka.z))).toVar(`prGi${nazwa}`);
        const gj = float(floor(p.y.add(oy).sub(uSiatka.y).div(uSiatka.z))).toVar(`prGj${nazwa}`);
        const ws = float(step(0, gi).mul(step(0, gj)).mul(step(gi, uSiatka.w.sub(1))).mul(step(gj, uNy.sub(1)))).toVar(`prWs${nazwa}`);
        const ik = int(clamp(gj.mul(uSiatka.w).add(gi), 0, KOMOREK_MAX - 1)).toVar(`prIk${nazwa}`);
        return float(mix(float(-1), wKol.element(ik), ws)).toVar(`prS${nazwa}`);
      };
      const slot = float(max(max(kolumna(-0.6, -0.6, 'a'), kolumna(0.6, -0.6, 'b')), max(kolumna(-0.6, 0.6, 'c'), kolumna(0.6, 0.6, 'd')))).toVar('prSlot');
      const czesci = float(float(1).sub(Bm.w)).toVar('prCz');                // tryb części (0 — cały budynek)
      const th = float(0).toVar('prTh');
      const R = vec4(uCaly).toVar('prR');
      const zc = float(0).toVar('prZc');
      for (let t = 0; t < WIEZ_DALEKICH; t++) {
        const zcT = [uCiecie.x, uCiecie.y, uCiecie.z, uCiecie.w][t];
        const wT = float(step(abs(slot.sub(t)), 0.25).mul(step(zcT.sub(0.5), p.z)).mul(czesci)).toVar(`prW${t}`);
        th.addAssign(wT.mul([T.x, T.y, T.z, T.w][t]));
        R.assign(mix(R, uProst[t], wT));
        zc.assign(mix(zc, zcT, wT));
      }
      // tryb całości: kąt z rekordu, zawias przy krawędzi pudła modelu na gruncie
      th.addAssign(C.w.mul(Bm.w));
      // zawias: punkt krawędzi prostokąta R w kierunku l od jego środka, na wysokości cięcia
      const c = vec2(R.xy.add(R.zw).mul(0.5)).toVar('prC');
      const h = vec2(max(R.zw.sub(R.xy).mul(0.5), vec2(1e-3))).toVar('prH');
      const sk = float(float(1).div(max(max(abs(l.x).div(h.x), abs(l.y).div(h.y)), 1e-6))).toVar('prSk');
      const piv = vec3(c.add(l.mul(sk)), zc).toVar('prPiv');
      // obrót o th wokół osi a = (−ly, lx, 0) przez zawias (Rodrigues): wierzch idzie w stronę l
      const a = vec3(l.y.negate(), l.x, 0).toVar('prA');
      const cs = float(cos(th)).toVar('prCs'), sn = float(sin(th)).toVar('prSn');
      const v = vec3(p.sub(piv)).toVar('prV');
      const vr = vec3(v.mul(cs).add(cross(a, v).mul(sn)).add(a.mul(dot(a, v).mul(float(1).sub(cs))))).toVar('prVr');
      const nr = vec3(nl.mul(cs).add(cross(a, nl).mul(sn)).add(a.mul(dot(a, nl).mul(float(1).sub(cs))))).toVar('prNr');
      const q = vec3(piv.add(vr)).toVar('prQ');
      // osiadanie / zgniecenie: wysokość × (0,1…0,2 z haszu komórki 14 m modelu) przy u = 1
      const hk = float(fract(sin(dot(floor(p.xy.div(14)), vec2(12.9898, 78.233)).add(Bm.x.mul(53))).mul(43758.5453))).toVar('prHk');
      const kz = float(mix(float(0.1), float(0.2), hk)).toVar('prKz');
      q.z.assign(q.z.mul(mix(float(1), kz, C.z)));
      if (giety) {
        // gięcie po łuku wyniku (układ modelu) przed obrotem instancji — wzór `wygnijPunkt` / `wygnijKierunek`
        const Dg = attribute('iPrD', 'vec4');
        const kap = float(select(abs(Dg.x).lessThan(KAPPA_ZERO), select(Dg.x.lessThan(0), float(-KAPPA_ZERO), float(KAPPA_ZERO)), Dg.x)).toVar('prKap');
        const ag = float(kap.mul(q.x)).toVar('prAg');
        const sa = float(sin(ag)).toVar('prSa'), ca = float(cos(ag)).toVar('prCa'), hs = float(sin(ag.mul(0.5))).toVar('prHs');
        const dg = float(q.y.sub(Dg.y)).toVar('prDg');
        q.assign(vec3(sa.div(kap).sub(sa.mul(dg)), Dg.y.add(hs.mul(hs).mul(2.0).div(kap)).add(ca.mul(dg)), q.z));
        nr.assign(vec3(nr.x.mul(ca).sub(nr.y.mul(sa)), nr.x.mul(sa).add(nr.y.mul(ca)), nr.z));
      }
      const ccs = A.z, ssn = A.w;
      normalLocal.assign(normalize(vec3(nr.x.mul(ccs).sub(nr.y.mul(ssn)), nr.x.mul(ssn).add(nr.y.mul(ccs)), nr.z)));
      return vec3(q.x.mul(ccs).sub(q.y.mul(ssn)).add(A.x), q.x.mul(ssn).add(q.y.mul(ccs)).add(A.y), q.z);
    })();
    const mat = m.material.clone();
    mat.name = `przewroty ${plik}`;
    mat.positionNode = pozycja;
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = `przewroty ${plik}`;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    scena.add(mesh);
    siatki.push(mesh);
    modele.set(plik, {
      plik, mesh, geo: g, dane, bufor, cap, lista: [], bb, rek, giety,
      aKol, uSiatka, uNy, uCiecie, uProst, czesciGotowe: false, wieze: null,
    });
  }

  /** Wieże szablonu modelu (raz, przy pierwszym przejęciu po szablonie): kolumny → slot, cięcie, prostokąt. */
  function czesciModelu(wpis) {
    if (wpis.czesciGotowe) return wpis.wieze;
    const sz = zn.szablony.get(wpis.plik);
    if (!sz) return null;
    wpis.czesciGotowe = true;
    const dx = sz.dx, nx = sz.nx, ny = sz.ny;
    const maxKol = zn.ZNISZCZENIA.pula.maxKolumn;
    // wieże do przewrotu: część „wieża” (najwyżej 4, najwyższe), węższa niż `maxKolumn` kolumn (bryły „mega” osiadają)
    const wieze = (sz.czesci || []).filter((c) => c.rodzaj === 'wieza' && c.kolumn <= maxKol && c.kt - c.kb >= 6)
      .sort((a, b) => (b.kt - b.kb) - (a.kt - a.kb)).slice(0, WIEZ_DALEKICH);
    if (nx * ny > KOMOREK_MAX || !wieze.length) { wpis.wieze = []; return wpis.wieze; }
    const kol = wpis.aKol.array;
    kol.fill(-1);
    for (let q = 0; q < nx * ny; q++) {
      const t = sz.kolCzesc[q];
      const s = wieze.findIndex((c) => c.wieza === t);
      kol[q] = s;
    }
    wpis.aKol.needsUpdate = true;
    wpis.uSiatka.value.set(sz.gx0, sz.gy0, dx, nx);
    wpis.uNy.value = ny;
    const zc = [1e9, 1e9, 1e9, 1e9];
    wieze.forEach((c, s) => {
      zc[s] = c.kb * dx;
      wpis.uProst[s].value.set(sz.gx0 + c.i0 * dx, sz.gy0 + c.j0 * dx, sz.gx0 + (c.i1 + 1) * dx, sz.gy0 + (c.j1 + 1) * dx);
    });
    wpis.uCiecie.value.set(zc[0], zc[1], zc[2], zc[3]);
    wpis.wieze = wieze.map((c) => ({
      L: (c.kt - c.kb) * dx, zc: c.kb * dx,
      x0: sz.gx0 + c.i0 * dx, y0: sz.gy0 + c.j0 * dx, x1: sz.gx0 + (c.i1 + 1) * dx, y1: sz.gy0 + (c.j1 + 1) * dx,
    }));
    return wpis.wieze;
  }

  const aktywne = [];
  const stat = { przejete: 0, wieze: 0, osiada: 0, uderzenia: 0, calosc: 0 };
  /**
   * Przejęcie śpiącego budynku b (stan 'zgaszony' — zniszczenia już go zdjęły z katalogu): fala z kierunku (fx, fy)
   * [świat, od epicentrum], siła 0…1, stałe bomby B. Instancja GLB z partii znika w tej samej klatce.
   */
  function dodaj(b, fx, fy, sila, B) {
    const wpis = modele.get(b.plik);
    if (!wpis || wpis.lista.length >= wpis.cap) { miasto.ukryj(b.i, true); return false; }
    const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
    // kierunek upadku w układzie modelu
    const lx = c * fx + s * fy, ly = -s * fx + c * fy;
    const ll = Math.hypot(lx, ly) || 1;
    const wieze = czesciModelu(wpis);
    let tryb = 0, cz = [];
    if (wieze && wieze.length) cz = wieze;
    else {
      // bez szablonu (albo bez wież): smukły przewraca się cały, szeroki osiada
      const bb = wpis.bb;
      const wx = bb.max.x - bb.min.x, wy = bb.max.y - bb.min.y, h = bb.max.z;
      tryb = 1;
      if (h > PRZEWROT_DALEKI.smukla * Math.min(wx, wy)) cz = [{ L: h, zc: 0 }];
    }
    const ziarno = P[b.i]?.ziarno ?? 0.5;
    const st = nowyPrzewrot(cz, sila, B, ziarno);
    // stan 0 w chwili przejęcia (obraz bez zmiany — zasada pobudki); osmalenie dopiero w ruchu, spalenie pod pyłem
    const rek = { b, wpis, st, lx: lx / ll, ly: ly / ll, c, s, tryb, ziarno, k: P[b.i]?.k ?? 1, stan: 0, cz };
    wpis.lista.push(rek);
    aktywne.push(rek);
    miasto.ukryj(b.i, true);
    stat.przejete++;
    if (tryb) stat.calosc++;
    if (cz.length) stat.wieze += cz.length; else stat.osiada++;
    zapisz(wpis);
    return true;
  }

  function zapisz(wpis) {
    const d = wpis.dane;
    for (let k = 0; k < wpis.lista.length; k++) {
      const r = wpis.lista[k], b = r.b, st = r.st, o = wpis.rek * k;
      d[o] = b.x; d[o + 1] = b.y; d[o + 2] = r.c; d[o + 3] = r.s;
      d[o + 4] = r.ziarno; d[o + 5] = r.stan; d[o + 6] = r.k; d[o + 7] = r.tryb;
      const w = st.wieze;
      if (r.tryb) {
        d[o + 8] = 0; d[o + 9] = 0; d[o + 10] = 0; d[o + 11] = 0;
        d[o + 15] = w.length ? w[0].th : st.th;
      } else {
        d[o + 8] = w[0]?.th ?? 0; d[o + 9] = w[1]?.th ?? 0; d[o + 10] = w[2]?.th ?? 0; d[o + 11] = w[3]?.th ?? 0;
        d[o + 15] = 0;
      }
      d[o + 12] = r.lx; d[o + 13] = r.ly; d[o + 14] = st.u;
      if (wpis.giety) { d[o + 16] = b.luk ? b.kappa : 0; d[o + 17] = b.luk ? b.yF : 0; d[o + 18] = 0; d[o + 19] = 0; }
    }
    wpis.geo.instanceCount = wpis.lista.length;
    wpis.mesh.visible = wpis.lista.length > 0;
    if (wpis.lista.length) zbierzZakres(wpis.bufor, 0, wpis.rek * wpis.lista.length);
  }

  const _z = [0, 0], _zs = [0, 0];
  const brudne = new Set();
  const maxKat = (st) => { let m = 0; for (let k = 0; k < st.wieze.length; k++) if (st.wieze[k].th > m) m = st.wieze[k].th; return m; };
  const leza = (st) => { for (let k = 0; k < st.wieze.length; k++) if (st.wieze[k].faza !== 2) return false; return true; };
  /** Klatka: dynamika przewrotów, uderzenia wież w grunt (pył — `naUderzenie`), rekordy instancji. */
  function klatka(dt) {
    if (!aktywne.length) return;
    for (let i = aktywne.length - 1; i >= 0; i--) {
      const r = aktywne[i], st = r.st;
      const przed = st.ladowania;
      krokPrzewrotu(st, Math.min(dt, 1 / 30));
      // osmalony (stan 1), gdy już się przechyla albo osiada; spalony (2) po zgnieceniu do połowy — pył zakrywa zmianę barwy
      if (r.stan === 0 && (st.u > 0.15 || st.th > 0.25 || maxKat(st) > 0.25)) r.stan = 1;
      if (st.u > 0.5) r.stan = 2;
      if (st.ladowania > przed && api.naUderzenie) {
        for (let k = 0; k < st.wieze.length; k++) {
          const w = st.wieze[k];
          if (w.faza === 0 || w._zgl) continue;
          w._zgl = true;
          // środek leżącej wieży: zawias + kierunek upadku × L / 2 (świat)
          const cz = r.cz[k];
          const x0 = cz.x0 ?? r.wpis.bb.min.x, y0 = cz.y0 ?? r.wpis.bb.min.y, x1 = cz.x1 ?? r.wpis.bb.max.x, y1 = cz.y1 ?? r.wpis.bb.max.y;
          zawiasProstokata(x0, y0, x1, y1, r.lx, r.ly, _z);
          const mx = _z[0] + r.lx * w.L * 0.5, my = _z[1] + r.ly * w.L * 0.5;
          const fx = r.c * r.lx - r.s * r.ly, fy = r.s * r.lx + r.c * r.ly;
          zModelu(r.b, mx, my, _zs);            // budynek gięty — środek leżącej wieży po łuku
          api.naUderzenie(r.b, _zs[0], _zs[1], Math.max(4, w.zc * 0.5), fx, fy, w.L, Math.max(x1 - x0, y1 - y0));
          stat.uderzenia++;
        }
      }
      brudne.add(r.wpis);
      if (st.u >= 1 && leza(st)) aktywne.splice(i, 1);
    }
    for (const w of brudne) zapisz(w);
    brudne.clear();
  }

  /** Odbudowa (O): instancje znikają; katalog i partie miasta przywraca `zn.odbuduj`. */
  function odbuduj() {
    aktywne.length = 0;
    for (const w of modele.values()) { w.lista.length = 0; zapisz(w); }
  }

  const api = {
    siatki, dodaj, klatka, odbuduj, naUderzenie,
    /** Rozgrzewka pod kurtyną: każda siatka z dwiema instancjami daleko pod gruntem (pass sceny i cienia). Zwraca przywrócenie. */
    rozgrzewka() {
      for (const w of modele.values()) {
        const d = w.dane;
        for (let k = 0; k < 2; k++) {
          const o = w.rek * k;
          d.fill(0, o, o + w.rek);
          d[o + 2] = 1; d[o + 3] = 0; d[o] = 0; d[o + 1] = 0;
          d[o + 12] = 1;
        }
        // daleko pod gruntem: przesunięcie przez z — rekord nie ma z, więc na skraj świata (poza kadrem i bryłą cienia)
        d[0] = 1e7; d[w.rek] = 1e7;
        w.bufor.needsUpdate = true;
        w.geo.instanceCount = 2;
        w.mesh.visible = true;
      }
      return () => { for (const w of modele.values()) zapisz(w); };
    },
    stats: () => ({ ...stat, aktywne: aktywne.length, instancje: [...modele.values()].reduce((a, w) => a + w.lista.length, 0) }),
  };
  return api;
}
