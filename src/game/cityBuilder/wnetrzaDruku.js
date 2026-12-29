// WNĘTRZE BUDYNKU W DRUKU (zlecenie użytkownika 2026-12-28: „modele sa puste - wydmuszki - widac to na drukowaniu, powinny miec
// wnetrze”). Czysty moduł: z przekrojów modelu (`tn2/wnetrza.json`, `scripts/budowa-wnetrza.mjs`) i ziarna budynku układa piętro
// ze stropem, korytarzem, mieszkaniami, klatką schodową i windą; w hali słupy, belki i posadzkę.
//
// Piętra wnętrza mają wysokość przejazdu głowicy (`warstwa / pieter`), nie okien: skończona warstwa odsłania wtedy zawsze pokoje ze
// ścianami, a nie goły strop. Rysuje je `dema/budowa-miasta/wnetrza3D.js`, tylko dla budynków w druku i tylko przy bieżącej warstwie.
//
// Każdy element to graniastosłup: pas y0…y1 × z0…z1, którego końce w x biegną od (xa0, xb0) przy y0 do (xa1, xb1) przy y1.

/** Rodzaje elementów (barwa w materiale). */
export const ELEMENT = Object.freeze({ strop: 0, dzialowa: 1, korytarz: 2, trzon: 3, schody: 4, slup: 5, mokra: 6, meble: 7 });
/** Liczb na element: y0, y1, z0, z1, xa0, xb0, xa1, xb1, numer druku, rodzaj, ziarno 0…1, wolne. */
export const LICZB_ELEMENTU = 12;
const STROP = 0.24, SCIANA = 0.16, NOSNA = 0.26, DRZWI = 1.05;

/** Mieszanka liczb całkowitych → 0…1 (bez stanu: ten sam pokój wychodzi tak samo przy każdym pytaniu). */
export function los(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Wnętrze modelu `M` (wpis `modele` pliku przekrojów): `poziomy` — granice pięter od 0 do szczytu [m] (`planDruku(…).pietra`), `ziarno` — liczba całkowita, `luk` — dom gięty (dłuższe elementy dzielą się). */
export function utworzWnetrze(M, { poziomy, ziarno = 1, luk = false }) {
  const pieter = poziomy.length - 1, dm = 0.1;
  let hP = 3;                               // wysokość układanego piętra
  let out = null, o = 0, nr = 1, pelne = false;
  function prism(y0, y1, z0, z1, xa0, xb0, xa1, xb1, rodzaj, z) {
    if (z1 - z0 < 0.04) return;          // nadproże nad niskim stropem
    const n = luk ? Math.max(1, Math.ceil(Math.max(xb0 - xa0, xb1 - xa1) / 6)) : 1;
    for (let k = 0; k < n; k++) {
      if (o + LICZB_ELEMENTU > out.length) { pelne = true; return; }
      const a = k / n, b = (k + 1) / n;
      out[o] = y0; out[o + 1] = y1; out[o + 2] = z0; out[o + 3] = z1;
      out[o + 4] = xa0 + (xb0 - xa0) * a; out[o + 5] = xa0 + (xb0 - xa0) * b; out[o + 6] = xa1 + (xb1 - xa1) * a; out[o + 7] = xa1 + (xb1 - xa1) * b;
      out[o + 8] = nr; out[o + 9] = rodzaj; out[o + 10] = z; out[o + 11] = 0;
      o += LICZB_ELEMENTU;
    }
  }
  /** Przekrój na wysokości `z` [m]. */
  function przekroj(z) {
    let best = M.pietra[0], d0 = Infinity;
    for (const p of M.pietra) { const d = z < p.od * dm ? p.od * dm - z : z > p.do * dm ? z - p.do * dm : 0; if (d < d0) { d0 = d; best = p; } }
    return best;
  }
  /** Skrzydło: `u` wzdłuż, `v` w poprzek. */
  function mieszkania([x0, x1, y0, y1], ws, z0, z1, i) {
    const wzdluzX = x1 - x0 >= y1 - y0, L = wzdluzX ? x1 - x0 : y1 - y0, V = wzdluzX ? y1 - y0 : x1 - x0, zs = z0 + STROP;
    const kladz = (u0, u1, v0, v1, a, b0, rodzaj, z) => { const b = Math.min(b0, z1); if (u1 - u0 > 0.05 && v1 - v0 > 0.05) { if (wzdluzX) prism(y0 + v0, y0 + v1, a, b, x0 + u0, x0 + u1, x0 + u0, x0 + u1, rodzaj, z); else prism(y0 + u0, y0 + u1, a, b, x0 + v0, x0 + v1, x0 + v0, x0 + v1, rodzaj, z); } };
    // korytarze: wąskie skrzydło — przy tylnej ścianie, zwykłe — środkiem, głębokie — dwa wokół trzonu
    const kor = V < 7 ? [] : V < 11 ? [[V - 1.9, V - 0.1]] : V < 24 ? [[V / 2 - 0.9, V / 2 + 0.9]] : [[V / 2 - 5.4, V / 2 - 3.6], [V / 2 + 3.6, V / 2 + 5.4]];
    const pasy = [];
    let od = 0;
    for (const [a, b] of kor) { if (a - od > 2) pasy.push([od, a, 1]); od = b; }
    if (V - od > 2) pasy.push([od, V, kor.length ? 0 : 2]);
    const srodkowy = kor.length === 2 ? 1 : -1;
    for (const [p, [v0, v1, drzwiZ]] of pasy.entries()) {
      const D = v1 - v0, trzonowy = p === srodkowy;
      // szerokość mieszkań z ziarna budynku, ta sama na każdym piętrze
      let u = 0;
      for (let k = 0; u < L - 1; k++) {
        const h = los(ziarno, ws * 31 + p, k), maTrzon = D > 5.6 && (trzonowy ? k % 2 === 0 : p === 0 && kor.length > 0 && (k === (L > 40 ? 2 : L > 18 ? 1 : 0) || (k > 2 && k % 5 === 2)));
        const szer = trzonowy ? 7 + 5 * h : Math.max(5.8 + 3.4 * h, maTrzon ? 6.4 : 0);
        let u1 = Math.min(L, u + szer);
        if (L - u1 < 4) u1 = L;
        const z = los(ziarno + i, ws * 31 + p, k);
        if (u1 < L) kladz(u1 - NOSNA / 2, u1 + NOSNA / 2, v0, v1, zs, z1, ELEMENT.dzialowa, h);
        // ściana korytarza z drzwiami
        const dz = u + 0.5 + h * Math.max(0, u1 - u - 2 * DRZWI - 1);
        const naKor = (v) => { kladz(u, dz, v - SCIANA / 2, v + SCIANA / 2, zs, z1, ELEMENT.korytarz, h); kladz(dz + DRZWI, u1, v - SCIANA / 2, v + SCIANA / 2, zs, z1, ELEMENT.korytarz, h); kladz(dz, dz + DRZWI, v - SCIANA / 2, v + SCIANA / 2, zs + 2.1, z1, ELEMENT.korytarz, h); };
        if (drzwiZ === 1) naKor(v1);
        if ((drzwiZ === 0 || trzonowy) && kor.length) naKor(v0);
        // trzon ma 5,4 m szerokości: w węższym (ostatnim) mieszkaniu wystawałby za ścianę domu
        const trzon = maTrzon && u1 - u > 6.1;
        if (trzon) {
          // klatka schodowa i winda przy korytarzu
          const a = trzonowy ? v0 + 0.6 : v1 - 5.4, b = trzonowy ? v1 - 0.6 : v1 - 0.2, s = u + 0.5;
          for (const t of [s, s + 2.7, s + 5.1]) kladz(t, t + NOSNA, a, b, zs, z1, ELEMENT.trzon, 0.5);
          kladz(s, s + 5.1 + NOSNA, a, a + NOSNA, zs, z1, ELEMENT.trzon, 0.5);
          for (let q = 0; q < 6; q++) kladz(s + 0.3, s + 1.5, a + 0.5 + q * 0.62, a + 1.1 + q * 0.62, zs, zs + (hP - STROP) * (q + 1) / 12, ELEMENT.schody, 0.5);
          kladz(s + 1.5, s + 2.7, a + 0.5, a + 1.7, zs + (hP - STROP) * 0.5, zs + (hP - STROP) * 0.5 + 0.18, ELEMENT.schody, 0.5);
          kladz(s + 3.1, s + 4.9, b - 2.1, b - 0.3, zs, zs + 2.3, ELEMENT.slup, 0.2);
        } else if (D > 4 && u1 - u > 4) {
          // łazienka przy korytarzu, pokoje przy oknach
          const przyKor = drzwiZ === 1 ? 1 : 0, m = u + (u1 - u) * (0.42 + 0.16 * z), w = Math.min(2.3, D * 0.4), lz = z < 0.5 ? u + 0.13 : u1 - 2.1 - 0.13;
          const va = przyKor ? v1 - w : v0, vb = przyKor ? v1 : v0 + w, granica = przyKor ? va : vb;
          kladz(lz, lz + 2.1, granica - SCIANA / 2, granica + SCIANA / 2, zs, z1, ELEMENT.dzialowa, z);
          kladz(z < 0.5 ? lz + 2.1 : lz - SCIANA, z < 0.5 ? lz + 2.1 + SCIANA : lz, va, vb, zs, z1, ELEMENT.dzialowa, z);
          kladz(lz, lz + 2.1, va + 0.1, vb - 0.1, zs, zs + 0.05, ELEMENT.mokra, z);
          const g0 = przyKor ? v0 : granica + 1.1, g1 = przyKor ? granica - 1.1 : v1;
          kladz(m - SCIANA / 2, m + SCIANA / 2, g0, g1, zs, z1, ELEMENT.dzialowa, z);
          // łóżko i stół: bez nich pokoje wyglądają jak kratka
          const okno = przyKor ? v0 : v1, dol = (a, b) => (przyKor ? [okno + a, okno + b] : [okno - b, okno - a]);
          const [l0, l1] = dol(0.5, 2.5), [t0, t1] = dol(0.9, 1.8);
          if (m - u > 2.6) kladz(u + 0.4, u + 2.0, l0, l1, zs, zs + 0.5, ELEMENT.meble, z);
          if (u1 - m > 2.4) kladz(m + 0.8, m + 2.1, t0, t1, zs, zs + 0.75, ELEMENT.meble, 1 - z);
        }
        u = u1;
      }
    }
  }
  function hala([x0, x1, y0, y1], ws, z0, z1, i) {
    const nx = Math.max(1, Math.round((x1 - x0) / 9)), ny = Math.max(1, Math.round((y1 - y0) / 12)), dx = (x1 - x0 - 0.8) / nx, dy = (y1 - y0 - 0.8) / ny;
    for (let a = 0; a <= nx; a++) for (let b = 0; b <= ny; b++) { const x = x0 + 0.4 + a * dx, y = y0 + 0.4 + b * dy; prism(y - 0.35, y + 0.35, z0, z1, x - 0.35, x + 0.35, x - 0.35, x + 0.35, ELEMENT.slup, 0.5); }
    // rygle pod stropem co drugie piętro, tor suwnicy wzdłuż
    if (i % 2 === 1 || i === pieter - 1) for (let a = 0; a <= nx; a++) { const x = x0 + 0.4 + a * dx; prism(y0 + 0.4, y1 - 0.4, z1 - 0.7, z1, x - 0.22, x + 0.22, x - 0.22, x + 0.22, ELEMENT.slup, 0.8); }
    if (i % 2 === 1) for (let b = 0; b <= ny; b++) { const y = y0 + 0.4 + b * dy; prism(y - 0.2, y + 0.2, z1 - 0.45, z1, x0 + 0.4, x1 - 0.4, x0 + 0.4, x1 - 0.4, ELEMENT.slup, 0.3); }
    if (i === 0) for (let k = 0; k < Math.min(24, nx * ny * 2); k++) {
      const s = 1.5 + 2.5 * los(ziarno, ws + 13, k), dx = x1 - x0 - 2 - s, dy = y1 - y0 - 2 - s;
      if (dx < 0 || dy < 0) continue;
      const x = x0 + 1 + los(ziarno, ws, k) * dx, y = y0 + 1 + los(ziarno, ws + 7, k) * dy;
      prism(y, y + s * 0.7, z0 + STROP, Math.min(z1, z0 + STROP + 0.8 + s * 0.4), x, x + s, x, x + s, ELEMENT.meble, los(ziarno, ws + 17, k));
    }
  }
  return {
    pieter,
    /** Elementy piętra `i` do `bufor` od pozycji `od`; `numer` — numer druku. Zwraca nową pozycję (nie więcej niż pojemność). */
    pietro(i, bufor, od, numer) {
      out = bufor; o = od; nr = numer; pelne = false;
      const z0 = poziomy[i], z1 = poziomy[i + 1], p = przekroj((z0 + z1) * 0.5);
      hP = z1 - z0;
      // `M.h` to także maszty i urządzenia: piętro kończy się pod dachem swojego skrzydła, inaczej ściany przebijały dach
      if (i > 0 && z0 + 1.4 > p.dach * dm) return o;
      if (!M.hala || i === 0) for (const [a, b, xa, xb, xc, xd] of p.obrys) prism(a * dm, b * dm, z0, z0 + STROP, xa * dm, xb * dm, xc * dm, xd * dm, ELEMENT.strop, los(ziarno, i, 0));
      p.skrzydla.forEach((s, k) => { const gora = Math.min(z1 - 0.02, s[4] * dm - 0.35); if (gora - z0 > 1.4) (M.hala ? hala : mieszkania)(s.map((q) => q * dm), k, z0, gora, i); });
      return o;
    },
    /** Czy ostatnie piętro nie zmieściło się w buforze. */
    get pelne() { return pelne; }
  };
}
