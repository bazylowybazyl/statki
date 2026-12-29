// City builder — DROGI OSIEDLI, SIEĆ: po czym auta dojeżdżają pod blok, a piesi dochodzą do drzwi. Czysty JS, bez three, DOM i Math.random;
// ta sama strefa i te same budynki dają tę samą sieć (pamięć po kluczu strefy i podpisie budynków).
//
//   const D = drogiOsiedla(stan, strefa, budynki);
//   D = { wezly: [[x, y]], odcinki: [{ a, b, pkt, szer, rodzaj: 'droga' | 'sciezka', jedno, … }], wjazdy: [{ wezel, e, t, lewa }],
//         budynki: { [id]: { auto: { odc, s }, drzwi: { odc, s } } } }
//
//  - `droga` jest dla aut i pieszych (`szer` — jezdnia, `chodnik` — chodnik z każdej strony), `sciezka` tylko dla pieszych;
//  - `wjazdy` łączą sieć z ulicą: krawędź stanu `e`, miejsce `t` 0…1 od `a` do `b`, `lewa` — po której stronie drogi. Węzeł wjazdu leży na
//    zewnętrznej krawędzi chodnika ulicy. Z wjazdu wychodzi droga albo sama ścieżka (drzwi pierwszego rzędu są przy chodniku);
//  - `auto` — miejsce na drodze, z którego auto skręca do garażu w (x, y); `drzwi` — miejsce, z którego pieszy idzie do drzwi (x, y);
//  - `place` — place manewrowe na ślepych końcach { wezel, x, y, r }.
//
// SKĄD SIĘ BIERZE. Szkielet dróg daje `osiedleUklad.js` (tylko z kształtu strefy). Tu dochodzi to, co zależy od budynków: drogi obecne tylko
// przy niektórej zabudowie (zaułki), kawałki zajęte przez hutę, przycięte ślepe końce i dojazd do każdego budynku. Droga, której żaden
// budynek nie używa i która nie należy do szkieletu, nie powstaje. Budynek z dawnego układu, do którego nie da się dojechać, trafia na
// listę `bezDojazdu` i zostaje przy ulicy.
import { szkieletOsiedla, bramyStrefy, przejazdyStrefy, WERSJA_UKLADU } from './osiedleUklad.js';
import { Linia, Zajete, naScianie, oczyszczona, prostokat4, ramka4, rzutBudynku, r2 } from './osiedleGeometria.js';
import { polSzerokosci } from './katalogBudowy.js';
import { wWielokacie } from './komorkiBudowy.js';
import { roznica } from '../cityPlan/ksztalty.js';
import { rodzajKrawedzi } from './poziomyDrog.js';
import { rogiBudowli } from './budowleBudowy.js';
import { wjazdFabryki } from './wjazdyFabryk.js';

const sq = Math.sqrt;
/** Ile metrów od ściany do brzegu drogi najwyżej; szerokość podjazdu i dojścia; próbki na ścianie (część połowy długości). */
export const DOJSCIA = Object.freeze({ zasieg: 15, podjazd: 3.2, dojscie: 1.8, probki: Object.freeze([0, 0.3, -0.3, 0.55, -0.55, 0.82, -0.82]), garaz: 2.5, prog: 0.6 });

// ------------------------------------------------------------------------------------------------ sieć strefy

const pamiec = new Map(), ILE = 300;
function podpis(budynki) {
  let h = 2166136261;
  for (const b of budynki) { const s = String(b.id); for (let k = Math.max(0, s.length - 8); k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); h = Math.imul(h ^ Math.round(b.x * 10), 16777619); h = Math.imul(h ^ Math.round(b.y * 10), 16777619); h = Math.imul(h ^ Math.round(b.dl * 10), 16777619); h = Math.imul(h ^ ((b.wariant ?? -1) + 2), 16777619); }
  return `${budynki.length}/${h >>> 0}`;
}
/**
 * Sieć strefy bez podłączenia do krawędzi stanu: jak wyżej, a wjazdy to { wezel, x, y, kier, rodzaj }. `budynki` — wszystkie, które mają mieć
 * dojazd (w trakcie przebudowy stare i nowe razem).
 */
export function siecOsiedla(strefa, budynki) {
  const kl = `${strefa.klucz}|${strefa.typ}|${podpis(budynki)}`;
  let s = pamiec.get(kl);
  if (s && s.ksztalt === strefa.ksztalt) return s.siec;
  s = { ksztalt: strefa.ksztalt, siec: zbuduj(strefa, budynki) };
  pamiec.set(kl, s);
  if (pamiec.size > ILE) pamiec.delete(pamiec.keys().next().value);
  return s.siec;
}

function zbuduj(strefa, budynki) {
  const Sz = szkieletOsiedla(strefa), Z = new Zajete();
  for (const b of budynki) for (const q of rzutBudynku(b)) Z.dodaj(q, b);
  for (const q of strefa.dzialki || []) Z.dodaj(q, { rodzaj: 'budowla' });
  const G = graf(Sz, Z, wlasna(strefa)), bezDojazdu = [], wezly = G.wezly, dane = new Map();
  for (const b of budynki) {
    const m = dojscia(b, Sz, G, Z);
    if (!m.auto || !m.drzwi) bezDojazdu.push(b.id);
    dane.set(b, m);
  }
  przytnij(G, dane);
  // wynik: tylko odcinki, które zostały, w stałej kolejności
  const nrW = new Map(), W = [], odcinki = [], wjazdy = [], place = [], nr = (w) => { let n = nrW.get(w); if (n === undefined) { n = W.length; nrW.set(w, n); W.push([r2(wezly[w][0]), r2(wezly[w][1])]); } return n; };
  const wpisz = (pkt, a, b, o) => { const P = oczyszczona(pkt).map((p) => [r2(p[0]), r2(p[1])]); P[0] = W[a]; P[P.length - 1] = W[b]; let dl = 0; for (let i = 1; i < P.length; i++) dl += sq((P[i][0] - P[i - 1][0]) ** 2 + (P[i][1] - P[i - 1][1]) ** 2); odcinki.push({ a, b, pkt: P, jedno: false, dl: r2(dl), ...o }); return odcinki.length - 1; };
  for (const e of G.kraw) if (!e.brak) e.nr = wpisz(e.L.P, nr(e.a), nr(e.b), { szer: e.d.jezdnia, chodnik: e.d.chodnik, rodzaj: 'droga', klasa: e.d.rodzaj });
  G.ulica.forEach((u) => { if (nrW.has(u.w)) wjazdy.push({ wezel: nrW.get(u.w), x: r2(u.x), y: r2(u.y), kier: [-u.n[0], -u.n[1]], rodzaj: 'droga' }); });
  for (const p of G.place) if (nrW.has(p.w) && !p.brak) place.push({ wezel: nrW.get(p.w), x: p.c.x, y: p.c.y, r: p.c.r });
  const wyn = {};
  for (const [b, m] of dane) {
    const o = wyn[b.id] = { auto: null, drzwi: null };
    for (const co of ['auto', 'drzwi']) {
      const q = m[co];
      if (!q) continue;
      if (q.e) o[co] = { odc: q.e.nr, s: r2(Math.max(0, Math.min(odcinki[q.e.nr].dl, q.s))), x: r2(q.p[0]), y: r2(q.p[1]), ...wymiary(q) };
      else {
        // prosto na chodnik ulicy: krótki odcinek z własnym wjazdem
        const dl = co === 'auto' ? DOJSCIA.garaz : DOJSCIA.prog, a = W.push([r2(q.u[0]), r2(q.u[1])]) - 1, c = W.push([r2(q.p[0] - q.p[2] * dl), r2(q.p[1] - q.p[3] * dl)]) - 1;
        const odc = wpisz([W[a], W[c]], a, c, co === 'auto' ? { szer: q.szer, chodnik: 0, rodzaj: 'droga', klasa: 'podjazd' } : { szer: DOJSCIA.dojscie, chodnik: 0, rodzaj: 'sciezka', klasa: 'prog' });
        wjazdy.push({ wezel: a, x: W[a][0], y: W[a][1], kier: [q.p[2], q.p[3]], rodzaj: odcinki[odc].rodzaj });
        o[co] = { odc, s: odcinki[odc].dl, x: W[c][0], y: W[c][1], ...wymiary(q) };
      }
    }
  }
  return { wezly: W, odcinki, wjazdy, budynki: wyn, place, bezDojazdu };
}

/** Czy punkt leży w kształcie strefy albo do 14 m od niego (tyle budowla zdejmuje komórek obok swojej działki). */
export const wPoblizu = (ksztalt, x, y, m = 14) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m], [m / 2, m / 2], [-m / 2, m / 2], [m / 2, -m / 2], [-m / 2, -m / 2]].some(([a, b]) => wKsztalcie(ksztalt, x + a, y + b));
/** Strefa rozcięta budowlą na dwie dzieli z drugą układ dróg i rysuje tylko swoją część; pozostałe strefy — null. */
const wlasna = (strefa) => (strefa.dzielona ? (x, y) => wPoblizu(strefa.ksztalt, x, y) : null);
/** Czy po wycięciu działek budowli z ulicy nadal da się dojechać prawie wszędzie (stadion potrafi zabrać wszystkie wjazdy). */
function przejezdna(strefa) {
  const Sz = szkieletOsiedla(strefa), Z = new Zajete(), dl = (l) => l.reduce((a, L) => a + L.L, 0);
  for (const q of strefa.dzialki) Z.dodaj(q, { rodzaj: 'budowla' });
  const G = graf(Sz, Z, wlasna(strefa)), stale = G.kaw.filter((k) => !k.d.kiedy && k.L.L > 12).map((k) => k.L), dojazd = G.kraw.filter((e) => !e.d.kiedy).map((e) => e.L);
  return dl(dojazd) > 0.85 * dl(stale);
}
/**
 * STREFA Z BUDOWLĄ bierze drogi i domy od siebie samej sprzed budowli: `pelna` (rekord strefy z miasta bez budowli, z własnym kluczem), a `dzialki` budowli
 * wycinają tylko to, co na nich stoi. `bez` — strefy tego samego miasta bez budowli, z polami sąsiedztwa; `baza` — klucz ich wejścia. Strefa, której wielka
 * budowla zabrałaby dojazd, liczy się po staremu, z wyciętego kształtu.
 */
export function zPelnych(stan, strefy, bez) {
  const znane = new Set(bez.map((s) => s.baza)), W = (stan.budowle || []).map(rogiBudowli).filter((q) => q.length).map((q) => ({ q: q.map(([x, y]) => [r2(x), r2(y)]), r: ramka4(q) })), dzieli = new Map();
  const out = strefy.map((s) => {
    const zahacza = znane.has(s.klucz);
    if (zahacza && !W.some((w) => brzegZawady(w).some(([x, y]) => wKsztalcie(s.ksztalt, x, y)))) return s;
    // próbki tuż przy brzegu, po wewnętrznej: strefa sprzed budowli to ta, w której leży ich najwięcej
    const P = pierscienie(s.ksztalt).flatMap((q) => q.p.map((a, i) => { const b = q.p[(i + 1) % q.p.length], l = sq((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) || 1, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; return wKsztalcie(s.ksztalt, x + nx, y + ny) ? [x + nx, y + ny] : [x - nx, y - ny]; }));
    let naj = null, ile = 0;
    if (zahacza) { naj = bez.find((b) => b.baza === s.klucz); ile = P.length; } else for (const b of bez) if (b.typ === s.typ) { const n = P.reduce((a, [x, y]) => a + (wKsztalcie(b.ksztalt, x, y) ? 1 : 0), 0); if (n > ile) { ile = n; naj = b; } }
    if (!naj || ile < 0.6 * P.length) return s;
    const moje = W.filter((w) => brzegZawady(w).some(([x, y]) => wKsztalcie(naj.ksztalt, x, y)));
    if (!moje.length) return s;
    dzieli.set(naj, (dzieli.get(naj) || 0) + 1);
    return { ...s, pelna: naj, dzialki: moje.map((w) => w.q) };
  });
  return out.map((s, i) => { if (!s.pelna) return s; const q = dzieli.get(s.pelna) > 1 ? { ...s, dzielona: true } : s; return przejezdna(q) ? q : strefy[i]; });
}
/** Graf dróg strefy: szkielet i drogi opcjonalne pocięte budynkami i skrzyżowaniami; zostaje to, co łączy się z ulicą. */
function graf(Sz, Z, wolno = null) {
  const kaw = [];
  for (const d of Sz.drogi) {
    const L = d.L, n = Math.max(1, Math.ceil(L.L / 1.5)), wolne = [];
    let od = -1;
    for (let i = 0; i <= n; i++) {
      const s = (L.L * i) / n, p = L.punkt(s), k = L.kier(s), ok = !Z.trafia(prostokat4(p[0], p[1], Math.atan2(k[1], k[0]), 0.4, d.jezdnia), 0) && (!wolno || wolno(p[0], p[1]));
      if (ok && od < 0) od = i ? s + 0.5 : 0;
      if ((!ok || i === n) && od >= 0) { const s1 = ok ? L.L : s - 2; if (s1 - od > 2) wolne.push([od, s1]); od = -1; }
    }
    const cala = wolne.length === 1 && wolne[0][0] === 0 && wolne[0][1] === L.L;
    for (const [a, b] of wolne) kaw.push({ d, L: cala ? L : new Linia(L.wytnij(a, b)), w: [] });
  }
  // skrzyżowania: końce leżące na innej drodze i przecięcia
  const wezly = [], wezel = (x, y) => { for (let i = 0; i < wezly.length; i++) if ((wezly[i][0] - x) ** 2 + (wezly[i][1] - y) ** 2 < 0.8) return i; return wezly.push([x, y]) - 1; };
  const ramka = kaw.map((k) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of k.L.P) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a - 1, b - 1, c + 1, d + 1]; });
  const dodaj = (k, s, w) => { if (!k.w.some((q) => q.w === w && Math.abs(q.s - s) < 1)) k.w.push({ s, w }); };
  for (let i = 0; i < kaw.length; i++) for (let j = 0; j < kaw.length; j++) {
    if (i === j || ramka[i][0] > ramka[j][2] || ramka[j][0] > ramka[i][2] || ramka[i][1] > ramka[j][3] || ramka[j][1] > ramka[i][3]) continue;
    const A = kaw[i], B = kaw[j];
    if (!A.L.zamknieta) for (const s of [0, A.L.L]) { const p = A.L.punkt(s), q = B.L.rzut(p[0], p[1]); if (q.d < 0.9) { const t = B.L.punkt(q.s), w = wezel(t[0], t[1]); dodaj(A, s, w); dodaj(B, q.s, w); } }
    if (j < i) continue;
    for (let a = 1; a < A.L.P.length; a++) for (let b = 1; b < B.L.P.length; b++) {
      const [ax, ay] = A.L.P[a - 1], [cx, cy] = B.L.P[b - 1], rx = A.L.P[a][0] - ax, ry = A.L.P[a][1] - ay, sx = B.L.P[b][0] - cx, sy = B.L.P[b][1] - cy, det = rx * sy - ry * sx;
      if (Math.abs(det) < 1e-9) continue;
      const t = ((cx - ax) * sy - (cy - ay) * sx) / det, u = ((cx - ax) * ry - (cy - ay) * rx) / det;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const w = wezel(ax + rx * t, ay + ry * t);
      dodaj(A, A.L.cum[a - 1] + t * (A.L.cum[a] - A.L.cum[a - 1]), w); dodaj(B, B.L.cum[b - 1] + u * (B.L.cum[b] - B.L.cum[b - 1]), w);
    }
  }
  const ulica = [], place = [], kraw = [];
  for (const k of kaw) {
    if (!k.L.zamknieta) for (const s of [0, k.L.L]) { const p = k.L.punkt(s); if (!k.w.some((q) => Math.abs(q.s - s) < 1)) dodaj(k, s, wezel(p[0], p[1])); }
    if (k.d.zUlicy) { const p = k.d.L.P[0], q = k.L.P[0]; if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 0.01) { const w = k.w.reduce((m, o) => (o.s < m.s ? o : m)).w; ulica.push({ w, x: p[0], y: p[1], n: k.d.wjazd.n }); } }
    if (k.L.zamknieta && !k.w.length) continue;
    k.w.sort((p, q) => p.s - q.s);
    const n = k.w.length, tnij = (s0, s1, a, b) => { if (s1 - s0 > 0.3 && !(a === b && s1 - s0 < 5)) kraw.push({ a, b, L: new Linia(k.L.wytnij(s0, s1)), d: k.d, s0, zrodlo: k.L, przyp: [], brak: false }); };
    for (let i = 1; i < n; i++) tnij(k.w[i - 1].s, k.w[i].s, k.w[i - 1].w, k.w[i].w);
    if (k.L.zamknieta) tnij(k.w[n - 1].s, k.w[0].s + k.L.L, k.w[n - 1].w, k.w[0].w);
  }
  for (const c of Sz.zawrotki) { let naj = 1e9, w = -1; for (const e of kraw) for (const v of [e.a, e.b]) { const d = (wezly[v][0] - c.x) ** 2 + (wezly[v][1] - c.y) ** 2; if (d < naj && (c.kiedy || null) === e.d.kiedy) { naj = d; w = v; } } if (w >= 0 && naj < 90) place.push({ w, c }); }
  // tylko to, do czego da się dojechać z ulicy
  const przy = new Map(), stos = ulica.map((u) => u.w), byl = new Set(stos);
  for (const e of kraw) for (const v of [e.a, e.b]) { if (!przy.has(v)) przy.set(v, []); przy.get(v).push(e); }
  while (stos.length) { const v = stos.pop(); for (const e of przy.get(v) || []) { e.ok = true; const o = e.a === v ? e.b : e.a; if (!byl.has(o)) { byl.add(o); stos.push(o); } } }
  for (const e of kraw) e.r = ramka4(e.L.P);
  return { wezly, kraw: kraw.filter((e) => e.ok), ulica, place, przy, kaw };
}

// kolejność ścian: [strona, kara]; pierwszy rząd ma garaż od podwórka, a drzwi od ulicy, fabryka przy ulicy bramy od frontu
const SCIANY = Object.freeze({
  pierzeja: { auto: [[1, 0], [2, 8], [3, 8], [0, 30]], drzwi: [[0, 0], [2, 20], [3, 20], [1, 30]] },
  dzialka: { auto: [[0, 0], [2, 12], [3, 12], [1, 16]], drzwi: [[0, 0], [2, 12], [3, 12], [1, 16]] },
  inne: { auto: [[0, 0], [2, 10], [3, 10], [1, 14]], drzwi: [[0, 0], [2, 10], [3, 10], [1, 14]] }
});
/** Wymiary wjazdu do fabryki przy jej punkcie `auto`: podjazd między słupkami płotu, przy krawężniku i wolny plac za płotem [m]; zwykły garaż ich nie ma. */
const wymiary = (q) => (q.wjazd ? { szer: q.wjazd.szer, szerU: q.wjazd.szerU, glab: q.wjazd.glab } : {});
/** Dojazd i dojście budynku: { auto: { e, s, p, szer } albo { u, p, szer } (prosto z ulicy), drzwi: … }. */
function dojscia(b, Sz, G, Z) {
  const T = Sz.T, S = SCIANY[b.rola] || SCIANY.inne, inny = (k) => k === b, out = { auto: null, drzwi: null };
  const wjazd = wjazdFabryki(b);
  for (const co of ['auto', 'drzwi']) {
    let naj = Infinity;
    // fabryka ma w płocie jeden wjazd od frontu; inne miejsca są tylko na wypadek, gdyby nie dochodziła do niego żadna droga
    for (const [strona, kara, wPlocie] of co === 'auto' && wjazd ? [[0, -20, true], ...S[co]] : S[co]) {
      if (kara >= naj || (wjazd && co === 'auto' && !wPlocie && out.auto)) break;
      for (const u0 of wPlocie ? [wjazd.u] : DOJSCIA.probki) {
        // garaż nie stoi w drzwiach: próbki aut zaczynają się od boku
        const u = co === 'auto' && u0 === 0 ? 0.42 : u0, p = naScianie(b, strona, u), szer = wPlocie ? wjazd.szer : co === 'auto' ? DOJSCIA.podjazd : DOJSCIA.dojscie;
        const g = T.odChodnika(p[0], p[1]);
        if (g < 3.2) {
          // ściana przy ulicy: prosto na jej chodnik
          const t = Math.max(0, g), q = [p[0] + p[2] * t, p[1] + p[3] * t], w = kara + Math.abs(u) * 3 + (co === 'auto' ? 2 : 0);
          if (Math.abs(T.odChodnika(q[0], q[1])) < 0.4 && T.odChodnika(p[0] + p[2] * (t + 1), p[1] + p[3] * (t + 1)) < 0.2 && w < naj) { naj = w; out[co] = { u: q, p, szer, wjazd: wPlocie ? wjazd : null }; }
          continue;
        }
        for (const e of G.kraw) {
          const zas = DOJSCIA.zasieg + e.d.jezdnia / 2;
          if (p[0] < e.r[0] - zas || p[0] > e.r[2] + zas || p[1] < e.r[1] - zas || p[1] > e.r[3] + zas) continue;
          const k = e.L.rzut(p[0], p[1]), brzeg = k.d - e.d.jezdnia / 2;
          if (brzeg > DOJSCIA.zasieg || brzeg < 0) continue;
          const c = e.L.punkt(k.s), dx = c[0] - p[0], dy = c[1] - p[1], w = kara + Math.abs(u) * 3 + brzeg * 0.6 + (e.d.kiedy ? 5 : 0);
          if (w >= naj || (dx * p[2] + dy * p[3]) / (k.d || 1) < 0.8) continue;
          if (Z.trafia(prostokat4((p[0] + c[0]) / 2 + p[2] * 0.15, (p[1] + c[1]) / 2 + p[3] * 0.15, Math.atan2(dy, dx), Math.max(0.2, k.d - 0.3), szer), 0, inny)) continue;
          naj = w; out[co] = { e, s: k.s, p, szer, wjazd: wPlocie ? wjazd : null };
        }
      }
    }
    const q = out[co];
    if (q?.e) q.e.przyp.push(q);
  }
  return out;
}

/** Ślepy koniec za skrzyżowaniem ma co najmniej tyle metrów, żeby zmieściły się w nim naroża. */
const KIKUT = 9;
/** Usuwa drogi opcjonalne i resztki, których nikt nie używa, i skraca ślepe końce do ostatniego dojazdu. */
function przytnij(G, dane) {
  const stopien = new Map(), licz = () => { stopien.clear(); for (const e of G.kraw) if (!e.brak) { stopien.set(e.a, (stopien.get(e.a) || 0) + 1); stopien.set(e.b, (stopien.get(e.b) || 0) + 1); } }, zUlicy = new Set(G.ulica.map((u) => u.w));
  const plac = (v, e) => G.place.find((p) => p.w === v && (p.c.kiedy || null) === e.d.kiedy);
  // drogi opcjonalne: zostają te z dojazdami i te, którymi się do nich dochodzi od dróg stałych
  const stale = new Set(), potrzebne = new Set(), skad = new Map();
  for (const e of G.kraw) if (!e.d.kiedy) { stale.add(e.a); stale.add(e.b); }
  for (let kol = [...stale]; kol.length;) { const nast = []; for (const v of kol) for (const e of G.przy.get(v) || []) { if (!e.d.kiedy || !e.ok) continue; const o = e.a === v ? e.b : e.a; if (!stale.has(o) && !skad.has(o)) { skad.set(o, e); nast.push(o); } } kol = nast; }
  for (const e of G.kraw) if (e.d.kiedy && e.przyp.length) { potrzebne.add(e); if (!stale.has(e.a) && !stale.has(e.b)) for (let v = e.a; skad.has(v);) { const q = skad.get(v); if (potrzebne.has(q) && q !== e) break; potrzebne.add(q); v = q.a === v ? q.b : q.a; } }
  for (const e of G.kraw) if (e.d.kiedy && !potrzebne.has(e)) { e.brak = true; for (const v of [e.a, e.b]) { const p = plac(v, e); if (p) p.brak = true; } }
  for (let zm = true; zm;) {
    zm = false; licz();
    for (const e of G.kraw) {
      if (e.brak || e.przyp.length) continue;
      const slepy = [e.a, e.b].filter((v) => stopien.get(v) === 1 && !zUlicy.has(v));
      // szkielet z placem na końcu zostaje; zaułek bez domów i kikuty znikają
      if (slepy.length && (e.d.kiedy || !plac(slepy[0], e) || e.L.L < 20)) { e.brak = true; zm = true; for (const v of slepy) { const p = plac(v, e); if (p) p.brak = true; } }
    }
  }
  licz();
  for (const e of G.kraw) {
    if (e.brak || !e.przyp.length) continue;
    for (const k of [1, 0]) {
      const v = k ? e.b : e.a;
      if (stopien.get(v) !== 1 || zUlicy.has(v) || plac(v, e)) continue;
      const m = e.przyp.map((q) => q.s), s = k ? Math.min(e.L.L, Math.max(KIKUT, ...m.map((q) => q + 5))) : Math.max(0, Math.min(e.L.L - KIKUT, ...m.map((q) => q - 5)));
      if (k ? e.L.L - s < 1 : s < 1) continue;
      const L = new Linia(k ? e.L.wytnij(0, s) : e.L.wytnij(s, e.L.L)), p = k ? L.P[L.P.length - 1] : L.P[0], w = G.wezly.push([p[0], p[1]]) - 1;
      if (!k) for (const q of e.przyp) q.s -= s;
      e.L = L; if (k) e.b = w; else e.a = w;
      stopien.set(w, 1);
    }
  }
  void dane;
}

// ------------------------------------------------------------------------------------------------ podłączenie do ulic

const indeksy = new WeakMap(), BOK = 64;
/** Krawędzie dróg w gruncie w kratce (pamięć po tablicy krawędzi stanu). */
function indeksUlic(stan) {
  let I = indeksy.get(stan.krawedzie);
  if (I && I.wezly === stan.wezly) return I.m;
  const m = new Map(), W = stan.wezly;
  stan.krawedzie.forEach((k, e) => {
    if (rodzajKrawedzi(W, k) !== 0) return;
    const A = W[k.a], B = W[k.b], r = polSzerokosci(k.klasa) + 6;
    for (let cx = Math.floor((Math.min(A.x, B.x) - r) / BOK); cx <= Math.floor((Math.max(A.x, B.x) + r) / BOK); cx++) for (let cy = Math.floor((Math.min(A.y, B.y) - r) / BOK); cy <= Math.floor((Math.max(A.y, B.y) + r) / BOK); cy++) { const q = `${cx},${cy}`; if (m.has(q)) m.get(q).push(e); else m.set(q, [e]); }
  });
  indeksy.set(stan.krawedzie, { wezly: stan.wezly, m });
  return m;
}
/** Krawędź ulicy, na której chodniku leży punkt (x, y): { e, t, lewa, d } albo null; `kier` — w którą stronę jest ulica. */
export function krawedzUlicy(stan, x, y, kier = null) {
  const W = stan.wezly, l = indeksUlic(stan).get(`${Math.floor(x / BOK)},${Math.floor(y / BOK)}`) || [];
  let naj = 6, out = null;
  for (const e of l) {
    const k = stan.krawedzie[e], A = W[k.a], B = W[k.b], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2)), ex = A.x + dx * t - x, ey = A.y + dy * t - y, d = sq(ex * ex + ey * ey), o = Math.abs(d - polSzerokosci(k.klasa));
    if (o >= naj || (kier && (ex * kier[0] + ey * kier[1]) / (d || 1) < 0.5)) continue;
    naj = o; out = { e, t, lewa: dx * (y - A.y) - dy * (x - A.x) > 0, d };
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ strefa za inną strefą

const paski = (f) => (f.t === 'suma' ? f.a.flatMap(paski) : [f]).filter((q) => q.t === 'pas' && q.p.length > 1);
/** Po której stronie łamanej leży punkt, którego rzut to `s`: dodatnio po lewej. */
const poKtorej = (L, s, x, y) => { const p = L.punkt(s), k = L.kier(s); return k[0] * (y - p[1]) - k[1] * (x - p[0]); };
/** Po której stronie ulicy (oś `L`, pas o połowie szerokości `pol`) leży strefa: 1, −1 albo 0, gdy obejmuje jej koniec z obu stron. */
function stronaPasa(L, pol, ksztalt) {
  let plus = 0, minus = 0;
  for (const q of pierscienie(ksztalt)) for (const [x, y] of q.p) { const r = L.rzut(x, y); if (r.d > pol + 26) continue; if (poKtorej(L, r.s, x, y) > 0) plus++; else minus++; }
  return minus <= 0.1 * plus ? 1 : plus <= 0.1 * minus ? -1 : 0;
}
/** Ile metrów od chodnika zaczyna się strefa po stronie każdej ulicy jej frontu ([0, 26, …]; 0 — dochodzi do ulicy). */
export function odsunFrontu(stan, strefa) {
  const W = stan.wezly, I = indeksUlic(stan);
  return paski(strefa.front).map((q) => {
    // oś frontu leży na krawędzi stanu: klasa tej krawędzi daje prawdziwą połowę szerokości ulicy
    const x = (q.p[0][0] + q.p[1][0]) / 2, y = (q.p[0][1] + q.p[1][1]) / 2;
    let naj = 1, pol = null;
    for (const e of I.get(`${Math.floor(x / BOK)},${Math.floor(y / BOK)}`) || []) { const k = stan.krawedzie[e], A = W[k.a], B = W[k.b], dx = B.x - A.x, dy = B.y - A.y, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / (dx * dx + dy * dy || 1))), d = sq((A.x + dx * t - x) ** 2 + (A.y + dy * t - y) ** 2); if (d < naj) { naj = d; pol = polSzerokosci(k.klasa); } }
    const od = pol === null ? 0 : q.pol - 15 - pol;
    return od > 1 ? r2(od) : 0;
  });
}
/**
 * SĄSIEDZTWO STREF. Strefa, przed którą przy ulicy stoi inna strefa (mieszkania za rzędem sklepów), dojeżdża przez tamtą. Zwraca mapę klucz
 * strefy → pola do dopisania do jej rekordu przed ułożeniem budynków, tylko dla stref, których to dotyczy:
 *  - `odsun` — ile metrów od chodnika strefa się zaczyna po stronie każdej ulicy (gdy nigdzie do niej nie dochodzi), `przedStrefa` —
 *    budowle osobne i cokół cytadeli na drodze do ulicy albo na skraju ziemi strefy, `bramyPrzed` — wjazdy innych stref (wspólna droga zamiast drugiej tuż obok),
 *    `skrzyzowania` — [x, y, r]: skrzyżowania przy strefie, od których wjazdy trzymają się z dala;
 *  - `przejazdy` — pasy ziemi tej strefy, które zajmą drogi stref z tyłu,
 *  - `ksztalt` — kształt bez resztek między siatkami ulic (`bezResztek`): dookoła ronda i w narożach droga osiedla idzie wtedy bez przerwy.
 * Od tych pól zależy układ, więc należą też do klucza pamięci strefy (`podpis`). `komorka(x, y)` — czy jest tam komórka zabudowy (może nie być).
 */
export function sasiedztwoOsiedli(stan, strefy, { komorka = null } = {}) {
  const out = new Map(), pole = (kl) => { let m = out.get(kl); if (!m) out.set(kl, m = {}); return m; }, c = stan.cytadela, H = c ? c.bok / 2 : 0;
  const zawady = (stan.budowle || []).map(rogiBudowli).filter((q) => q.length).concat(c ? [[[c.x - H, c.y - H], [c.x + H, c.y - H], [c.x + H, c.y + H], [c.x - H, c.y + H]]] : []).map((q) => ({ q: q.map(([x, y]) => [r2(x), r2(y)]), r: ramka4(q) }));
  const resztki = new Map();
  strefy = strefy.map((s) => { const q = bezResztek(stan, s, strefy, zawady, komorka); if (!q) return s; pole(s.klucz).ksztalt = q.ksztalt; resztki.set(s.klucz, q.ktore); return { ...s, ksztalt: q.ksztalt }; });
  const kol = strefy.map((s) => { const odsun = odsunFrontu(stan, s), P = paski(s.front); return { s, odsun: odsun.some((v) => v) ? odsun : null, naj: Math.max(0, ...odsun), P, r: P.map((q) => { const f = ramka4(q.p); return [f[0] - q.pol, f[1] - q.pol, f[2] + q.pol, f[3] + q.pol]; }) }; }).sort((a, b) => a.naj - b.naj || a.s.pole - b.s.pole || (a.s.klucz < b.s.klucz ? -1 : 1));
  const zachodza = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], skrz = skrzyzowaniaStanu(stan);
  for (const k of kol) {
    if (k.odsun) pole(k.s.klucz).odsun = k.odsun;
    const obok = skrz.filter(([x, y, r]) => k.r.some((q) => x > q[0] - 40 && x < q[2] + 40 && y > q[1] - 40 && y < q[3] + 40) && k.P.some((q) => new Linia(q.p).rzut(x, y).d < r));
    if (obok.length) pole(k.s.klucz).skrzyzowania = obok;
    // tylko budowle na pasie między ulicą a strefą (po jej stronie ulicy) albo zachodzące na jej ziemię: postawiona obok albo naprzeciwko nie zmienia
    // klucza strefy i nic nie przebudowuje
    const L = k.P.map((q) => new Linia(q.p)), R = ramka4(pierscienie(k.s.ksztalt).flatMap((q) => q.p));
    const strony = L.map((l, i) => stronaPasa(l, k.P[i].pol, k.s.ksztalt));
    const przed = zawady.filter((w) => k.r.some((r, i) => zachodza(r, w.r) && brzegZawady(w).some(([x, y]) => { const q = L[i].rzut(x, y); return q.d < k.P[i].pol && strony[i] * poKtorej(L[i], q.s, x, y) >= 0; })) || (zachodza(R, w.r) && brzegZawady(w).some(([x, y]) => wKsztalcie(k.s.ksztalt, x, y))));
    if (przed.length) pole(k.s.klucz).przedStrefa = przed.map((w) => w.q);
    k.rek = { ...k.s, ...(out.get(k.s.klucz) || {}) };
  }
  const przej = [];
  for (const [i, k] of kol.entries()) {
    if (!szkieletOsiedla(k.rek).wjazdy.some((w) => w.przejazd)) continue;
    // wjazdy stref policzonych wcześniej przy tych samych ulicach
    const bramy = [];
    for (const z of kol.slice(0, i)) if (k.r.some((r) => z.r.some((q) => zachodza(r, q)))) for (const b of bramyStrefy(z.rek)) if (k.P.some((q) => { const d = new Linia(q.p).rzut(b[0], b[1]).d; return d < q.pol; })) bramy.push(b);
    if (bramy.length) { pole(k.s.klucz).bramyPrzed = bramy; k.rek = { ...k.rek, bramyPrzed: bramy }; }
    for (const q of przejazdyStrefy(k.rek)) przej.push([k, q]);
  }
  for (const [k, q] of przej) {
    const R = prostokat4(q.x, q.y, q.obrot, q.dl, q.gl), g = ramka4(R);
    for (const z of kol) if (z !== k && zachodza(szkieletOsiedla(z.rek).T.ramka, g) && wchodzi(szkieletOsiedla(z.rek).T, R)) { const o = pole(z.s.klucz); (o.przejazdy || (o.przejazdy = [])).push(q); }
  }
  for (const s of strefy) if (s.pelna) Object.assign(pole(s.klucz), { pelna: s.pelna, dzialki: s.dzialki, dzielona: s.dzielona });
  for (const [kl, m] of out) m.podpis = skrotTekstu(JSON.stringify([m.odsun || 0, m.przedStrefa || 0, m.bramyPrzed || 0, m.skrzyzowania || 0, m.przejazdy || 0, resztki.get(kl) || 0, ...(m.pelna ? [m.pelna.klucz, m.dzialki, !!m.dzielona] : [])]));
  return out;
}

/** Dopisek klucza strefy z drogami: wersja układu i `podpis` sąsiedztwa. */
export const dopisekDrog = (pola) => `#drogi${WERSJA_UKLADU}${pola?.podpis ? `.${pola.podpis}` : ''}`;
/** Wersja układu dróg w kluczu strefy; 0 — strefa bez dróg wewnętrznych. */
export const wersjaDrog = (klucz) => { const m = /#drogi(\d+)/.exec(String(klucz)); return m ? +m[1] : 0; };

const pelne = new WeakMap(), RESZTKA = 12;   // promień wpisany [m]: najmniejsza komórka ma ok. 13 m
/**
 * RESZTKI: małe dziury w kształcie strefy, w których siatki komórek sąsiednich ulic się nie schodzą (naroże, rondo). Nikt nie może tam niczego
 * pomalować, więc należą do strefy, która je otacza. Pole, którego gracz nie pomalował, zostaje dziurą, tak samo miejsce z budowlą, ulicą albo inną
 * strefą. Zwraca { ksztalt, ktore } (ten sam obiekt dla tego samego kształtu) albo null, gdy nie ma czego wypełnić.
 */
function bezResztek(stan, s, strefy, zawady, komorka) {
  const k = s.ksztalt;
  if (k.t !== 'roznica' || !k.b?.length) return null;
  const ktore = [];
  k.b.forEach((d, nr) => {
    if (d.t !== 'wielokat') return;
    const r = ramka4(d.p), P = [];
    if (Math.min(r[2] - r[0], r[3] - r[1]) > 90) return;
    // próbki co 2 m w środku dziury; punkt dalszy od brzegu niż RESZTKA — zmieściłaby się tam komórka
    const brzeg = new Linia([...d.p, d.p[0]], true);
    for (let x = r[0] + 1; x < r[2]; x += 2) for (let y = r[1] + 1; y < r[3]; y += 2) { if (!wWielokacie(d.p, x, y)) continue; if (brzeg.rzut(x, y).d > RESZTKA) return; P.push([x, y]); }
    if (komorka && P.some(([x, y]) => komorka(x, y))) return;
    if (P.some(([x, y]) => naUlicy(stan, x, y))) return;
    if (zawady.some((w) => w.r[0] < r[2] && w.r[2] > r[0] && w.r[1] < r[3] && w.r[3] > r[1] && (P.some(([x, y]) => wWielokacie(w.q, x, y)) || w.q.some(([x, y]) => wWielokacie(d.p, x, y))))) return;
    for (const o of strefy) { if (o === s) continue; if (pierscienie(o.ksztalt).some((q) => q.p.some(([x, y]) => x > r[0] && x < r[2] && y > r[1] && y < r[3] && wWielokacie(d.p, x, y) && brzeg.rzut(x, y).d > 0.1) || (P.length && wWielokacie(q.p, P[0][0], P[0][1]) && P.every(([x, y]) => wKsztalcie(o.ksztalt, x, y))))) return; }
    ktore.push(nr);
  });
  if (!ktore.length) return null;
  let m = pelne.get(k);
  if (!m) pelne.set(k, m = {});
  const kl = ktore.join(',');
  if (!m[kl]) { const zost = k.b.filter((_, nr) => !ktore.includes(nr)); m[kl] = zost.length ? roznica(k.a, ...zost) : k.a; }
  return { ksztalt: m[kl], ktore };
}
/** Punkty na obwodzie budowli co ok. 2 m, wsunięte o 5 cm do środka (sam styk to nie zachodzenie). */
function brzegZawady(w) {
  if (w.brzeg) return w.brzeg;
  const n = w.q.length, cx = w.q.reduce((a, p) => a + p[0], 0) / n, cy = w.q.reduce((a, p) => a + p[1], 0) / n, L = new Linia([...w.q, w.q[0]], true), ile = Math.max(8, Math.ceil(L.L / 2)), out = [];
  for (let i = 0; i < ile; i++) { const [x, y] = L.punkt((L.L * i) / ile), dx = cx - x, dy = cy - y, l = 0.05 / (sq(dx * dx + dy * dy) || 1); out.push([x + dx * l, y + dy * l]); }
  return w.brzeg = out;
}
/** Wielokąty kształtu strefy z `ksztaltStrefy` (obrysy i dziury). */
const pierscienie = (k) => (k.t === 'roznica' ? [...pierscienie(k.a), ...k.b] : k.t === 'suma' ? k.a.flatMap(pierscienie) : k.t === 'wielokat' ? [k] : []);
const wKsztalcie = (k, x, y) => (k.t === 'roznica' ? wKsztalcie(k.a, x, y) && !k.b.some((q) => wKsztalcie(q, x, y)) : k.t === 'suma' ? k.a.some((q) => wKsztalcie(q, x, y)) : k.t === 'wielokat' && wWielokacie(k.p, x, y));
const naUlicy = (stan, x, y) => (indeksUlic(stan).get(`${Math.floor(x / BOK)},${Math.floor(y / BOK)}`) || []).some((e) => { const k = stan.krawedzie[e], A = stan.wezly[k.a], B = stan.wezly[k.b], dx = B.x - A.x, dy = B.y - A.y, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / (dx * dx + dy * dy || 1))); return (A.x + dx * t - x) ** 2 + (A.y + dy * t - y) ** 2 < polSzerokosci(k.klasa) ** 2; });
/** Skrzyżowania w gruncie: [x, y, r] — środek i promień, w którym nie powinno być wjazdu (pasy, przejścia, kolejka do skrzyżowania). */
function skrzyzowaniaStanu(stan) {
  const ile = new Map();
  for (const k of stan.krawedzie) { if (rodzajKrawedzi(stan.wezly, k) !== 0) continue; for (const v of [k.a, k.b]) { const o = ile.get(v) || [0, 0]; o[0]++; o[1] = Math.max(o[1], polSzerokosci(k.klasa)); ile.set(v, o); } }
  return [...ile].filter(([, o]) => o[0] >= 3).map(([v, o]) => [r2(stan.wezly[v].x), r2(stan.wezly[v].y), o[1] + 26]);
}
/** Czy prostokąt zachodzi na strefę (próbki co ~4 m). */
function wchodzi(T, R) {
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) { const u = 0.02 + (0.96 * i) / 12, v = 0.02 + (0.96 * j) / 4, x = R[0][0] + (R[1][0] - R[0][0]) * u + (R[3][0] - R[0][0]) * v, y = R[0][1] + (R[1][1] - R[0][1]) * u + (R[3][1] - R[0][1]) * v; if (T.w(x, y)) return true; }
  return false;
}
const skrotTekstu = (t) => { let h = 2166136261; for (let k = 0; k < t.length; k++) h = Math.imul(h ^ t.charCodeAt(k), 16777619); return (h >>> 0).toString(36); };

/** Sieć strefy podłączona do ulic stanu miasta: wjazdy dostają { e, t, lewa }; wjazd, przy którym nie ma ulicy, odpada. */
export function drogiOsiedla(stan, strefa, budynki) {
  const S = siecOsiedla(strefa, budynki), wjazdy = [];
  for (const w of S.wjazdy) { const k = krawedzUlicy(stan, w.x, w.y, w.kier); if (k) wjazdy.push({ wezel: w.wezel, e: k.e, t: +k.t.toFixed(5), lewa: k.lewa, rodzaj: w.rodzaj }); }
  return { ...S, wjazdy };
}
