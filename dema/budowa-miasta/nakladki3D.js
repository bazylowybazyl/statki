// Budowa miasta — NAKŁADKI INTERFEJSU GRY (nie debug): podgląd drogi przed położeniem, znacznik przyciągnięcia,
// prowadnice odstępu standardowego, komórki, które obejmie wylanie albo prostokąt stref (barwy stref na ziemi —
// `dodajStrefe`, dziś nieużywane: barwę mają komórki, `komorki3D.js`). Jeden materiał (TSL, nieoświetlony,
// przezroczysty, bez zapisu głębi; barwa i krycie z atrybutu `kolor`) — wszystkie siatki dzielą pipeline. Siatki
// dynamiczne mają stałą pojemność; aktualizacja przepisuje bufory i zakres rysunku.
import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';
import { naTrojkaty } from '../../src/game/cityPlan/ksztalty.js';

const Z_STREF = 0.55, Z_PODGLADU = 0.75;

/** `wysokosc(x, y)` — grunt miasta na prawdziwym terenie [m]: nakładki idą za nim, a ich wysokości liczą się od niego. */
export function utworzNakladki({ wysokosc = null } = {}) {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.name = 'budowa: nakładka';
  const kolor = attribute('kolor', 'vec4');
  material.colorNode = kolor.rgb;
  material.opacityNode = kolor.a;
  material.forceSinglePass = true;
  material.side = THREE.DoubleSide;

  const grupa = new THREE.Group();
  grupa.name = 'budowa: nakładki';
  const strefy = new THREE.Group();
  strefy.name = 'nakładka stref';
  strefy.visible = false;
  grupa.add(strefy);
  const strefyMap = new Map();

  /** Siatka barwy strefy (trójkąty kształtu) — `barwa` [r, g, b] liniowo, krycie `a`. */
  function dodajStrefe(klucz, ksztalt, barwa, a = 0.42) {
    usunStrefe(klucz);
    let tr;
    try { tr = naTrojkaty(ksztalt, { tol: 0.25 }); } catch { return; }
    const nv = tr.pozycje.length / 2;
    if (!nv) return;
    const pos = new Float32Array(nv * 3), kol = new Float32Array(nv * 4);
    for (let i = 0; i < nv; i++) {
      pos[i * 3] = tr.pozycje[2 * i]; pos[i * 3 + 1] = tr.pozycje[2 * i + 1]; pos[i * 3 + 2] = Z_STREF;
      kol[i * 4] = barwa[0]; kol[i * 4 + 1] = barwa[1]; kol[i * 4 + 2] = barwa[2]; kol[i * 4 + 3] = a;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('kolor', new THREE.BufferAttribute(kol, 4));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? Uint32Array.from(tr.indeksy) : Uint16Array.from(tr.indeksy), 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.name = `strefa ${klucz}`;
    m.renderOrder = 5;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.updateMatrixWorld(true);
    strefy.add(m);
    strefyMap.set(klucz, m);
  }
  function usunStrefe(klucz) {
    const m = strefyMap.get(klucz);
    if (!m) return;
    strefy.remove(m);
    m.geometry.dispose();
    strefyMap.delete(klucz);
  }

  // — siatka dynamiczna: pas (łamana z szerokością po obu stronach albo z jednej) i pierścienie
  function dynamiczna(nazwa, maksV, maksI) {
    const pos = new Float32Array(maksV * 3), kol = new Float32Array(maksV * 4);
    const idx = new Uint32Array(maksI);
    const g = new THREE.BufferGeometry();
    const aP = new THREE.BufferAttribute(pos, 3), aK = new THREE.BufferAttribute(kol, 4), aI = new THREE.BufferAttribute(idx, 1);
    g.setAttribute('position', aP);
    g.setAttribute('kolor', aK);
    g.setIndex(aI);
    g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, material);
    m.name = nazwa;
    m.renderOrder = 6;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.updateMatrixWorld(true);
    grupa.add(m);
    let nv = 0, ni = 0;
    const api = {
      mesh: m,
      zacznij() { nv = 0; ni = 0; return api; },
      v(x, y, z, c) {
        if (nv >= maksV) return -1;
        pos[nv * 3] = x; pos[nv * 3 + 1] = y; pos[nv * 3 + 2] = wysokosc ? z + wysokosc(x, y) : z;
        kol[nv * 4] = c[0]; kol[nv * 4 + 1] = c[1]; kol[nv * 4 + 2] = c[2]; kol[nv * 4 + 3] = c[3];
        return nv++;
      },
      t(a, b, c) { if (a < 0 || b < 0 || c < 0 || ni + 3 > maksI) return; idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; },
      zakoncz() {
        aP.clearUpdateRanges(); aK.clearUpdateRanges(); aI.clearUpdateRanges();
        if (nv) { aP.addUpdateRange(0, nv * 3); aK.addUpdateRange(0, nv * 4); }
        if (ni) aI.addUpdateRange(0, ni);
        // Pusty podgląd nie ma czego wysłać, a bez zakresu poszedłby na kartę cały bufor.
        if (ni) { aP.needsUpdate = true; aK.needsUpdate = true; aI.needsUpdate = true; }
        g.setDrawRange(0, ni);
      }
    };
    return api;
  }
  const podglad = dynamiczna('podgląd drogi', 49152, 147456);

  /**
   * Pas wzdłuż łamanej `p` od przesunięcia `l0` do `l1` w lewo (ujemne — w prawo). Punkt [x, y, h] — pas podniesiony
   * o h (poziomy dróg: podgląd mostu na jego wysokości).
   */
  function pas(D, p, l0, l1, c, z = Z_PODGLADU) {
    if (p.length < 2) return;
    if (wysokosc) p = zageszczona(p);
    let pop = null;
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const zi = z + (p[i][2] || 0);
      const v0 = D.v(p[i][0] + nx * l0, p[i][1] + ny * l0, zi, c), v1 = D.v(p[i][0] + nx * l1, p[i][1] + ny * l1, zi, c);
      if (pop) { D.t(pop[0], pop[1], v1); D.t(pop[0], v1, v0); }
      pop = [v0, v1];
    }
  }
  /** Łamana z punktami co najwyżej 10 m: prosty odcinek inaczej przeciąłby wzgórze. */
  function zageszczona(p) {
    const out = [p[0]];
    for (let i = 1; i < p.length; i++) {
      const A = p[i - 1], B = p[i], n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 10));
      for (let k = 1; k <= n; k++) out.push([A[0] + (B[0] - A[0]) * k / n, A[1] + (B[1] - A[1]) * k / n, (A[2] || 0) + ((B[2] || 0) - (A[2] || 0)) * k / n]);
    }
    return out;
  }
  function pierscien(D, x, y, r0, r1, c, z = Z_PODGLADU, n = 40) {
    let pop = null, pierwszy = null;
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      const v = k < n ? [D.v(x + cs * r0, y + sn * r0, z, c), D.v(x + cs * r1, y + sn * r1, z, c)] : pierwszy;
      if (!pierwszy) pierwszy = v;
      if (pop) { D.t(pop[0], pop[1], v[1]); D.t(pop[0], v[1], v[0]); }
      pop = v;
    }
  }

  /** Wielokąt (komórka — wypukły albo prawie) wachlarzem ze środka. */
  function wielokatPodgladu(D, p, c, z) {
    if (p.length < 3) return;
    let sx = 0, sy = 0;
    for (const q of p) { sx += q[0]; sy += q[1]; }
    const s = D.v(sx / p.length, sy / p.length, z, c);
    const v = p.map((q) => D.v(q[0], q[1], z, c));
    for (let i = 0; i < v.length; i++) D.t(s, v[i], v[(i + 1) % v.length]);
  }

  /**
   * Podgląd: `drogi` [{ p, w, c }] — pasy drogi (oś + połowa szerokości), `znaczniki` [{ x, y, r, c, grubosc? }] — pierścienie
   * (`grubosc` — część promienia),
   * `pasy` [{ p, l0, l1, c }] — pas jednostronny, `elipsy` [{ x, y, a, b, obrot, w, c }], `wielokaty` [{ p, c }] —
   * komórki, które obejmie wylanie albo prostokąt.
   */
  function ustawPodglad({ drogi = [], znaczniki = [], pasy = [], elipsy = [], wielokaty = [] } = {}) {
    podglad.zacznij();
    for (const w of wielokaty) wielokatPodgladu(podglad, w.p, w.c, Z_PODGLADU - 0.1);
    for (const d of drogi) pas(podglad, d.p, -d.w, d.w, d.c);
    for (const q of pasy) pas(podglad, q.p, q.l0, q.l1, q.c, Z_PODGLADU - 0.05);
    for (const s of znaczniki) pierscien(podglad, s.x, s.y, s.r * (1 - (s.grubosc ?? 0.28)), s.r, s.c, Z_PODGLADU + 0.05 + (s.z || 0));
    for (const e of elipsy) {
      const n = 48, c = Math.cos(e.obrot || 0), s = Math.sin(e.obrot || 0);
      const p = [];
      for (let k = 0; k <= n; k++) { const t = (k / n) * Math.PI * 2, lx = Math.cos(t) * e.a, ly = Math.sin(t) * e.b; p.push([e.x + lx * c - ly * s, e.y + lx * s + ly * c]); }
      pas(podglad, p, -e.w, e.w, e.c);
    }
    podglad.zakoncz();
  }

  /** Rozgrzewka: strefy i podgląd widoczne z trójkątem zastępczym na czas kompilacji; zwraca przywrócenie. */
  function rozgrzewka() {
    const bylo = strefy.visible;
    strefy.visible = true;
    dodajStrefe('__rozgrzewka', { t: 'kolo', x: 1e5, y: 1e5, r: 10 }, [1, 1, 1]);
    ustawPodglad({ znaczniki: [{ x: 1e5, y: 1e5, r: 10, c: [1, 1, 1, 0.5] }] });
    return () => { usunStrefe('__rozgrzewka'); strefy.visible = bylo; ustawPodglad({}); };
  }

  return {
    grupa, material, dodajStrefe, usunStrefe, ustawPodglad, rozgrzewka,
    pokazStrefy: (v) => { strefy.visible = !!v; },
    stats: () => ({ strefy: strefyMap.size, widoczne: strefy.visible })
  };
}
