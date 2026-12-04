// Plan miasta — RONDA: część skrzyżowań alei i arterii zamienia się w rondo (okrągłe albo eliptyczne). Rondo to
// pierścień ulicy wokół wyspy (koło albo elipsa) i wloty — dotychczasowe krawędzie skrócone do pierścienia. Rogi bloków
// przy rondzie tracą ćwiartkę elipsy (przykład użytkownika: strefa z kątem prostym z jednej strony i łukiem ronda
// z drugiej) — zabudowa idzie po łuku (`strefyZabudowy`, `zabudowaStrefy`). Działa na grafie `GrafDrog` w trakcie
// budowy planu (przed zostawieniem składowej spójnej). Czysty JS, bez Math.random.
import { h01 } from './siatkaMiasta.js';

/**
 * Parametry: `udzial` — część kandydatów z rondem (hasz), `odstep` — najmniejsza odległość między rondami [m],
 * `kolo` — promień osi pierścienia [m], `elipsa` — półosie osi pierścienia [m] (dłuższa wzdłuż najszerszej drogi),
 * `eliptyczne` — część rond eliptycznych, `zapas` — od kół węzłów, placu i pól celów [m], `klasa` — klasa pierścienia.
 */
export const RONDO = Object.freeze({ udzial: 0.3, odstep: 1400, kolo: 80, elipsa: [118, 78], eliptyczne: 0.5, zapas: 160, klasa: 'ulica', lukStopni: 15 });

/**
 * Kandydaci na ronda: węzeł z czterema żywymi krawędziami w poziomie gruntu, z których co najmniej jedna to aleja albo
 * arteria (żadna autostrada, dojazd ani krawędź krótsza niż promień + 40 m), z dala od `wykluczone` [{ x, y, r }] i od
 * siebie; część z haszu (`ziarno`). Wynik: [{ wezel, x, y, typ: 'kolo' | 'elipsa', a, b, obrot }].
 */
export function wybierzRonda(G, { ziarno = 0, wykluczone = [], udzial = RONDO.udzial, odstep = RONDO.odstep } = {}) {
  const inc = incydentne(G);
  const wynik = [];
  for (const w of G.wezly) {
    const es = inc.get(w.id);
    if (!es || es.length !== 4) continue;
    if (es.some((e) => e.klasa === 'autostrada' || e.klasa === 'dojazd')) continue;
    if (!es.some((e) => e.klasa === 'aleja' || e.klasa === 'arteria')) continue;
    if (h01(ziarno, 391, Math.round(w.x), Math.round(w.y)) > udzial) continue;
    const elip = h01(ziarno, 392, Math.round(w.x), Math.round(w.y)) < RONDO.eliptyczne;
    // oś dłuższa wzdłuż najszerszej drogi
    const naj = es.slice().sort((p, q) => q.szer - p.szer || p.id - q.id)[0];
    const B = G.wezly[naj.a === w.id ? naj.b : naj.a];
    const obrot = Math.atan2(B.y - w.y, B.x - w.x);
    const [a, b] = elip ? RONDO.elipsa : [RONDO.kolo, RONDO.kolo];
    const zasieg = Math.max(a, b);
    if (wykluczone.some((q) => Math.hypot(q.x - w.x, q.y - w.y) < q.r + zasieg + RONDO.zapas)) continue;
    if (wynik.some((q) => Math.hypot(q.x - w.x, q.y - w.y) < odstep)) continue;
    let krotka = false;
    for (const e of es) {
      const C = G.wezly[e.a === w.id ? e.b : e.a];
      if (Math.hypot(C.x - w.x, C.y - w.y) < zasieg + 40) { krotka = true; break; }
    }
    if (krotka) continue;
    wynik.push({ wezel: w.id, x: w.x, y: w.y, typ: elip ? 'elipsa' : 'kolo', a, b, obrot: +obrot.toFixed(5) });
  }
  return wynik;
}

/**
 * Wstawia rondo w graf: krawędzie węzła skrócone do pierścienia (nowe węzły wlotów), pierścień po elipsie (łuki co
 * `lukStopni`) klasy `RONDO.klasa`; węzeł środka zostaje bez krawędzi (składowa spójna go usunie). Zwraca
 * { wloty: [id węzłów], pierscien: [id węzłów po kolei] } albo null, gdy rondo się nie mieści.
 */
export function wstawRondo(G, rondo) {
  const { wezel, x, y, a, b, obrot } = rondo;
  const c = Math.cos(obrot), s = Math.sin(obrot);
  const es = G.krawedzie.filter((e) => !e.usunieta && (e.a === wezel || e.b === wezel));
  // punkt pierścienia w kierunku d od środka: przecięcie półprostej z elipsą osi pierścienia
  const naPierscieniu = (dx, dy) => {
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    const t = 1 / Math.sqrt((lx / a) ** 2 + (ly / b) ** 2);
    return { t, kat: Math.atan2(ly / b, lx / a) };
  };
  const wloty = [];
  for (const e of es) {
    const m = e.a === wezel ? e.b : e.a, M = G.wezly[m];
    const L = Math.hypot(M.x - x, M.y - y);
    const dx = (M.x - x) / L, dy = (M.y - y) / L;
    const { t, kat } = naPierscieniu(dx, dy);
    if (t > L - 30) return null;
    wloty.push({ e, m, px: x + dx * t, py: y + dy * t, kat });
  }
  const props = (e) => ({ szer: e.szer, linia: e.linia, teren: e.teren });
  const punkt = (kat) => {
    const lx = Math.cos(kat) * a, ly = Math.sin(kat) * b;
    return [x + lx * c - ly * s, y + lx * s + ly * c];
  };
  for (const w of wloty) {
    G.usunKrawedz(w.e.id);
    w.wezel = G.dodajWezel(w.px, w.py, 'rondo');
    G.dodajKrawedz(w.wezel, w.m, w.e.klasa, props(w.e));
  }
  wloty.sort((p, q) => p.kat - q.kat);
  const pierscien = [];
  const krok = (RONDO.lukStopni * Math.PI) / 180;
  for (let k = 0; k < wloty.length; k++) {
    const A = wloty[k], B = wloty[(k + 1) % wloty.length];
    let k1 = B.kat;
    while (k1 <= A.kat) k1 += Math.PI * 2;
    const n = Math.max(1, Math.ceil((k1 - A.kat) / krok));
    let pop = A.wezel;
    pierscien.push(A.wezel);
    for (let q = 1; q < n; q++) {
      const [px, py] = punkt(A.kat + ((k1 - A.kat) * q) / n);
      const nw = G.dodajWezel(px, py, 'punkt');
      G.dodajKrawedz(pop, nw, RONDO.klasa, { linia: -6 });
      pierscien.push(nw);
      pop = nw;
    }
    G.dodajKrawedz(pop, B.wezel, RONDO.klasa, { linia: -6 });
  }
  return { wloty: wloty.map((w) => w.wezel), pierscien };
}

/** Oś pierścienia ronda jako zamknięta łamana (n punktów + powrót do pierwszego). */
export function obrysRonda(rondo, n = 48, odsun = 0) {
  const c = Math.cos(rondo.obrot), s = Math.sin(rondo.obrot), a = rondo.a + odsun, b = rondo.b + odsun;
  const p = [];
  for (let k = 0; k <= n; k++) {
    const t = ((k % n) / n) * Math.PI * 2, lx = Math.cos(t) * a, ly = Math.sin(t) * b;
    p.push([rondo.x + lx * c - ly * s, rondo.y + lx * s + ly * c]);
  }
  return p;
}

/** Żywe krawędzie przy każdym węźle. */
function incydentne(G) {
  const m = new Map();
  for (const e of G.krawedzie) {
    if (e.usunieta) continue;
    for (const n of [e.a, e.b]) { if (!m.has(n)) m.set(n, []); m.get(n).push(e); }
  }
  return m;
}
