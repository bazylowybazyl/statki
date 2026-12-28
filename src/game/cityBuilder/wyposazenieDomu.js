// WYPOSAŻENIE DOMU (użytkownik 2026-12-28: „drukarki - drukuja "podstawe" to co jest "konstrukcyjne" a wyposazenie, wentrylatory, okna
// balkony jakies takie wszystkie rzeczy będą w kontenerach”). Czysty moduł, bez three i DOM: dzieli siatkę domu tn-1 na konstrukcję,
// którą kładzie drukarka, i na elementy, które przynoszą drony. Element to prawdziwy kawałek tej samej siatki, więc w kontenerze,
// w locie i na ścianie jest tą samą bryłą.
//
// Sama rola materiału nie wystarcza: `grafit` to rama okna i obramowanie całej wnęki, `zloto` to poręcz i pas przez całą elewację.
// Dlatego liczy się rola RAZEM ze spójnym kawałkiem siatki. Kawałki, które się stykają i są po tej samej stronie domu, tworzą jeden
// element: okno z ramą i słupkami, balustrada z szybami i poręczą, klimatyzator z wentylatorami.

/** Rodzaje elementów w kolejności montażu. */
export const RODZAJE = Object.freeze(['okno', 'drzwi', 'balustrada', 'meble', 'urzadzenie', 'panel', 'lampa']);
export const ZASADY = Object.freeze({
  styk: 0.10,          // kawałki bliżej niż tyle [m] to jeden element
  stykMebli: 0.75,     // stolik z krzesłami i zestaw z loggii jadą razem
  stykWykusza: 0.45,   // boczne okienko wykusza z jego przednią taflą
  drobiazg: 0.7, blisko: 1.5,
  bok: 6.6,            // większy kawałek nie mieści się w kontenerze: zostaje w konstrukcji
  sciana: 3.2,         // dalej od obrysu ściany niż tyle nie jest już częścią elewacji (dach, wnętrze)
  dach: 0.3            // element stoi na dachu, gdy zaczyna się najwyżej tyle pod nim
});
/** Role, które kładzie drukarka (reszta — wyposażenie, o ile mieści się w kontenerze). */
const KONSTRUKCJA = new Set(['okladzina', 'wneka', 'dach', 'nawierzchnia', 'zielen']);
const MNOZNIK = 32;

/**
 * Podział siatki. `pos` (xyz), `rola(i)` (rola wierzchołka, może mieć klucze powyżej 32), `idx` — trójkąty, `paleta` — nazwy ról,
 * `h0`, `hp`, `kondygnacje` — piętra. Zwraca { konstrukcja: Uint32Array trójkątów, elementy: [{ rodzaj, pietro, strona, s, b, tri }] };
 * `s` — środek, `b` — pełne boki pudełka [m], `strona` — 'przod' | 'tyl' | 'lewo' | 'prawo' | 'dach' | 'plac', `n` — normalna ściany.
 */
export function podzielDom({ pos, rola, idx, paleta, szyba = 31, h0, hp, kondygnacje }) {
  const ileW = pos.length / 3, ileT = idx.length / 3, nazwa = (r) => (r === szyba ? 'szklo' : paleta[r] || 'inne');
  // 1. spójne kawałki siatki jednej roli (wierzchołki w tym samym miejscu są wspólne)
  const u = new Int32Array(ileW), r = new Uint8Array(ileW), mapa = new Map();
  const f = (i) => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; };
  for (let i = 0; i < ileW; i++) {
    r[i] = Math.round(rola(i)) % MNOZNIK;
    const k = ((Math.round(pos[3 * i] * 250) + 32768) * 65536 + Math.round(pos[3 * i + 1] * 250) + 32768) * 1048576 + (Math.round(pos[3 * i + 2] * 250) + 4096) * 32 + r[i];
    const p = mapa.get(k);
    if (p === undefined) { mapa.set(k, i); u[i] = i; } else u[i] = p;
  }
  for (let t = 0; t < idx.length; t += 3) { const a = f(idx[t]); u[f(idx[t + 1])] = a; u[f(idx[t + 2])] = a; }
  const kaw = [], nr = new Int32Array(ileW).fill(-1), trK = new Int32Array(ileT);
  for (let t = 0; t < ileT; t++) {
    const k = f(idx[3 * t]);
    let j = nr[k];
    if (j < 0) { nr[k] = j = kaw.length; kaw.push({ rola: nazwa(r[k]), min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }); }
    trK[t] = j;
    const q = kaw[j];
    for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) { const x = pos[3 * idx[3 * t + v] + a]; if (x < q.min[a]) q.min[a] = x; if (x > q.max[a]) q.max[a] = x; }
  }
  // 2. obrys ścian: największy kawałek okładziny, dach: najwyższa wielka płyta
  const pole = (q) => (q.max[0] - q.min[0]) * (q.max[1] - q.min[1]);
  const bryla = kaw.filter((q) => q.rola === 'okladzina').sort((a, b) => pole(b) * (b.max[2] - b.min[2]) - pole(a) * (a.max[2] - a.min[2]))[0];
  const plyty = kaw.filter((q) => q.rola === 'dach' && pole(q) > 0.25 * pole(bryla)), zDachu = plyty.length ? Math.max(...plyty.map((q) => q.min[2])) : bryla.max[2] - 0.5;
  const E = { x0: bryla.min[0], x1: bryla.max[0], y0: bryla.min[1], y1: bryla.max[1], z: zDachu };
  // 3. co przyjeżdża w kontenerze
  const bok = (q, k) => q.max[k] - q.min[k], metal = (q) => q.rola === 'zloto' || q.rola === 'grafit';
  /** Długa, niska listwa z metalu: pas elewacji, obróbka attyki. Poręczą jest tylko wtedy, gdy leży na szybie balustrady. */
  const listwa = kaw.map((q) => metal(q) && bok(q, 2) < 0.25 && Math.max(bok(q, 0), bok(q, 1)) > 1.6);
  const wyp = kaw.map((q) => !KONSTRUKCJA.has(q.rola) && Math.max(q.max[0] - q.min[0], q.max[1] - q.min[1], q.max[2] - q.min[2]) <= ZASADY.bok);
  const gdzie = kaw.map((q) => strona(q, E));
  const g = Int32Array.from(kaw, (_, i) => i), z = (i) => { while (g[i] !== i) i = g[i] = g[g[i]]; return i; };
  const lista = kaw.map((_, i) => i).filter((i) => wyp[i]).sort((a, b) => kaw[a].min[0] - kaw[b].min[0]), razem = kaw.map((q) => ({ min: q.min.slice(), max: q.max.slice() }));
  const szklo = (i) => kaw[i].rola === 'szklo' || kaw[i].rola === 'panel-pv' || kaw[i].rola === 'swietlik', mebel = (i) => kaw[i].rola === 'meble', okno = (i) => kaw[i].rola.startsWith('okno');
  /** Najdalszy odstęp, przy którym kawałki `i` i `j` są jednym elementem; −1 — nigdy. */
  const zasieg = (i, j) => {
    if ((mebel(i) && mebel(j)) || gdzie[i] === 'plac') return ZASADY.stykMebli;
    if (mebel(i) || mebel(j)) return metal(kaw[mebel(i) ? j : i]) && !listwa[mebel(i) ? j : i] ? ZASADY.styk : -1;          // metalowa noga stolika
    if (listwa[i] || listwa[j]) return (listwa[i] ? szklo(j) : szklo(i)) ? ZASADY.styk : -1;
    return okno(i) && okno(j) ? ZASADY.stykWykusza : ZASADY.styk;
  };
  // noga stoi czasem przy ramie okna: element ma albo meble, albo stolarkę
  const drzwi = new Set(), zMeblem = Uint8Array.from(kaw, (q) => (q.rola === 'meble' ? 1 : metal(q) ? 0 : 2));
  const laczy = (i, j) => {
    const a = z(i), b = z(j);
    if (a === b || gdzie[i] !== gdzie[j]) return;
    if (zMeblem[a] + zMeblem[b] === 3) return;
    const A = razem[a], B = razem[b];
    for (let k = 0; k < 3; k++) if (Math.max(A.max[k], B.max[k]) - Math.min(A.min[k], B.min[k]) > ZASADY.bok) return;
    const przyDrzwiach = kaw[i].rola === 'drzwi' || kaw[j].rola === 'drzwi' || drzwi.has(a) || drzwi.has(b);
    if (gdzie[i] !== 'dach' && gdzie[i] !== 'plac' && !przyDrzwiach && pietro((A.min[2] + A.max[2]) / 2) !== pietro((B.min[2] + B.max[2]) / 2)) return;
    for (let k = 0; k < 3; k++) { A.min[k] = Math.min(A.min[k], B.min[k]); A.max[k] = Math.max(A.max[k], B.max[k]); }
    g[b] = a; zMeblem[a] = Math.max(zMeblem[a], zMeblem[b]);
    if (przyDrzwiach) drzwi.add(a);
  };
  function pietro(h) { return h < h0 ? 0 : Math.min(kondygnacje - 1, 1 + Math.floor((h - h0) / hp)); }
  // najpierw to, co się styka, małe do dużych: słupek do swojej ramy, a nie rama do sąsiedniej
  const pary = [];
  for (let a = 0; a < lista.length; a++) for (let b = a + 1; b < lista.length; b++) {
    const p = kaw[lista[a]], q = kaw[lista[b]];
    if (q.min[0] - p.max[0] > ZASADY.stykMebli) break;
    const d = Math.max(q.min[0] - p.max[0], p.min[0] - q.max[0], q.min[1] - p.max[1], p.min[1] - q.max[1], q.min[2] - p.max[2], p.min[2] - q.max[2]);
    if (d < zasieg(lista[a], lista[b])) pary.push([Math.max(0, d), lista[a], lista[b]]);
  }
  pary.sort((a, b) => a[0] - b[0]);
  for (const [, i, j] of pary) laczy(i, j);
  // drobiazg, który został sam (daszek lampy, uchwyt), jedzie z najbliższym większym elementem
  const maly = (a) => Math.max(...[0, 1, 2].map((k) => razem[a].max[k] - razem[a].min[k])) < ZASADY.drobiazg;
  for (const i of lista) {
    const a = z(i);
    if (a !== i || !maly(a) || listwa[i]) continue;
    let naj = ZASADY.blisko, best = -1;
    for (const j of lista) { const b = z(j); if (b !== j || maly(b) || listwa[j] || gdzie[i] !== gdzie[j]) continue; const A = razem[a], B = razem[b], d = Math.max(...[0, 1, 2].map((k) => Math.max(B.min[k] - A.max[k], A.min[k] - B.max[k]))); if (d < naj) { naj = d; best = b; } }
    if (best < 0) continue;
    for (let k = 0; k < 3; k++) { razem[best].min[k] = Math.min(razem[best].min[k], razem[a].min[k]); razem[best].max[k] = Math.max(razem[best].max[k], razem[a].max[k]); }
    g[a] = best;
  }
  // 4. elementy
  const mE = new Map(), elementy = [];
  for (const i of lista) {
    const k = z(i);
    let e = mE.get(k);
    if (!e) { mE.set(k, e = { role: new Set(), min: razem[k].min, max: razem[k].max, strona: gdzie[k], kawalki: [] }); elementy.push(e); }
    e.role.add(kaw[i].rola); e.kawalki.push(i);
  }
  const doE = new Int32Array(kaw.length).fill(-1), wynik = [];
  for (const e of elementy) {
    // sama listwa, obróbka albo szczyt wielkiego świetlika: drukuje się z domem
    if (e.kawalki.every((i) => listwa[i] || (metal(kaw[i]) && (e.strona === 'dach' || bok(kaw[i], 2) < 0.12)))) continue;
    const s = [0, 1, 2].map((k) => (e.min[k] + e.max[k]) / 2), b = [0, 1, 2].map((k) => e.max[k] - e.min[k]), na = e.strona;
    const rodzaj = na === 'plac' ? 'lampa' : na === 'dach' ? (e.role.has('panel-pv') || e.role.has('swietlik') ? 'panel' : e.role.has('meble') ? 'meble' : e.role.has('swiatlo') ? 'lampa' : 'urzadzenie')
      : e.role.has('drzwi') ? 'drzwi' : e.role.has('okno') || e.role.has('okno-klatka') || e.role.has('okno-biuro') ? 'okno' : e.role.has('szklo') || e.role.has('zloto') ? 'balustrada' : e.role.has('meble') ? 'meble' : e.role.has('swiatlo') ? 'lampa' : 'okno';
    for (const i of e.kawalki) doE[i] = wynik.length;
    wynik.push({ rodzaj, pietro: na === 'dach' ? kondygnacje : na === 'plac' ? 0 : pietro(s[2]), strona: na, n: NORMALNE[na], s, b, tri: [] });
  }
  const kon = [];
  for (let t = 0; t < ileT; t++) { const e = doE[trK[t]]; if (e < 0) kon.push(t); else wynik[e].tri.push(t); }
  return { konstrukcja: Uint32Array.from(kon), elementy: wynik.map((e) => ({ ...e, tri: Uint32Array.from(e.tri) })), obrys: E };
}
const NORMALNE = Object.freeze({ przod: [0, -1, 0], tyl: [0, 1, 0], lewo: [-1, 0, 0], prawo: [1, 0, 0], dach: [0, 0, 1], plac: [0, 0, 1] });
/** Po której stronie domu leży kawałek `q`; `E` — obrys ścian i wysokość dachu. */
function strona(q, E) {
  const x = (q.min[0] + q.max[0]) / 2, y = (q.min[1] + q.max[1]) / 2;
  if (q.min[2] > E.z - ZASADY.dach) return 'dach';
  const poza = Math.max(E.x0 - x, x - E.x1, E.y0 - y, y - E.y1);
  if (poza > 0.6) return 'plac';
  const d = [['przod', y - E.y0], ['tyl', E.y1 - y], ['lewo', x - E.x0], ['prawo', E.x1 - x]];
  // boczne okienko wykusza patrzy w bok, ale należy do elewacji, z której wykusz wystaje
  const best = d.reduce((a, b) => (b[1] < a[1] - 1e-6 ? b : a));
  return best[0];
}
