// Bryły mechanizacji okrętów: klapy hamulcowe z wnękami, siłowniki i osłony silników (bez karty: testy i podgląd w Node). Barwa PAINT i PANEL
// to barwa poszycia z instancji, reszta to stal. Układ klap: `src/okrety-szkielet/klapy.js`, osłony: `ciagWsteczny.js`.
import { MeshBuilder3D, SHIP3D_MAT as M, octPoly } from '../ships3d/meshBuilder3D.js';

/**
 * Hamulec wzorcowy [m]; instancja skaluje go do swojej klapy. Zawias w początku układu, `zawias` nad poszyciem, wolny brzeg
 * w −X, wierzch w +Z. `schowek` — o tyle całość siedzi pod poszyciem, gdy klapa jest zamknięta. Siłownik: rozstaw y, podstawa
 * i punkt na klapie [wzdłuż, w głąb].
 */
export const HAMULEC = Object.freeze({ dl: 64, szer: 48, zawias: 2.8, schowek: 11, silownik: Object.freeze({ y: 13, dol: [-9, -1.5], klapa: [-38, -2] }) });

/** Ruchoma płyta: szczeliny jak w hamulcu aerodynamicznym, żebra od spodu, światła na wolnym brzegu. */
export function plytaHamulca() {
  const b = new MeshBuilder3D(), dziury = [];
  for (const x of [-20, -40]) for (const y of [-15, 0, 15]) dziury.push(octPoly(x - 7, y - 2.9, x + 7, y + 2.9, 2.2));
  b.slab([[-1, -23.4], [-1, 23.4], [-55, 23.4], [-63.6, 15], [-63.6, -15], [-55, -23.4]], dziury, -0.7, 1.4,
    { mat: M.PAINT, wallMat: M.STEEL, bevelMat: M.PANEL, bevel: 0.6, bottom: true, bottomMat: M.STEEL });
  // pas ostrzegawczy przy wolnym brzegu, z wierzchu i od spodu
  b.box(-52.5, 0, 1.55, 3.2, 40, 0.5, { mat: M.TRIM });
  for (const y of [-21.4, -7.5, 7.5, 21.4]) b.prism([[-3, y - 0.9], [-3, y + 0.9], [-54, y + 0.9], [-54, y - 0.9]], -3.8, -0.6, { mat: M.METAL, bottom: true });
  for (const x of [-8, -30, -51]) b.box(x, 0, -1.9, 1.6, 42, 2.6, { mat: M.METAL });
  for (const s of [-1, 1]) {
    b.box(-38, 13 * s, -1.9, 5, 4.6, 3, { mat: M.BRIGHT });
    b.box(-60.8, 9 * s, 1.55, 1.7, 8.5, 0.9, { mat: M.E_AMBER });
  }
  for (const y of [-17, 0, 17]) b.cylinder([0, y - 3.8, 0], [0, y + 3.8, 0], 2, 2, { mat: M.METAL, seg: 10 });
  return b;
}

/** Wnęka: rama, ciemne dno z wręgami, przewody i lampki. Z = 0 na poszyciu. */
export function wnekaHamulca() {
  const b = new MeshBuilder3D();
  b.slab(octPoly(-68, -27.6, 5, 27.6, 5), [octPoly(-65, -24.7, 2.6, 24.7, 3)], -9, 4.6, { mat: M.PAINT, wallMat: M.STEEL, bevelMat: M.PANEL, bevel: 1 });
  b.box(-31.3, 0, -0.1, 67, 49, 1, { mat: M.DARK });
  for (const x of [-15, -28, -41, -54]) b.box(x, 0, 0.8, 1.8, 48, 1.3, { mat: M.METAL });
  for (const s of [-1, 1]) {
    b.box(-31, 20.5 * s, 0.9, 62, 1.7, 1.5, { mat: M.STEEL });
    b.box(-9, 13 * s, 1.1, 6, 5, 2.4, { mat: M.STEEL });
    b.cylinder([-63, 5.2 * s, 1.4], [0, 5.2 * s, 1.4], 0.75, 0.75, { mat: M.BRIGHT, seg: 6 });
    b.box(-1.2, 9 * s, 1.5, 1.2, 9, 1, { mat: M.E_AMBER });
  }
  return b;
}

/** Siłownik: tuleja i tłoczysko o długości 1 wzdłuż +X, promień 1. */
export function tuleja() { const b = new MeshBuilder3D(); b.cylinder([0, 0, 0], [1, 0, 0], 1, 1, { mat: M.STEEL, seg: 10 }); b.cylinder([0.93, 0, 0], [1, 0, 0], 1.25, 1.25, { mat: M.DARK, seg: 10 }); return b; }
export function tloczysko() { const b = new MeshBuilder3D(); b.cylinder([0, 0, 0], [1, 0, 0], 1, 1, { mat: M.BRIGHT, seg: 8 }); return b; }

/**
 * Osłona silnika w promieniach wylotu: `ile` płatków na pierścieniu o promieniu `promien`. Pierścień wysuwa się z kadłuba
 * o `schowek` + `wysuw`, a płatki o długości `dl` składają się o `kat` w stożek, który zamyka wylot.
 */
export const PLATKI = Object.freeze({ ile: 12, promien: 1.1, dl: 1.2, kat: 1.13, wysuw: 0.52, schowek: 1.0 });

/** Jeden płatek: zawias w początku, wolny koniec w +X (od rufy), na zewnątrz +Z. Gruba żaroodporna blacha w trzech nakładkach. */
export function platekSilnika() {
  const b = new MeshBuilder3D(), P = PLATKI, w = P.promien * Math.tan(Math.PI / P.ile) * 1.02, k = 0.05;
  const pol = x => w + (k - w) * (x + 0.04) / (P.dl + 0.04);      // pół szerokości klina w miejscu x
  b.prism([[-0.04, -w], [P.dl, -k], [P.dl, k], [-0.04, w]], -0.045, 0.015, { mat: M.DARK, wallMat: M.STEEL, bottom: true, bottomMat: M.DARK });
  // Nakładki zachodzą na siebie jak łuska; zewnętrzna w farbie okrętu, dwie bliżej osi z okopconego metalu.
  for (const [x0, x1, h, mat] of [[0.05, 0.42, 0.085, M.PAINT], [0.45, 0.8, 0.07, M.PANEL], [0.83, 1.13, 0.055, M.PANEL]]) {
    const a = pol(x0) * 0.9, c = pol(x1) * 0.88;
    b.prism([[x0, -a], [x1, -c], [x1, c], [x0, a]], 0.01, h, { mat, wallMat: M.STEEL, bevelMat: M.STEEL, bevel: 0.02 });
  }
  // dźwignia od zawiasu do środka płatka
  b.prism([[0, -0.045], [0.62, -0.022], [0.62, 0.022], [0, 0.045]], 0.08, 0.14, { mat: M.METAL, wallMat: M.STEEL, bevel: 0.014 });
  b.cylinder([0.6, -0.05, 0.09], [0.6, 0.05, 0.09], 0.032, 0.032, { mat: M.BRIGHT, seg: 8 });
  b.cylinder([0, -w * 0.8, 0], [0, w * 0.8, 0], 0.05, 0.05, { mat: M.METAL, seg: 8 });
  return b;
}

/** Pierścień z wręgami: niesie płatki, a między wręgami gaz uchodzi do przodu. Oś +X (od rufy). */
export function pierscienSilnika() {
  const b = new MeshBuilder3D(), P = PLATKI, r = P.promien, n = 48, a = r - 0.05, c = r + 0.075, x0 = -0.11, x1 = 0.02;
  const q = (x, R, t) => [x, R * Math.cos(t), R * Math.sin(t)];
  b.tubeX(x0, x1, 0, 0, c, c, { mat: M.PAINT, seg: n, capA: false, capB: false });
  for (let i = 0; i < n; i++) {
    const u = i / n * 2 * Math.PI, v = (i + 1) / n * 2 * Math.PI;
    b.face([q(x1, a, u), q(x1, c, u), q(x1, c, v), q(x1, a, v)], M.STEEL, [1, 0, 0]);
    b.face([q(x0, a, u), q(x0, a, v), q(x0, c, v), q(x0, c, u)], M.STEEL, [-1, 0, 0]);
    b.face([q(x0, a, u), q(x1, a, u), q(x1, a, v), q(x0, a, v)], M.DARK, [0, -Math.cos(u), -Math.sin(u)]);
  }
  for (let i = 0; i < P.ile; i++) b.with(m => m.rotateX((i + 0.5) / P.ile * 2 * Math.PI), () => b.box(-0.5, 0, r - 0.01, 0.84, 0.07, 0.07, { mat: M.STEEL }));
  return b;
}

/**
 * Osłona dyszy szczelinowej (Mars: 56 × 148) w połowach szerokości ramy: rama o połowie wysokości H, a w niej dwie kolumny
 * po `rzedow` skrzydeł na zawiasach przy dłuższych bokach. Skrzydła składają się do środka o `PLATKI.kat` jak drzwi; końce
 * szczeliny zakrywają stałe, ukośne zwieńczenia. `szer` i `wys` — rama względem wylotu (mieści się w gardzieli).
 */
export const SKRZYDLA = Object.freeze({ rzedow: PLATKI.ile / 2, szer: 0.87, wys: 0.95, zawias: 0.93, dl: 0.93 / Math.sin(PLATKI.kat) - 0.012, naroze: 0.28, wysuw: 0.5, schowek: 1.1 });
/** Połowa wysokości ramy i połowa wysokości jednego skrzydła dla szczeliny o proporcji `prop`. */
export function wymiarySzczeliny(prop) { const H = SKRZYDLA.wys * prop / SKRZYDLA.szer; return { H, w: (H - SKRZYDLA.naroze) / SKRZYDLA.rzedow }; }

/** Jedno skrzydło: zawias w początku wzdłuż Y, wolny koniec w +X (od rufy), na zewnątrz +Z. Blacha i nakładki jak w płatku. */
export function skrzydloSzczeliny(prop) {
  const b = new MeshBuilder3D(), D = SKRZYDLA.dl, w = wymiarySzczeliny(prop).w * 0.985;
  b.prism([[-0.03, -w], [D, -w], [D, w], [-0.03, w]], -0.05, 0.015, { mat: M.DARK, wallMat: M.STEEL, bottom: true, bottomMat: M.DARK });
  for (const [x0, x1, h, mat] of [[0.07, 0.4, 0.085, M.PAINT], [0.43, 0.7, 0.07, M.PANEL], [0.73, 0.95, 0.055, M.PANEL]])
    b.prism([[x0, -0.9 * w], [x1, -0.9 * w], [x1, 0.9 * w], [x0, 0.9 * w]], 0.01, h, { mat, wallMat: M.STEEL, bevelMat: M.STEEL, bevel: 0.02 });
  for (const s of [-0.5, 0.5]) {
    b.prism([[0, s * w - 0.04], [0.6, s * w - 0.022], [0.6, s * w + 0.022], [0, s * w + 0.04]], 0.08, 0.135, { mat: M.METAL, wallMat: M.STEEL, bevel: 0.012 });
    b.cylinder([0.58, s * w - 0.05, 0.09], [0.58, s * w + 0.05, 0.09], 0.032, 0.032, { mat: M.BRIGHT, seg: 8 });
  }
  b.box(D - 0.02, 0, 0.012, 0.04, 2 * w, 0.06, { mat: M.STEEL });
  b.cylinder([0, -w * 0.9, 0], [0, w * 0.9, 0], 0.045, 0.045, { mat: M.METAL, seg: 8 });
  return b;
}

/** Rama szczeliny ze ściętymi narożami, wręgami do gardzieli i zwieńczeniami obu końców. Oś +X (od rufy). */
export function ramaSzczeliny(prop) {
  const b = new MeshBuilder3D(), { H } = wymiarySzczeliny(prop), c = SKRZYDLA.naroze, x0 = -0.13, x1 = 0.02;
  const obrys = (y, z, n) => [[y, z - n], [y - n, z], [n - y, z], [-y, z - n], [-y, n - z], [n - y, -z], [y - n, -z], [y, n - z]];
  const A = obrys(1, H, c), B = obrys(0.9, H - 0.1, c - 0.04), q = (x, p) => [x, p[0], p[1]];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, n = [0, A[i][0] + A[j][0], (A[i][1] + A[j][1]) / H];
    b.face([q(x0, A[i]), q(x1, A[i]), q(x1, A[j]), q(x0, A[j])], M.PAINT, n);
    b.face([q(x1, A[i]), q(x1, B[i]), q(x1, B[j]), q(x1, A[j])], M.STEEL, [1, 0, 0]);
    b.face([q(x0, A[i]), q(x0, B[i]), q(x0, B[j]), q(x0, A[j])], M.STEEL, [-1, 0, 0]);
    b.face([q(x0, B[i]), q(x1, B[i]), q(x1, B[j]), q(x0, B[j])], M.DARK, [0, -n[1], -n[2]]);
  }
  const szczyt = SKRZYDLA.dl * Math.cos(PLATKI.kat) + 0.05;
  for (const s of [-1, 1]) {
    const z = s * (H - c), P = [szczyt, 0, z], a = [x1, 1, z], e = [x1, 1 - c, s * H], f = [x1, c - 1, s * H], g = [x1, -1, z];
    b.face([a, e, P], M.PAINT, [1, 1, s]); b.face([e, f, P], M.PANEL, [1, 0, s]); b.face([f, g, P], M.PAINT, [1, -1, s]);
    b.face([a, P, g], M.DARK, [0, 0, -s]);
    for (const k of [a, e, f, g]) b.cylinder(k, P, 0.028, 0.028, { mat: M.STEEL, seg: 6 });
    for (const y of [-0.42, 0.42]) b.box(-0.55, y, s * (H - 0.05), 0.86, 0.09, 0.07, { mat: M.STEEL });
    for (const k of [-0.98, -0.33, 0.33, 0.98]) b.box(-0.55, 0.95 * s, k * (H - c), 0.86, 0.07, 0.09, { mat: M.STEEL });
  }
  return b;
}

const BARWY = new WeakMap();
/**
 * Barwy poszycia modelu `d`: odcinki wierzchołków jednej barwy w numeracji `glb.trafienia` ({ od, barwa: [r, g, b] liniowo albo null }) i średnia
 * pancerza. Raz na model. AGENT: pierwsze wywołanie musi być przed `oddajPartie`, bo potem barw wierzchołków już nie ma. Klapy okrętu wybranego
 * w F2 powstają dopiero w locie, dlatego `SwiatOkretow3D.poWczytaniu` woła to dla każdego modelu.
 */
export function barwyModelu(d) {
  if (!d.glb) return { od: [], barwa: [], srednia: [0.3, 0.32, 0.35] };
  let w = BARWY.get(d.glb);
  if (w) return w;
  const od = [], barwa = [], s = [0, 0, 0];
  let n = 0, baza = 0;
  for (const P of d.glb.partie || []) {
    const f = P.material?.pbrMetallicRoughness?.baseColorFactor, C = P.col;
    if (!f || P.material.emissiveFactor) { od.push(baza); barwa.push(null); baza += P.wierzcholki; continue; }
    for (let i = 0; i < P.wierzcholki; i++) {
      const j = i * 4;
      if (i && C[j] === C[j - 4] && C[j + 1] === C[j - 3] && C[j + 2] === C[j - 2]) continue;
      od.push(baza + i); barwa.push([f[0] * C[j] / 255, f[1] * C[j + 1] / 255, f[2] * C[j + 2] / 255]);
    }
    for (let i = 0; i < P.obj.length; i += 5) if (d.M.nazwa[P.obj[i]].startsWith('plyta__')) { n++; for (let q = 0; q < 3; q++) s[q] += f[q] * C[i * 4 + q] / 255; }
    baza += P.wierzcholki;
  }
  BARWY.set(d.glb, w = { od, barwa, srednia: n ? s.map(v => v / n) : [0.3, 0.32, 0.35] });
  return w;
}
function barwaWierzcholka({ od, barwa }, v) {
  let a = 0, b = od.length;
  while (b - a > 1) { const m = (a + b) >> 1; if (od[m] <= v) a = m; else b = m; }
  return barwa[a];
}

/**
 * Barwa poszycia (liniowo, [r, g, b]) pod każdą klapą z `hamulce`: w dziewięciu punktach bierze najwyższą blachę zwróconą na
 * zewnątrz, a z nich środkową co do jasności. Złota krawędź, szew ani ukryty podkład nie przebarwią klapy.
 */
export function barwyPoszycia(d, hamulce) {
  const L = d.obrys.x1 - d.obrys.x0, x0 = d.obrys.x0, KUBKOW = 64, kubki = Array.from({ length: KUBKOW }, () => []), dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
  const kubek = x => Math.min(KUBKOW - 1, Math.max(0, Math.floor((x - x0) / L * KUBKOW)));
  const W = hamulce.map(k => ({ k, h: new Float64Array(9).fill(-Infinity), c: Array.from({ length: 9 }, () => null), s: [dot(k.m, ...k.s), dot(k.os, ...k.s), dot(k.n, ...k.s)] }));
  for (const w of W) for (let i = kubek(w.k.s[0] - 0.6 * w.k.dl); i <= kubek(w.k.s[0] + 0.6 * w.k.dl); i++) kubki[i].push(w);
  const barwy = barwyModelu(d), T = d.glb?.trafienia;
  if (T) {
    const I = (T.zagiete || T).tri, X = T.pos;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, od = kubek(Math.min(X[a], X[b], X[c])), doo = kubek(Math.max(X[a], X[b], X[c]));
      for (let q = od; q <= doo; q++) for (const w of kubki[q]) {
        const { k, s } = w, ta = dot(k.m, X[a], X[a + 1], X[a + 2]) - s[0], tb = dot(k.m, X[b], X[b + 1], X[b + 2]) - s[0], tc = dot(k.m, X[c], X[c + 1], X[c + 2]) - s[0], r = 0.3 * k.dl;
        if ((ta < -r && tb < -r && tc < -r) || (ta > r && tb > r && tc > r)) continue;
        const ua = dot(k.os, X[a], X[a + 1], X[a + 2]) - s[1], ub = dot(k.os, X[b], X[b + 1], X[b + 2]) - s[1], uc = dot(k.os, X[c], X[c + 1], X[c + 2]) - s[1], v = 0.3 * k.szer;
        if ((ua < -v && ub < -v && uc < -v) || (ua > v && ub > v && uc > v)) continue;
        const pole = (tb - ta) * (uc - ua) - (tc - ta) * (ub - ua);       // > 0: ściana patrzy na zewnątrz (m × os = n)
        if (Math.abs(pole) < 1e-9) continue;
        const na = dot(k.n, X[a], X[a + 1], X[a + 2]) - s[2], nb = dot(k.n, X[b], X[b + 1], X[b + 2]) - s[2], nc = dot(k.n, X[c], X[c + 1], X[c + 2]) - s[2];
        for (let e = 0; e < 9; e++) {
          const t = (e % 3 - 1) * r, u = (Math.floor(e / 3) - 1) * v;
          const A = ((tb - t) * (uc - u) - (tc - t) * (ub - u)) / pole, C = ((tc - t) * (ua - u) - (ta - t) * (uc - u)) / pole, D = 1 - A - C;
          if (A < 0 || C < 0 || D < 0) continue;
          const h = A * na + C * nb + D * nc;
          if (h > w.h[e] && h < k.wys + 0.02 * L) { const rgb = barwaWierzcholka(barwy, I[i]); if (rgb) { w.h[e] = h; w.c[e] = rgb; } }
        }
      }
    }
  }
  const srednia = barwy.srednia, jasnosc = c => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2];
  return W.map(w => { const c = w.c.filter(Boolean).sort((a, b) => jasnosc(a) - jasnosc(b)); return c.length ? c[c.length >> 1] : srednia; });
}

/** Średnia barwa pancerza modelu (liniowo, [r, g, b]): farba osłon silnika ma pasować do okrętu. */
export function barwaPancerza(d) { return barwyModelu(d).srednia; }
