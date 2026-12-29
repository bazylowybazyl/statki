// PAKOWANIE WIERZCHOŁKÓW próbnej dzielnicy (czyste): te same atrybuty co u buildera, tylko w mniejszych typach i bez powtórzeń. Grunt 1,3 mln trójkątów zajmował 99 MB, po spakowaniu ok. 40.
const bajt = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127);
export function normalne8(n, ile) { const w = new Int8Array(4 * ile); for (let i = 0; i < ile; i++) for (let k = 0; k < 3; k++) w[4 * i + k] = bajt(n[3 * i + k]); return w; }

/**
 * Kawałek gruntu buildera → części po ćwiartce kawałka: { p (metry dzielnicy), n, pow, noc, idx, srodek, promien }. Normalna i nocne światło w bajtach: plamy latarń liczy pole światła,
 * więc z `noc` zostają linie świetlne (do 1) i znak czwartej liczby, po którym materiał poznaje drogę. Jednakowe wierzchołki sklejają się w jeden.
 * `naKoniec` — rodzaj, którego trójkąty idą na koniec indeksu (`bezKonca` — ile rogów jest przed nimi): krawężników z daleka nie widać, a to co trzeci trójkąt.
 */
export function spakujGrunt(k, bok = 500, naKoniec = -1) {
  const T = k.indeksy.length / 3, czesci = new Map();
  for (let t = 0; t < T; t++) { const [a, b, c] = [0, 1, 2].map((q) => k.indeksy[3 * t + q]), x = (k.pozycje[3 * a] + k.pozycje[3 * b] + k.pozycje[3 * c]) / 3 + k.ox, y = (k.pozycje[3 * a + 1] + k.pozycje[3 * b + 1] + k.pozycje[3 * c + 1]) / 3 + k.oy, kl = Math.floor(x / bok) * 4096 + Math.floor(y / bok); if (!czesci.has(kl)) czesci.set(kl, []); czesci.get(kl).push(a, b, c); }
  const wy = []; for (const wszystkie of czesci.values()) {
    const rogi = [], ostatnie = []; for (let i = 0; i < wszystkie.length; i += 3) (k.pow[4 * wszystkie[i]] === naKoniec ? ostatnie : rogi).push(wszystkie[i], wszystkie[i + 1], wszystkie[i + 2]); const bezKonca = rogi.length; for (const v of ostatnie) rogi.push(v);
    const nr = new Map(), kto = [], idx = new Uint32Array(rogi.length); rogi.forEach((v, i) => { const kl = `${Math.round((k.pozycje[3 * v] + k.ox) * 500)},${Math.round((k.pozycje[3 * v + 1] + k.oy) * 500)},${Math.round(k.pozycje[3 * v + 2] * 1000)},${bajt(k.normalne[3 * v])},${bajt(k.normalne[3 * v + 1])},${bajt(k.normalne[3 * v + 2])},${k.pow[4 * v]},${Math.round(k.pow[4 * v + 1] * 200)},${Math.round(k.pow[4 * v + 2] * 200)},${k.pow[4 * v + 3]},${bajt(k.noc[4 * v])},${bajt(k.noc[4 * v + 1])},${bajt(k.noc[4 * v + 2])},${Math.sign(k.noc[4 * v + 3])}`; let q = nr.get(kl); if (q === undefined) { q = kto.length; nr.set(kl, q); kto.push(v); } idx[i] = q; });
    const ile = kto.length, p = new Float32Array(3 * ile), n = new Int8Array(4 * ile), pow = new Float32Array(4 * ile), noc = new Int8Array(4 * ile), a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    kto.forEach((v, i) => { p[3 * i] = k.pozycje[3 * v] + k.ox; p[3 * i + 1] = k.pozycje[3 * v + 1] + k.oy; p[3 * i + 2] = k.pozycje[3 * v + 2]; for (let q = 0; q < 3; q++) { a[q] = Math.min(a[q], p[3 * i + q]); b[q] = Math.max(b[q], p[3 * i + q]); n[4 * i + q] = bajt(k.normalne[3 * v + q]); noc[4 * i + q] = bajt(k.noc[4 * v + q]); } noc[4 * i + 3] = 127 * Math.sign(k.noc[4 * v + 3]); for (let q = 0; q < 4; q++) pow[4 * i + q] = k.pow[4 * v + q]; });
    const s = a.map((v, q) => (v + b[q]) / 2); wy.push({ warstwa: k.warstwa, bezKonca, p, n, pow, noc, idx: ile > 65535 ? idx : Uint16Array.from(idx), srodek: s, promien: Math.hypot(b[0] - s[0], b[1] - s[1], b[2] - s[2]) });
  } return wy;
}

/** Same trójkąty szyb modelu jako osobna mała geometria (atrybuty jak w `upakuj` buildera): { pos, nor, fl, kol, u1, idx } albo null. */
export function saSzyby(geo) {
  const z = geo.userData.szyby; if (!z) return null; const A = geo.attributes, I = geo.index.array, nr = new Map(), kto = [], idx = new Uint32Array(z.ile); for (let i = 0; i < z.ile; i++) { const v = I[z.od + i]; let q = nr.get(v); if (q === undefined) { q = kto.length; nr.set(v, q); kto.push(v); } idx[i] = q; }
  const wez = (a, s) => { const w = new a.constructor(s * kto.length); kto.forEach((v, i) => { for (let q = 0; q < s; q++) w[s * i + q] = a[s * v + q]; }); return w; }; return { pos: wez(A.position.array, 3), nor: wez(A.normal.array, 3), fl: wez(A._rola.data.array, 7), kol: wez(A.color.array, 4), u1: wez(A.uv1.array, 2), idx };
}
