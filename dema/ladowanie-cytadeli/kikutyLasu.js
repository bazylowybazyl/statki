// KIKUTY PO POŻARZE LASU — kształt spalonych drzew, liczony raz przy wczytaniu lasu (czysta logika, bez karty). Rysuje je `pozarLasu.js`.
//
// Drzewo to rury: pień i konary, każdy z kilku pierścieni (`scripts/las-grupy.mjs`). Ogień zjada je od najcieńszych: rura cofa się do miejsca, z którego
// wyrasta, i zostaje po niej tępy, ułamany koniec. AGENT: samo zwężanie cienkich pierścieni robiło z każdego konaru ostry kolec.

/**
 * Liczb na wierzchołek w buforze kikutów: [miejsce po ułamaniu x, y, z, wytrzymałość], [numer konara, wysokość jego nasady, A, wytrzymałość rury, z której
 * ta wyrasta]. Rura znika, gdy próg ognia przekroczy jej wytrzymałość. A w pniu: czy to rura zamykająca go od góry, w konarze: ile razy pogrubić pierścień.
 */
export const KIKUT = 8;
/** Pień: numer konara −1. Pień w dolnej części (do rozwidlenia) i jego przedłużenie, które przy niskim złamaniu zamyka go od góry. */
export const PIEN = -1;
const W = 12, los = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Rury kory: { boki, wierzcholki: [pierwszy, za ostatnim], pierscienie: [{ od, s: środek, r, v }] }. Pierścień zaczyna się tam, gdzie u wraca do zera. */
export function ruryKory(kora) {
  const n = kora.length / W, P = [], R = [];
  for (let a = 0; a < n;) {
    let b = a + 1;
    while (b < n && kora[W * b + 3] > kora[W * (b - 1) + 3] - 1e-6) b++;
    const boki = Math.max(1, b - a - 1), s = [0, 0, 0];
    for (let i = a; i < a + boki; i++) for (let k = 0; k < 3; k++) s[k] += kora[W * i + k] / boki;
    let r = 0;
    for (let i = a; i < a + boki; i++) r = Math.max(r, Math.sqrt((kora[W * i] - s[0]) ** 2 + (kora[W * i + 1] - s[1]) ** 2 + (kora[W * i + 2] - s[2]) ** 2));
    P.push({ od: a, za: b, boki, s, r, v: kora[W * a + 7] });
    a = b;
  }
  for (let i = 0; i < P.length;) {
    let j = i + 1;
    while (j < P.length && P[j].boki === P[i].boki && P[j].v > P[j - 1].v) j++;
    R.push({ boki: P[i].boki, pierscienie: P.slice(i, j) });
    i = j;
  }
  return R;
}

/**
 * Kształt po pożarze dla całej kory. Zwraca Float32Array (`KIKUT` liczb na wierzchołek) i wpisuje do wolnej, jedenastej liczby rekordu kory
 * numer wierzchołka + promień jego pierścienia [m], bo wierzchołek kory zna tylko swój rekord.
 */
export function kikuty(kora) {
  const n = kora.length / W, D = new Float32Array(n * KIKUT), R = ruryKory(kora), odl = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
  const naOsi = s => Math.abs(s[0]) < 0.03 && Math.abs(s[1]) < 0.03;
  let konary = 0, drzewo = [];
  R.forEach((rura, nr) => {
    const p = rura.pierscienie, start = p[0].s, koniec = p.at(-1).s;
    // Nowe drzewo zaczyna się od pnia przy ziemi.
    if (start[2] < 0.01 && naOsi(start) && p[0].r > 0.3) { drzewo = []; konary = 0; }
    rura.pien = naOsi(start) && naOsi(koniec) && (start[2] < 0.01 || drzewo.some(q => q.pien));
    if (rura.pien) { rura.konar = PIEN; rura.nasada = start[2]; rura.sila = rura.rodzic = 9; rura.zamyka = start[2] > 0.01 ? 1 : 0; } else {
      let rodzic = null, naj = 1e9;
      for (const q of drzewo) { const d = odl(q.pierscienie.at(-1).s, start); if (d < naj) { naj = d; rodzic = q; } }
      // Model zwęża koniec rury mocniej, niż grube są jej gałęzie. Na żywym drzewie chowają to liście, a spalony konar wyglądał jak sznur kiełbasek.
      if (naj < 0.06 && rodzic) rodzic.dalej = Math.max(rodzic.dalej ?? 0, p[0].r);
      if (naj > 0.06) for (const q of drzewo) for (const w of q.pierscienie) { const d = odl(w.s, start); if (d < naj) { naj = d; rodzic = q; } }
      const zPnia = !rodzic || rodzic.pien;
      rura.konar = zPnia ? konary++ : rodzic.konar; rura.nasada = zPnia ? start[2] : rodzic.nasada; rura.zamyka = 0;
      // Dziecko nigdy nie przeżywa rodzica, więc żadna gałąź nie wisi w powietrzu.
      rura.rodzic = zPnia ? 9 : rodzic.sila;
      rura.sila = Math.min(p[0].r + 0.012 * (los(nr) - 0.5), rura.rodzic - 0.006);
    }
    drzewo.push(rura);
  });
  for (const rura of R) {
    const p = rura.pierscienie, c0 = p[0].s, c1 = p[Math.min(1, p.length - 1)].s, L = odl(c0, c1) || 1, os = c1.map((v, k) => (v - c0[k]) / L);
    p.forEach((q, k) => {
      // Zwinięta rura zamyka koniec tej, z której wyrasta: pierwszy pierścień leży na jej brzegu, dalsze schodzą do środka, trochę w głąb.
      const ile = k === 0 ? 0.7 : k === p.length - 1 ? 0 : 0.4, wGlab = k === 0 ? 0 : k === p.length - 1 ? -0.55 : -0.3;
      for (let i = q.od; i < q.za; i++) {
        const o = i * W, d = i * KIKUT, bok = (i - q.od) % q.boki, drzazga = k === 0 ? p[0].r * (0.5 * los(q.od + bok * 7) - 0.12) : p[0].r * wGlab;
        // Pień nie cofa się nigdy. Traci tylko przewężenie tuż pod rozwidleniem, które na żywym drzewie chowają liście.
        if (rura.pien) { const w = k === p.length - 1 ? (rura.zamyka ? 0.25 : 0.3) / Math.max(q.r, 0.01) : 1; for (let c = 0; c < 3; c++) D[d + c] = q.s[c] + (kora[o + c] - q.s[c]) * w; }
        else for (let c = 0; c < 3; c++) { const w = kora[o + c] - q.s[c], skala = q.r > 1e-4 ? p[0].r / q.r : 1; D[d + c] = c0[c] + w * skala * ile + os[c] * drzazga; }
        D[d + 3] = rura.sila; D[d + 4] = rura.konar; D[d + 5] = rura.nasada; D[d + 7] = rura.rodzic;
        D[d + 6] = rura.pien ? rura.zamyka : k === p.length - 1 && rura.dalej ? Math.min(1.9, Math.max(1, 0.93 * rura.dalej / Math.max(q.r, 0.01))) : 1;
        kora[o + 10] = i + Math.min(rura.pien && k === p.length - 1 && !rura.zamyka ? 0.3 : q.r, 0.98);
      }
    });
  }
  return D;
}
