// NOWA GRA — „WNĘTRZNOŚCI” OKRĘTU: dane modelu (moduł czysty rdzenia: bez three, DOM i okna).
//
// Z danych szkieletu i płyt (raz na wariant modelu — pamięć po obiekcie szkieletu) liczy:
//  - KOMORĘ REAKTORA: środek i promień w ramie P0 (= rama M ciała głównego), wytrzymałość; belki komory (szkielet w kuli
//    komory — ich zerwanie, np. w taranie, niszczy rdzeń). Pozycja z `plyty.json` lub tabeli `RDZENIE_MODELI`. Wysokość bez wpisu
//    to środek kadłuba z mapy wysokości w tym miejscu.
//  - SILNIKI: części `czesc__silnik-NNN` z wagą ciągu (masa części — duże dzwony niosą większość) i ramieniem w osi Y
//    (moment przy ciągu niesymetrycznym).
//  - STANOWISKA BRONI: wieże z `walka/gniazda.js` (obiekt płyt, rodzaj zawartości — naboje / ogniwa / rakiety).

/**
 * Komora reaktora na model (jednostki GRY po `uklad` modelu, układ MODELU: +X dziób, +Y lewa burta, +Z góra; z = null —
 * środek kadłuba z mapy wysokości). r — promień komory [j.], hp — wytrzymałość rdzenia (energia pocisków, która do niego
 * doszła po przejściu przez poszycie i szkielet; strojenie: `docs/nowa-gra/WNETRZNOSCI-2026-12-14.md`).
 *  - Atlas: pod tylnym mostkiem (decyzja użytkownika 2026-10-26 ze starej gry — wieża rufowa x ≈ −700…−730), w osi;
 *  - Aquila: szyb reaktora w śródokręciu, widoczny między żebrami grzbietu (x 10, z 10);
 *  - Pancernik, niszczyciel i fregata TN: środek okna w pokładzie i promień pierścieni z generatorów
 *    `pn_rdzen.py`, `ns_grzbiet.py` i `fg_rdzen.py`. Wytrzymałość jak u poprzedników tej samej klasy;
 *  - Augusta: dwa reaktory w dolinach między lancą a kadłubami burt (`para` — druga komora to odbicie w y). Wytrzymałość mają
 *    wspólną: wybuch jednego rozrywa okręt;
 *  - Olimp: pod cytadelą, za kanałem superlasera, najgrubszy pancerz na okręcie;
 *  - Bellator bez grodzi: części `czesc__rdzen-001/002`. Z grodziami pozycję podaje `plyty.json`;
 *  - Custos i Hasta: środek między kołami bębna z raportu Blendera, promień koła;
 *  - Iron Skull: za strefą mostka w osi pokładu (dawny marker gry: x −70 j.);
 *  - frachtowiec TN: maszynownia (`systemy__naped` modelu, x ≈ −330);
 *  - jacht „Stella Nova”: odsłonięty reaktor na grzbiecie za hotelem (x −127…−49, z 7…36);
 *  - pancernik Marsa: rdzeń rufy pod pokładem reaktora (x −256), M-07: przed osłoną reaktora przy napędzie osiowym
 *    (x −137), M-14: komora paliwowa reaktora (x −57); wytrzymałość jak odpowiednik TN × ~1,2.
 */
export const RDZENIE_MODELI = Object.freeze({
  atlas: Object.freeze({ x: -690, y: 0, z: null, r: 56, hp: 6000 }),
  'supercapital-mars': Object.freeze({ x: -245, y: 0, z: null, r: 44, hp: 5400 }),
  'supercapital-tn': Object.freeze({ x: 10, y: 0, z: 10, r: 44, hp: 5600 }),
  'augusta-tn': Object.freeze({ x: -20, y: 335, z: 26, r: 92, hp: 14000, para: true }),
  'olimp-mars': Object.freeze({ x: -1010, y: 0, z: -20, r: 96, hp: 15000 }),
  'pancernik-tn': Object.freeze({ x: 28.5, y: 0, z: 6, r: 30, hp: 900 }),
  'niszczyciel-tn': Object.freeze({ x: -19, y: 0, z: 13.6, r: 7.4, hp: 450 }),
  'fregata-tn': Object.freeze({ x: 7, y: 0, z: 4.9, r: 5.3, hp: 200 }),
  'pancernik-mars': Object.freeze({ x: -256, y: 0, z: 12, r: 26, hp: 1100 }),
  'niszczyciel-mars': Object.freeze({ x: -122, y: 0, z: 2, r: 10, hp: 540 }),
  'fregata-mars': Object.freeze({ x: -57, y: 0, z: 3, r: 6, hp: 240 }),
  bellator: Object.freeze({ x: 14, y: 0, z: 25, r: 26, hp: 900 }),
  hasta: Object.freeze({ x: -31.5, y: 0, z: 9.7, r: 7.4, hp: 450 }),
  custos: Object.freeze({ x: -19, y: 0, z: 6.4, r: 4.7, hp: 200 }),
  'iron-skull': Object.freeze({ x: -70, y: 0, z: null, r: 28, hp: 1000 }),
  'jacht-tn': Object.freeze({ x: -88, y: 0, z: 21, r: 11, hp: 420 }),
  frachtowiec: Object.freeze({ x: -180, y: 0, z: null, r: 20, hp: 450 })
});

/** Komora z automatu (model bez wpisu): 15% długości za środkiem masy, promień ~6% szerokości. */
function rdzenAuto(d) {
  const ob = d.obrys;
  return { x: d.com[0] - 0.15 * (ob.x1 - ob.x0), y: d.com[1], z: null, r: Math.max(12, 0.06 * (ob.y1 - ob.y0)), hp: 800 };
}

/** Szkielet komory: belki ze środkiem w kuli `promien` × r komory, najmniej `min` najbliższych. */
export const KOMORA = Object.freeze({ promien: 1.6, min: 16 });

const _pam = new WeakMap();

/** Środek kadłuba w pionie (mapa wysokości modelu, rama P0) w punkcie (x, y) P0; poza mapą — 0. */
function srodekPionu(mapa, x, y) {
  const i = Math.floor((x - mapa.x0) / mapa.cell), j = Math.floor((y - mapa.y0) / mapa.cell);
  let najl = null, dn = Infinity;
  // najbliższa komórka z kadłubem w promieniu 3 komórek (punkt w dziurze mapy)
  for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
    const a = i + di, b = j + dj;
    if (a < 0 || b < 0 || a >= mapa.W || b >= mapa.H) continue;
    const c = b * mapa.W + a;
    if (!Number.isFinite(mapa.top[c])) continue;
    const dd = di * di + dj * dj;
    if (dd < dn) { dn = dd; najl = c; }
  }
  return najl === null ? 0 : (mapa.top[najl] + mapa.bot[najl]) * 0.5;
}

/**
 * Wnętrzności modelu dla szkieletu `sz` (wariant z / bez stężeń) i danych `d` (pamięć po `sz`). P0 — pozycje węzłów
 * w ramie P0 (`model.P0`). Zwraca { rdzen: { x, y, z, r, hp }, komora: Int32Array belek, silniki: { o, w, y, x, z, r,
 * wSuma }, druga }. `druga` — komora drugiego reaktora ({ rdzen, komora, srodekBelek, druga: null }) albo null.
 */
export function wnetrznosciModelu(d, sz, P0) {
  let w = _pam.get(sz);
  if (w) return w;
  const baza = RDZENIE_MODELI[d.klucz] || rdzenAuto(d);
  // Wariant okrętu może przenieść komorę. Promień i HP należą do modelu.
  const t = d.pj?.rdzen ? { ...baza, x: d.pj.rdzen.x, y: d.pj.rdzen.y, z: d.pj.rdzen.z } : baza;
  w = Object.freeze({ ...komoraReaktora(d, sz, P0, t, t.y), silniki: silnikiModelu(d.M), druga: t.para ? Object.freeze({ ...komoraReaktora(d, sz, P0, t, -t.y), druga: null }) : null });
  _pam.set(sz, w);
  return w;
}

/** Jedna komora reaktora: miejsce i promień, belki wokół niej i ich środek w spoczynku. */
function komoraReaktora(d, sz, P0, t, ty) {
  // tabela: jednostki gry w układzie modelu (po `uklad`) → P0
  const x = t.x - d.com[0], y = ty - d.com[1];
  const z = t.z == null ? srodekPionu(d.mapa, x, y) : t.z - d.com[2];
  const rdzen = Object.freeze({ x, y, z, r: t.r, hp: t.hp });
  // belki komory: środek belki w kuli komory; za mało (rzadki szkielet) — 8 najbliższych środków
  const m = sz.a.length, odl = new Float64Array(m);
  const kom = [];
  for (let e = 0; e < m; e++) {
    const a = sz.a[e] * 3, b = sz.b[e] * 3;
    const cx = (P0[a] + P0[b]) * 0.5 - x, cy = (P0[a + 1] + P0[b + 1]) * 0.5 - y, cz = (P0[a + 2] + P0[b + 2]) * 0.5 - z;
    odl[e] = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (odl[e] <= t.r * KOMORA.promien && !(sz.niewid && sz.niewid[e])) kom.push(e);
  }
  // rzadki szkielet: za mało belek w kuli — najbliższe środki (komora = szkielet wokół reaktora, nie jedna wręga: jedno
  // trafienie, które przetnie 4 belki, nie ma zabijać okrętu)
  if (kom.length < KOMORA.min) {
    const idx = Array.from({ length: m }, (_, e) => e).filter((e) => !(sz.niewid && sz.niewid[e])).sort((p, q) => odl[p] - odl[q]);
    kom.length = 0;
    for (let i = 0; i < Math.min(KOMORA.min, idx.length); i++) kom.push(idx[i]);
  }
  // środek belek komory w spoczynku (P0) — komora w biegu jedzie z przesunięciem bieżącego środka belek (`_srodekKomory`)
  const sb = [0, 0, 0];
  for (const e of kom) { const a = sz.a[e] * 3, b = sz.b[e] * 3; for (let q = 0; q < 3; q++) sb[q] += (P0[a + q] + P0[b + q]) * 0.5 / kom.length; }
  return { rdzen, komora: Int32Array.from(kom), srodekBelek: Object.freeze(sb) };
}

/** Silniki: części `czesc__silnik`. */
function silnikiModelu(M) {
  const so = [];
  for (let o = 0; o < M.n; o++) if (/^czesc__silnik/.test(M.nazwa[o])) so.push(o);
  const n = so.length;
  const sil = { n, o: Int32Array.from(so), w: new Float64Array(n), x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n),
    r: new Float64Array(n), wSuma: 0, wySuma: 0 };
  for (let i = 0; i < n; i++) {
    const o = so[i];
    sil.w[i] = M.masa[o]; sil.wSuma += M.masa[o]; sil.wySuma += M.masa[o] * M.srodek[o * 3 + 1];
    sil.x[i] = M.srodek[o * 3]; sil.y[i] = M.srodek[o * 3 + 1]; sil.z[i] = M.srodek[o * 3 + 2];
    sil.r[i] = Math.max(4, 0.3 * M.rozmiar[o]);
  }
  return sil;
}
