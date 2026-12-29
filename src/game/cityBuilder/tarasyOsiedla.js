// City builder — TARASY OSIEDLA NA ZBOCZU: dom stoi poziomo na wysokości swojego progu, a grunt pod nim idzie dalej stokiem. Od strony wzniesienia
// zasypywał ogródek i parter (na pięciu pagórkowatych lądowiskach u 42% i 22% domów). Tutaj grunt pod każdym rzutem jest ścięty do poziomu domu, a
// po obwodzie, tam gdzie teren obok leży wyżej, stoi mur oporowy. Czysty JS, bez three i DOM.
//
// POZIOM DOMU (`poziomDomu`): zwykle próg przy chodniku. Dom idzie wyżej, gdy droga za nim leży wyżej (wtedy do garażu wjeżdża się równo, a od ulicy
// widać dolną kondygnację), gdy chodnik przed frontem mocno się wznosi albo gdy mur z tyłu byłby wyższy niż `TARASY.tyl`.
// WSPÓLNY TARAS: w rzędzie grunt między sąsiednimi domami należy do tarasów, po połowie, więc między nimi nie zostaje grzebień ziemi.
// PODWÓRKA: duży dom ma na działce trawniki, dojścia, drzewa i plac zabaw, mały pas zieleni przy murze (`podworkaOsiedla.js`, opcja `podworka`).
// WYSOKOŚĆ gruntu na tarasie to min(teren, poziom). Część domu nad terenem niesie cokół (`cokoly3D.js`), jak dotąd.
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { R } from '../cityPlan/grunt/przekroje.js';
import { KAWALEK } from '../cityPlan/grunt/gruntMiasta.js';
import { KRATKA } from './naTerenie.js';
import { polowa } from './osiedlePlyta.js';
import { Linia, h01, naScianie, punktProgu, rzutBudynku } from './osiedleGeometria.js';
import { LASY, drzewoGatunku } from '../cityPlan/lasy.js';
import { CHODNIK_PLACU, naOdcinku } from './osiedleGrunt.js';
import { odegnijZeSwiata } from '../cityPlan/giecieBudynkow.js';
import { nadGruntem } from './podlogaBudynku.js';
import { BETON, balustrada, krokiUkladu, pasPrzyMurze, polozPodworko, rzutDzialki } from './podworkaOsiedla.js';

export const TARASY = Object.freeze({
  /** Przerwa między domami rzędu [m], którą dzielą ich tarasy. */
  przerwa: 6,
  /** Chodnik przed frontem najwyżej tyle nad podłogą [m], mur z tyłu najwyżej taki [m], droga z garażem najwyżej tyle wyżej [m]. */
  front: 1.2, tyl: 4.5, garaz: 0.6,
  /** Wysokość dolnej kondygnacji [m]. */
  kondygnacja: 2.8,
  /** Mniejszej różnicy nie ma co ścinać [m]: działka domu i tak wychodzi wyżej niż plac obok (0,20 i 0,17). */
  najmniej: 0.02,
  /** Mur: korona nad gruntem obok, wyższy parapet od tej głębokości, grubość, zapas w dół [m]. */
  korona: 0.27, parapet: 0.5, odGlebokosci: 1.1, grubosc: 0.28, wGrunt: 0.3,
  /** Od tej wysokości mur rzuca cień [m]. */
  zCieniem: 1,
  /** Mur wyższy niż tyle [m] dzieli się na dwa stopnie: za działką wychodzi półka z zielenią, tak szeroka [m], jak pozwala wolna ziemia strefy. */
  wysoki: 6, polka: Object.freeze([3.2, 2.2, 1.5]),
  /** Tyle [m] nowy dom może zachodzić na stary, który jeszcze stoi (tyle dopuszcza wzrost), a taras dostaje od razu. */
  zaklad: 0.7,
  /** Mur stoi na własnej działce: poza jej granicę wychodzi najwyżej tyle [m], a przy samym chodniku albo obcej działce wcale. */
  naZewnatrz: 0.1,
  /** Wejście i wjazd [m]: największa różnica do pokonania pochylnią, jej długość w głąb podwórka, szerokość podjazdu, dojścia i bramy zakładu. */
  pochylnia: 1.3, wGlab: 2.2, podjazd: 3.2, dojscie: 1.8, brama: 9,
  /** Pochylnia przed działką ma najwyżej takie nachylenie; przy różnicy do tylu [m] do wejścia prowadzą schody (`DOL.prog` w `cokoly3D.js`), wyższa ma drzwi w dolnej kondygnacji. */
  stromo: 0.35, schody: 2.4,
  /** Płyta zamykająca szparki leży tyle pod najniższym gruntem [m]: zapas na głęboki taras sąsiedniej strefy. */
  podklad: 4,
  /** Wysokość nawierzchni tarasu nad jego poziomem [m]: pod działką domu (0,20), równo z tym, co leży obok. */
  nawierzchnia: 0.15,
  /** Końce pochylni nad gruntem [m]: na działce domu i na nawierzchni przed nią. */
  naDzialce: 0.205, przed: 0.19
});
const T = TARASY, { oczko: OCZKO, przes: PRZES } = KRATKA;

/** Najniższy i najwyższy grunt wzdłuż ściany `strona` domu `b`, `od` metrów przed nią. */
function wzdluz(b, strona, grunt, od = 0.05) {
  const L = strona < 2 ? b.dl : b.gl, n = Math.max(2, Math.ceil(L / 4)); let a = Infinity, c = -Infinity;
  for (let i = 0; i <= n; i++) { const p = naScianie(b, strona, (2 * i) / n - 1), h = grunt(p[0] + p[2] * od, p[1] + p[3] * od); if (h < a) a = h; if (h > c) c = h; }
  return [a, c];
}
/** Po której stronie domu leży punkt na jego ścianie: 0 — front, 1 — tył, 2 i 3 — boki. */
function stronaPunktu(b, x, y) { let naj = 0, d = Infinity; for (let s = 0; s < 4; s++) { const p = naScianie(b, s, 0), q = Math.abs((x - p[0]) * p[2] + (y - p[1]) * p[3]); if (q < d) { d = q; naj = s; } } return naj; }

/**
 * Poziom gruntu, na którym stoi dom [m]: { L, prog }. `auto` — garaż z sieci dróg ({ x, y }) albo null, `typ` — typ strefy, `grunt(x, y)` — miasto
 * bez tarasów.
 */
export function poziomDomu(b, auto, typ, grunt) {
  const prog = grunt(...punktProgu(b)), garaz = auto ? stronaPunktu(b, auto.x, auto.y) : -1;
  // zakład: brama musi być równo z drogą, a plac może leżeć głęboko między murami
  if (typ === 'przemyslowa') return { L: auto ? grunt(auto.x, auto.y) : prog, prog };
  let L = Math.max(prog, wzdluz(b, 0, grunt, 0.3)[1] - T.front);
  const tyl = wzdluz(b, 1, grunt, 0.3)[1];
  if (garaz === 1) { const A = grunt(auto.x, auto.y); if (A - prog > (typ === 'handlowa' ? T.kondygnacja : T.garaz)) L = Math.max(L, A); }
  // za wysoki mur z tyłu: dom idzie o całe kondygnacje w górę, najwyżej trzy
  if (tyl - L > T.tyl) L = Math.max(L, prog + T.kondygnacja * Math.min(3, Math.ceil((tyl - prog - T.tyl) / T.kondygnacja)));
  return { L, prog };
}

/** Kratka czworokątów tarasów: który leży pod punktem. */
export class KratkaTarasow {
  constructor(K = 16) { this.K = K; this.m = new Map(); this.ile = 0; }
  klucz(i, j) { return (i + 32768) * 65536 + j + 32768; }
  komorki(q, f) { const { K } = this; for (let i = Math.floor(q.x0 / K); i <= Math.floor(q.x1 / K); i++) for (let j = Math.floor(q.y0 / K); j <= Math.floor(q.y1 / K); j++) f(this.klucz(i, j)); }
  dodaj(q) { this.ile++; this.komorki(q, (k) => { const l = this.m.get(k); if (l) l.push(q); else this.m.set(k, [q]); }); }
  usun(q) { this.ile--; this.komorki(q, (k) => { const l = this.m.get(k), i = l ? l.indexOf(q) : -1; if (i >= 0) { l.splice(i, 1); if (!l.length) this.m.delete(k); } }); }
  /** Czworokąt, w którego wnętrzu leży punkt, albo null; `bez` — pomijany dom. */
  w(x, y, bez = null) {
    const l = this.m.get(this.klucz(Math.floor(x / this.K), Math.floor(y / this.K)));
    // ramka z zapasem: szew między częściami tarasu leży dokładnie na niej, a o tym, czyj jest punkt, mówi `wewnatrz`
    if (l) for (const q of l) if (q.id !== bez && x > q.x0 - 0.02 && x < q.x1 + 0.02 && y > q.y0 - 0.02 && y < q.y1 + 0.02 && wewnatrz(q.p, x, y, q.brzeg)) return q;
    return null;
  }
  /** Czworokąty, których ramki zachodzą na prostokąt. */
  wRamce(x0, y0, x1, y1, out = []) {
    out.length = 0; const { K } = this;
    for (let i = Math.floor(x0 / K); i <= Math.floor(x1 / K); i++) for (let j = Math.floor(y0 / K); j <= Math.floor(y1 / K); j++) { const l = this.m.get(this.klucz(i, j)); if (l) for (const q of l) if (q.x0 < x1 && q.x1 > x0 && q.y0 < y1 && q.y1 > y0 && !out.includes(q)) out.push(q); }
    return out;
  }
}
/** Punkt w wielokącie wypukłym `p` (przeciwnie do zegara), głębiej niż centymetr od brzegu tarasu; szew między częściami tego samego tarasu należy do obu. */
function wewnatrz(p, x, y, brzeg = null) {
  for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[i + 1 === n ? 0 : i + 1], dx = b[0] - a[0], dy = b[1] - a[1]; if (dx * (y - a[1]) - dy * (x - a[0]) < (!brzeg || brzeg[i] ? 0.01 : -0.01) * Math.sqrt(dx * dx + dy * dy)) return false; }
  return true;
}

const czworokat = (id, L, p, brzeg, rodzaj, b) => ({ id, L, p, brzeg, rodzaj, b, x0: Math.min(p[0][0], p[1][0], p[2][0], p[3][0]), y0: Math.min(p[0][1], p[1][1], p[2][1], p[3][1]), x1: Math.max(p[0][0], p[1][0], p[2][0], p[3][0]), y1: Math.max(p[0][1], p[1][1], p[2][1], p[3][1]) });

/** Sąsiad w rzędzie za ścianą boczną `strona` (2 albo 3): odległość do niego [m] albo null. */
function przerwaObok(b, strona, domy) {
  const p = naScianie(b, strona, 0); let naj = null;
  for (const c of domy) {
    if (c === b || (c.x - b.x) ** 2 + (c.y - b.y) ** 2 > ((b.dl + c.dl) / 2 + T.przerwa + 4) ** 2) continue;
    for (const s of [2, 3]) {
      const q = naScianie(c, s, 0), dx = q[0] - p[0], dy = q[1] - p[1], d = dx * p[2] + dy * p[3];
      if (p[2] * q[2] + p[3] * q[3] < -0.9 && d > 0.05 && d <= T.przerwa && Math.abs(dy * p[2] - dx * p[3]) < 8 && (naj === null || d < naj)) naj = d;
    }
  }
  return naj;
}

/**
 * TARASY STREFY, po kawałku pracy na krok (`yield`), wynik przez `return`. `budynki` — domy, które mają stać na tarasach. Gdy nachodzą na siebie,
 * ziemię ścina wcześniejszy z listy (stary dom, dopóki stoi), ale poziom podłogi dostaje każdy, więc nowy dom potem nie skacze, `siec` — ich drogi (`siecOsiedla`), `grunt(x, y)` — wysokość miasta bez tarasów. Wynik: { podlogi:
 * Map(id → poziom gruntu pod domem), pola: [czworokąty ściętego gruntu], kratka, kawalki — podłogi, mury i podwórka z gotową wysokością (`bezwzgledne`),
 * propy — zieleń i meble podwórek (`z` też gotowe, `dom` — czyje), ramka, liczby }.
 * `podworka` — { model(dom) → nazwa modelu, katalog, gatunki, rabaty, ziarno }; bez tego działki zostają betonowe. `wStrefie(x, y)` — czy punkt leży na
 * ziemi strefy: bez tego wysoki mur zostaje jeden.
 */
export function* krokiTarasow({ typ, budynki, siec, grunt, naKrok = 8, podworka = null, wStrefie = null }) {
  const podlogi = new Map(), K = new KratkaTarasow(), pola = [], B = new Bufor(KAWALEK), przemysl = typ === 'przemyslowa', zajete = [];
  const trawa = typ === 'mieszkaniowa' ? R.trawnik : przemysl ? R.plac : R.plac_kamien, stoja = [], wolne = (q, id, zaklad = 0.05) => !K.wRamce(q.x0, q.y0, q.x1, q.y1, zajete).some((r) => r.id !== id && nachodza(q.p, r.p, zaklad));
  let n = 0, wyzej = 0;
  for (const b of budynki) {
    if (++n % (2 * naKrok) === 0) yield;
    const { L, prog } = poziomDomu(b, siec.budynki[b.id]?.auto || null, typ, grunt), Q = rzutBudynku(b, 8);
    const czesci = Q.map((p, i) => czworokat(b.id, L, p, [true, i === Q.length - 1, true, i === 0], przemysl ? R.plac : R.sciezka, b));
    podlogi.set(b.id, L); if (Math.abs(L - prog) > 0.02) wyzej++;
    if (!czesci.every((q) => wolne(q, b.id, T.zaklad))) continue;                       // stoi tu jeszcze starszy dom: ziemię pod nowym zetnie następny przelew
    stoja.push({ b, L, czesci });
    // ścina się tylko tam, gdzie grunt wystaje nad poziom domu
    if (czesci.some((q) => skrajnyGrunt(q, grunt).gora - L > T.najmniej)) for (const q of czesci) { K.dodaj(q); pola.push(q); }
  }
  // przerwy w rzędzie: po połowie do obu tarasów
  for (const { b, L, czesci } of stoja) for (const strona of [2, 3]) {
    if (++n % (4 * naKrok) === 0) yield;
    const d = przerwaObok(b, strona, budynki); if (d === null) continue;
    const q = strona === 2 ? czesci[0] : czesci[czesci.length - 1], k = strona === 2 ? 3 : 1, w = naScianie(b, strona, 0), ex = w[2] * d / 2, ey = w[3] * d / 2, [f, t] = strona === 2 ? [q.p[0], q.p[3]] : [q.p[1], q.p[2]];
    // [front, front, tył, tył] przeciwnie do zegara, jak rzut domu
    const p = strona === 2 ? [[f[0] + ex, f[1] + ey], f, t, [t[0] + ex, t[1] + ey]] : [f, [f[0] + ex, f[1] + ey], [t[0] + ex, t[1] + ey], t];
    const c = czworokat(b.id, L, p, strona === 2 ? [true, false, true, true] : [true, true, true, false], trawa, b);
    if (skrajnyGrunt(c, grunt).gora - L <= T.najmniej || !wolne(c, b.id)) continue;
    if (!pola.includes(q)) { K.dodaj(q); pola.push(q); }
    q.brzeg[k] = false; K.dodaj(c); pola.push(c);
  }
  const drogi = pasyDrog(siec), polki = [];
  if (wStrefie) for (const { b, L, czesci } of stoja) {
    if (++n % (4 * naKrok) === 0) yield;
    let poprzednia = null;
    for (const q of czesci) for (let i = 1; i < 4; i++) if (q.brzeg[i] && pola.includes(q)) {
      let s = null; for (const w of T.polka) { s = polka(q, i, L, b, grunt, K, poprzednia && i === 2 ? poprzednia.szer : w); if (!s || (wolne(s, b.id) && naZiemi(s, drogi, wStrefie))) break; s = null; }
      if (!s) { if (i === 2) poprzednia = null; continue; }
      // dom gięty ma tył z kilku części: między ich półkami nie ma muru
      if (i === 2 && poprzednia) { s.L = poprzednia.L; poprzednia.brzeg[0] = false; s.brzeg[2] = false; } if (i === 2) poprzednia = s;
      polki.push(s); K.dodaj(s); pola.push(s);
    }
  }
  let mury = 0, najwyzszy = 0;
  const dzialki = new KratkaTarasow(), wejscia = new Map(), miejsce = new Map();
  for (const { b, L, czesci } of stoja) { for (const q of czesci) dzialki.dodaj(q); wejscia.set(b.id, otwory(b, L, siec, przemysl, grunt)); }
  for (const q of pola) {
    if (++n % naKrok === 0) yield;
    if (!miejsce.has(q.id)) miejsce.set(q.id, q.polka ? 0 : Math.min(...pola.filter((r) => r.id === q.id).map((r) => ileMiejsca(r, dzialki, drogi))));
    podklad(B, q, K, grunt); podloze(B, q, grunt);
    for (let i = 0; i < 4; i++) if (q.brzeg[i]) { const m = mur(B, q, q.p[i], q.p[(i + 1) % 4], K, grunt, miejsce.get(q.id), wejscia.get(q.b.id)); mury += m[0]; if (m[1] > najwyzszy) najwyzszy = m[1]; }
  }
  for (const { b, L } of stoja) { if (++n % (4 * naKrok) === 0) yield; for (const w of wejscia.get(b.id)) if (w.pochylnia) pochylnia(B, L, w, siec, drogi, grunt); }
  const propy = [], ile = { podworka: 0, pasy: 0, polki: polki.length };
  for (const s of polki) zielenPolki(propy, s, grunt, podworka?.gatunki, podworka?.ziarno || 0);
  if (podworka && typ === 'mieszkaniowa') for (const { b, L } of stoja) {
    // rezydencja patrycjusza ma własny ogród
    const model = b.przedRez ? null : podworka.model(b), M = model && rzutDzialki(model); if (!M) continue;
    if (++n % (2 * naKrok) === 0) yield;
    const z = L + nadGruntem(b) + BETON, otw = wejscia.get(b.id), ziarno = hasz(b.id) ^ (podworka.ziarno || 0), U = yield* ukladZPamieci(b, model, M, otw, ziarno, podworka.gatunki);
    let nowe = null;
    if (U) {
      yield; nowe = polozPodworko(B, b, U, { ...podworka, z, ziarno }); ile.podworka++; yield;
      nowe.push(...balustrada(b, { z, ziarno, otwory: otw.filter((o) => -o.d < T.schody), obok: (x, y) => { const h = grunt(x, y), q = K.w(x, y, b.id); return q ? Math.min(h, q.L) : h; } }));
    } else if (pola.some((q) => q.id === b.id)) { nowe = pasPrzyMurze(B, b, M, { z, ziarno, gatunki: podworka.gatunki, otwory: otw, gora: (x, y) => { const h = grunt(x, y), q = K.w(x, y, b.id); return (q ? Math.min(h, q.L) : h) - L; } }); if (nowe.length) ile.pasy++; }
    if (nowe) for (const p of nowe) { p.z += z; propy.push(p); }
  }
  yield;
  const kawalki = B.wynik(), ramka = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const { czesci } of stoja) for (const q of czesci) { ramka.x0 = Math.min(ramka.x0, q.x0 - T.przerwa); ramka.y0 = Math.min(ramka.y0, q.y0 - T.przerwa); ramka.x1 = Math.max(ramka.x1, q.x1 + T.przerwa); ramka.y1 = Math.max(ramka.y1, q.y1 + T.przerwa); }
  for (const k of kawalki) k.bezwzgledne = true;
  return { podlogi, pola, polki, kratka: K, kawalki, propy, ramka: stoja.length ? ramka : null, liczby: { ...ile, propy: propy.length, tarasy: new Set(pola.map((q) => q.id)).size, wyzej, mury: Math.round(mury), najwyzszy: +najwyzszy.toFixed(1), trojkaty: B.trojkaty } };
}
/** Tarasy strefy od razu (`krokiTarasow`). */
export function tarasyStrefy(o) { const g = krokiTarasow(o); let r = g.next(); while (!r.done) r = g.next(); return r.value; }

/** Półka za krawędzią `i` tarasu `q`, w połowie muru, albo null, gdy mur nie jest za wysoki. */
function polka(q, i, L, b, grunt, K, w) {
  const p = q.p[i], r = q.p[(i + 1) % 4], dx = r[0] - p[0], dy = r[1] - p[1], D = Math.sqrt(dx * dx + dy * dy); if (D < 3) return null;
  const nx = dy / D, ny = -dx / D; let naj = 0, dalej = 0;
  for (let k = 0; k <= 6; k++) { const x = p[0] + dx * k / 6, y = p[1] + dy * k / 6, o = K.w(x + nx * 0.1, y + ny * 0.1, q.id), h = grunt(x, y); naj = Math.max(naj, (o ? Math.min(h, o.L) : h) - L); dalej = Math.max(dalej, grunt(x + nx * w, y + ny * w) - L); }
  if (naj <= T.wysoki) return null;
  return { ...czworokat(`${b.id}|polka`, L + dalej / 2, [p, [p[0] + nx * w, p[1] + ny * w], [r[0] + nx * w, r[1] + ny * w], r], [true, true, true, false], R.trawnik, b), polka: true, szer: w };
}
/** Czy cała półka leży na wolnej ziemi strefy, poza drogami i ich chodnikami. */
function naZiemi(s, drogi, wStrefie) {
  const [a, b, c, d] = s.p;
  for (let k = 0; k <= 8; k++) for (const t of [0.3, 1.1]) {
    const x = (a[0] + (d[0] - a[0]) * k / 8) * (1 - t) + (b[0] + (c[0] - b[0]) * k / 8) * t, y = (a[1] + (d[1] - a[1]) * k / 8) * (1 - t) + (b[1] + (c[1] - b[1]) * k / 8) * t;
    if (!wStrefie(x, y) || drogi.some((D) => x > D.x0 && x < D.x1 && y > D.y0 && y < D.y1 && (D.L ? D.L.rzut(x, y).d : Math.sqrt((x - D.x) ** 2 + (y - D.y) ** 2)) < D.r)) return false;
  }
  return true;
}
/** Krzewy i niskie drzewa na półce między dwoma murami. */
function zielenPolki(propy, s, grunt, gatunki, ziarno) {
  if (!gatunki) return;
  const [a, b, , d] = s.p, dl = Math.sqrt((d[0] - a[0]) ** 2 + (d[1] - a[1]) ** 2), z0 = hasz(s.id) ^ ziarno; let u = 1.4;
  for (let k = 0; u < dl - 1.2; k++) {
    const g = h01(z0, k), drzewo = g < 0.22 && u > 2.5 && u < dl - 2.5, w = 0.42 + 0.22 * h01(z0, k, 1), x = a[0] + (d[0] - a[0]) * u / dl + (b[0] - a[0]) * w, y = a[1] + (d[1] - a[1]) * u / dl + (b[1] - a[1]) * w, q = drzewoGatunku(gatunki, drzewo ? 'brzoza' : g < 0.75 ? 'krzew' : 'podszyt', h01(z0, k, 2), h01(z0, k, 3), LASY, drzewo ? 1.9 : 1.2);
    propy.push({ rodzina: 'las', gatunek: q.gatunek, wariant: q.wariant, x, y, z: Math.min(grunt(x, y), s.L) + T.nawierzchnia, kat: g * 40, skala: q.skala, ziarno: g, dom: s.b.id }); u += drzewo ? 3 : 1.6 + 1.2 * h01(z0, k, 4);
  }
}
const hasz = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h & 0x7fffffff; };
/** Układy podwórek policzone ostatnio: tarasy strefy liczą się od nowa przy każdym nowym placu budowy, a podwórko domu zostaje to samo. */
const pamiec = new Map();
function* ukladZPamieci(b, model, M, otw, ziarno, gatunki) {
  const g = { x: b.x, y: b.y, obrot: b.obrot, kappa: b.luk ? b.luk.kappa || 0 : 0, yF: b.luk ? b.luk.yF : -b.gl / 2 }, NORMALNE = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const wejscia = otw.filter((o) => -o.d < T.schody).map((o) => { const [x, y] = odegnijZeSwiata(o.x, o.y, g), [nx, ny] = NORMALNE[stronaPunktu(b, o.x, o.y)]; return { x: Math.round(x * 4) / 4, y: Math.round(y * 4) / 4, nx, ny, auto: o.auto }; });
  const klucz = `${b.id}|${model}|${ziarno}|${gatunki ? 1 : 0}|${wejscia.map((w) => `${w.x},${w.y}`).join(';')}`; let U = pamiec.get(klucz);
  if (U === undefined) { U = yield* krokiUkladu(M, { dl: b.dl, gl: b.gl, wejscia, ziarno, gatunki }); pamiec.set(klucz, U); if (pamiec.size > 600) pamiec.delete(pamiec.keys().next().value); }
  return U;
}

/** Czy dwa czworokąty zachodzą na siebie głębiej niż `zaklad` [m]. */
function nachodza(A, B, zaklad) {
  for (const [P, Q] of [[A, B], [B, A]]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.sqrt(nx * nx + ny * ny); if (l < 1e-6) continue;
    let naj = Infinity; for (const q of Q) naj = Math.min(naj, ((q[0] - a[0]) * nx + (q[1] - a[1]) * ny) / l);
    if (naj > -zaklad) return false;
  }
  return true;
}
/** Najniższy i najwyższy grunt w czworokącie: rogi, brzegi co 4 m i węzły kratki w środku. */
function skrajnyGrunt(q, grunt) {
  let dol = Infinity, gora = -Infinity; const w = (h) => { if (h < dol) dol = h; if (h > gora) gora = h; };
  for (let i = 0; i < 4; i++) { const a = q.p[i], b = q.p[(i + 1) % 4], n = Math.max(1, Math.ceil(Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) / 4)); for (let k = 0; k < n; k++) w(grunt(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)); }
  for (let i = Math.ceil((q.x0 - PRZES) / OCZKO); i * OCZKO + PRZES < q.x1; i++) for (let j = Math.ceil((q.y0 - PRZES) / OCZKO); j * OCZKO + PRZES < q.y1; j++) { const x = i * OCZKO + PRZES, y = j * OCZKO + PRZES; if (wewnatrz(q.p, x, y)) w(grunt(x, y)); }
  return { dol, gora };
}

/** Dzieli wielokąt wypukły na części leżące w jednym trójkącie oczka kratki wysokości i oddaje je do `f`. */
export function naOczka(P, f) {
  let x0 = Infinity, x1 = -Infinity; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
  for (let i = Math.floor((x0 - PRZES) / OCZKO); i * OCZKO + PRZES < x1; i++) {
    const a = i * OCZKO + PRZES; let S = polowa(P, a, 0, 0, 1, -1); if (S) S = polowa(S, a + OCZKO, 0, 0, 1, 1); if (!S) continue;
    let y0 = Infinity, y1 = -Infinity; for (const p of S) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let j = Math.floor((y0 - PRZES) / OCZKO); j * OCZKO + PRZES < y1; j++) {
      const b = j * OCZKO + PRZES; let Q = polowa(S, 0, b, 1, 0, 1); if (Q) Q = polowa(Q, 0, b + OCZKO, 1, 0, -1); if (!Q) continue;
      for (const znak of [1, -1]) { const W = polowa(Q, a, b, 1, 1, znak); if (W) f(W); }
    }
  }
}

/** Oczka kratki wysokości, pod którymi grunt planety zasłaniałby taras `q`: środek oczka najwyżej pół przekątnej od niego. Numery j · N + i. */
export function oczkaTarasu(q, { N, x0, oczko }) {
  const out = [], R0 = oczko * 0.72, od = (v) => Math.max(0, Math.floor((v - R0 - x0) / oczko)), dokad = (v) => Math.min(N - 1, Math.floor((v + R0 - x0) / oczko));
  for (let j = od(q.y0); j <= dokad(q.y1); j++) for (let i = od(q.x0); i <= dokad(q.x1); i++) {
    const x = x0 + (i + 0.5) * oczko, y = x0 + (j + 0.5) * oczko; let blisko = true;
    for (let k = 0; k < 4 && blisko; k++) { const a = q.p[k], b = q.p[(k + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy); if (l > 1e-6 && (dx * (y - a[1]) - dy * (x - a[0])) / l < -R0) blisko = false; }
    if (blisko) out.push(j * N + i);
  }
  return out;
}
/** Ciemna płyta głęboko pod tarasem i pod sąsiednimi: gruntu planety tam nie ma, więc bez niej szparka między trójkątami pokazałaby niebo. */
function podklad(B, q, K, grunt) {
  const r = 12, X0 = q.x0 - r, Y0 = q.y0 - r, X1 = q.x1 + r, Y1 = q.y1 + r; let h = q.L;
  // najniższy grunt leży w węźle kratki, a taras obok bywa ścięty niżej: płyta nigdzie nie może wyjść nad ziemię
  for (const r2 of K.wRamce(X0, Y0, X1, Y1)) h = Math.min(h, r2.L);
  for (let i = Math.floor((X0 - PRZES) / OCZKO); i * OCZKO + PRZES < X1 + OCZKO; i++) for (let j = Math.floor((Y0 - PRZES) / OCZKO); j * OCZKO + PRZES < Y1 + OCZKO; j++) h = Math.min(h, grunt(i * OCZKO + PRZES, j * OCZKO + PRZES));
  B.zacznij('grunt', (X0 + X1) / 2, (Y0 + Y1) / 2).pedzel(R.jezdnia).quadPoziomy([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], h - T.podklad);
}
/** Podłoga tarasu: płaska na jego poziomie, a tam, gdzie teren jest niżej, idzie po terenie. */
function podloze(B, q, grunt) {
  const { b, L } = q, c = Math.cos(b.obrot), s = Math.sin(b.obrot), z = T.nawierzchnia, st = (x, y) => [(x - b.x) * c + (y - b.y) * s, (y - b.y) * c - (x - b.x) * s];
  const wydaj = (P, H) => {
    if (P.length < 3) return;
    let nx = 0, ny = 0; if (H) { const [p, r, t] = P, ax = r[0] - p[0], ay = r[1] - p[1], az = H[1] - H[0], bx = t[0] - p[0], by = t[1] - p[1], bz = H[2] - H[0], w = ax * by - ay * bx; if (Math.abs(w) > 1e-6) { nx = -(az * by - ay * bz) / w; ny = -(ax * bz - az * bx) / w; } }
    const l = Math.sqrt(nx * nx + ny * ny + 1); B.zacznij('grunt', P[0][0], P[0][1]).pedzel(q.rodzaj);
    const n = P.map((p, i) => { const [u, v] = st(p[0], p[1]); return B.v(p[0], p[1], (H ? H[i] : L) + z, nx / l, ny / l, 1 / l, u, v); });
    for (let i = 2; i < n.length; i++) B.t(n[0], n[i - 1], n[i]);
  };
  // cały pod terenem: jeden płaski czworokąt
  if (skrajnyGrunt(q, grunt).dol >= L - 1e-3) { wydaj(q.p, null); return; }
  naOczka(q.p, (P) => {
    const H = P.map((p) => grunt(p[0], p[1]) - L);
    if (H.every((h) => h >= -1e-4)) { wydaj(P, null); return; }
    if (H.every((h) => h <= 1e-4)) { wydaj(P, H.map((h) => h + L)); return; }
    const gora = [], dol = [], hd = [];
    for (let i = 0; i < P.length; i++) { const k = (i + 1) % P.length, a = H[i], e = H[k]; if (a >= 0) gora.push(P[i]); if (a <= 0) { dol.push(P[i]); hd.push(a + L); } if ((a > 0 && e < 0) || (a < 0 && e > 0)) { const t = a / (a - e), p = [P[i][0] + (P[k][0] - P[i][0]) * t, P[i][1] + (P[k][1] - P[i][1]) * t]; gora.push(p); dol.push(p); hd.push(L); } }
    wydaj(gora, null); wydaj(dol, hd);
  });
}
/** Drogi i place osiedla razem z chodnikami: { x0, y0, x1, y1, L, r } albo { …, x, y, r }. */
function pasyDrog(siec) {
  const out = [];
  for (const o of siec.odcinki) {
    if (o.klasa === 'podjazd' || o.klasa === 'prog') continue;
    const r = o.szer / 2 + o.chodnik, q = { L: new Linia(o.pkt), r, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const [x, y] of o.pkt) { q.x0 = Math.min(q.x0, x - r); q.y0 = Math.min(q.y0, y - r); q.x1 = Math.max(q.x1, x + r); q.y1 = Math.max(q.y1, y + r); }
    out.push(q);
  }
  for (const p of siec.place || []) { const r = p.r + CHODNIK_PLACU; out.push({ x: p.x, y: p.y, r, x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r }); }
  return out;
}
/** Ile mur tarasu `q` może wyjść poza swoją działkę [m]: najwyżej `naZewnatrz`, nigdy w obcą działkę ani na chodnik. */
function ileMiejsca(q, dzialki, drogi) {
  const M = T.naZewnatrz + 0.02, obce = dzialki.wRamce(q.x0 - M, q.y0 - M, q.x1 + M, q.y1 + M).filter((r) => r.id !== q.id), D = drogi.filter((d) => d.x0 < q.x1 + M && d.x1 > q.x0 - M && d.y0 < q.y1 + M && d.y1 > q.y0 - M);
  if (!obce.length && !D.length) return T.naZewnatrz;
  let naj = M;
  for (let i = 0; i < 4; i++) {
    if (!q.brzeg[i]) continue;
    const a = q.p[i], b = q.p[(i + 1) % 4], n = Math.max(1, Math.ceil(Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) / 4));
    for (let k = 0; k <= n; k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n;
      for (const r of obce) naj = Math.min(naj, Math.max(0, -wGlab(r.p, x, y)));
      for (const d of D) naj = Math.min(naj, Math.max(0, (d.L ? d.L.rzut(x, y).d : Math.sqrt((x - d.x) ** 2 + (y - d.y) ** 2)) - d.r));
    }
  }
  return Math.max(0, naj - 0.02);
}
/** Jak głęboko w wielokącie wypukłym `p` leży punkt [m]; ujemnie — ile przed jego najbliższym bokiem. */
function wGlab(p, x, y) { let d = Infinity; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1]; d = Math.min(d, (dx * (y - a[1]) - dy * (x - a[0])) / Math.sqrt(dx * dx + dy * dy)); } return d; }

/** Miejsce na ścianie domu najbliższe punktowi: [x, y, nx, ny]. */
function naObrysie(b, x, y) {
  const strona = stronaPunktu(b, x, y); let w = null, naj = Infinity;
  for (let i = 0; i <= 40; i++) { const p = naScianie(b, strona, i / 20 - 1), r = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (r < naj) { naj = r; w = p; } }
  const u = (x - w[0]) * -w[3] + (y - w[1]) * w[2]; return [w[0] - w[3] * u, w[1] + w[2] * u, w[2], w[3]];
}
/** Wjazd i drzwi domu w murze: [{ x, y, nx, ny, pol — połowa otworu, d — o ile grunt przed nim leży wyżej niż podwórko, a, pochylnia }]. */
function otwory(b, L, siec, przemysl, grunt) {
  const w = siec.budynki[b.id], out = [];
  for (const [a, pol, pochylnia] of [[w?.auto, (przemysl ? T.brama : T.podjazd) / 2, !przemysl], [w?.drzwi, T.dojscie / 2, true]]) {
    if (!a) continue;
    const [x, y, nx, ny] = naObrysie(b, a.x, a.y), d = grunt(x, y) - L;
    if (d < T.pochylnia) out.push({ x, y, nx, ny, pol, d, a, pochylnia, auto: a === w.auto });
  }
  return out;
}
/**
 * Pochylnia zamiast stopnia, gdy podwórko leży trochę niżej niż grunt przed wejściem (schodzi już na podwórku) albo trochę wyżej (wspina się przed
 * działką, gdy jest na to miejsce). Większą różnicę bierze cokół: schody, drzwi i brama w dolnej kondygnacji.
 */
function pochylnia(B, L, o, siec, drogi, grunt) {
  const { x, y, nx, ny, d, a, pol: h } = o, od = siec.odcinki[a.odc]; if (Math.abs(d) < 0.06 || !od) return;
  const wprost = od.klasa === 'podjazd' || od.klasa === 'prog', tx = -ny, ty = nx;
  let l = -Math.max(T.wGlab, d / T.stromo);
  if (d < 0) {
    if (wprost) return;
    const c = naOdcinku(od, a.s), wDrodze = (u) => drogi.some((D) => { const px = x + nx * l + tx * u, py = y + ny * l + ty * u; return px > D.x0 && px < D.x1 && py > D.y0 && py < D.y1 && (D.L ? D.L.rzut(px, py).d : Math.sqrt((px - D.x) ** 2 + (py - D.y) ** 2)) < D.r; });
    for (l = Math.min(3.5, Math.sqrt((c[0] - x) ** 2 + (c[1] - y) ** 2) - od.szer / 2 - od.chodnik); l >= 0.6 && (wDrodze(-h) || wDrodze(h)); l -= 0.3);
    if (l < 0.6 || -d > T.stromo * l) return;
  }
  const x1 = x + nx * l, y1 = y + ny * l, z0 = d < 0 ? L + T.naDzialce : L + d + T.przed, z1 = d < 0 ? grunt(x1, y1) + T.przed : L + T.naDzialce, pt = (px, py, u) => [px + tx * u, py + ty * u];
  const A = pt(x, y, -h), C = pt(x1, y1, -h), D = pt(x1, y1, h), E = pt(x, y, h), s = (z1 - z0) / l, k = Math.sqrt(1 + s * s), lewo = l > 0 ? 1 : -1, dl = Math.abs(l);
  B.zacznij('grunt', x, y).pedzel(R.sciezka);
  const v = (p, z, u, q) => B.v(p[0], p[1], z, -s * nx / k, -s * ny / k, 1 / k, u * 2, q * 2); B.q(v(A, z0, 0, -h), v(C, z1, dl, -h), v(D, z1, dl, h), v(E, z0, 0, h));
  B.pedzel(R.kraweznik); const dol = Math.min(z0, z1) - 0.4; B.sciana(A[0], A[1], C[0], C[1], dol, z0, dol, z1, -lewo); B.sciana(E[0], E[1], D[0], D[1], dol, z0, dol, z1, lewo);
}

/** Gdzie odcinek a → b przecina linie kratki i przekątne: rosnące udziały 0…1 razem z końcami; `co` — najdłuższa część [m], `dodatkowe` — własne udziały. */
function podzialki(a, b, co, dodatkowe = []) {
  const U = dodatkowe.filter((t) => t > 1e-3 && t < 1 - 1e-3), F = (p) => [(p[0] - PRZES) / OCZKO, (p[1] - PRZES) / OCZKO], [ua, va] = F(a), [ub, vb] = F(b);
  for (const [s, e] of [[ua, ub], [va, vb], [ua - va, ub - vb]]) { if (Math.abs(e - s) < 1e-9) continue; for (let k = Math.ceil(Math.min(s, e)); k <= Math.max(s, e); k++) { const t = (k - s) / (e - s); if (t > 1e-4 && t < 1 - 1e-4) U.push(t); } }
  const L = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), n = Math.max(1, Math.ceil(L / co)); for (let i = 0; i <= n; i++) U.push(i / n);
  return U.sort((x, y) => x - y).filter((t, i, W) => !i || t - W[i - 1] > 1e-4);
}
/**
 * Mur oporowy wzdłuż krawędzi p → r tarasu `q` (wnętrze po lewej), wszędzie tam, gdzie grunt obok leży wyżej. Stoi na działce, poza granicę wychodzi
 * o `poza` m, a przy wjeździe i drzwiach (`otw`) ma przerwę. Zwraca [długość, najwyższy].
 */
export function mur(B, q, p, r, K, grunt, poza, otw) {
  const dx = r[0] - p[0], dy = r[1] - p[1], D = Math.sqrt(dx * dx + dy * dy); if (D < 0.05) return [0, 0];
  const ux = dx / D, uy = dy / D, nx = uy, ny = -ux, sasiad = K.wRamce(Math.min(p[0], r[0]) - 0.5, Math.min(p[1], r[1]) - 0.5, Math.max(p[0], r[0]) + 0.5, Math.max(p[1], r[1]) + 0.5).some((s) => s.id !== q.id), pt = (t) => [p[0] + dx * t, p[1] + dy * t], w = poza - T.grubosc;
  const przerwy = []; for (const o of otw) { const u = (o.x - p[0]) * ux + (o.y - p[1]) * uy, od = (o.x - p[0]) * nx + (o.y - p[1]) * ny; if (Math.abs(od) < 0.3 && u > -o.pol && u < D + o.pol) przerwy.push([(u - o.pol) / D, (u + o.pol) / D]); }
  const U = podzialki(p, r, sasiad ? 3 : 40, przerwy.flat());
  let dl = 0, naj = 0, stoi = null;
  // zamknięcie muru na jego końcu: `z` 1 — koniec, −1 — początek
  const zamknij = (P, ia, g, zn) => { B.pedzel(R.kraweznik); B.sciana(P[0] + nx * w, P[1] + ny * w, P[0] + nx * poza, P[1] + ny * poza, ia - T.wGrunt, g, ia - T.wGrunt, g, zn); };
  for (let i = 1; i < U.length; i++) {
    const t0 = U[i - 1], t1 = U[i], a = pt(t0), b = pt(t1), m = pt((t0 + t1) / 2), obok = K.w(m[0] + nx * 0.06, m[1] + ny * 0.06, q.id), ha = grunt(a[0], a[1]), hb = grunt(b[0], b[1]);
    const ia = Math.min(ha, q.L), ib = Math.min(hb, q.L), oa = obok ? Math.min(ha, obok.L) : ha, ob = obok ? Math.min(hb, obok.L) : hb, da = oa - ia, db = ob - ib;
    const otwarte = przerwy.some(([s, e]) => (t0 + t1) / 2 > s && (t0 + t1) / 2 < e), s0 = t0 * D, s1 = t1 * D;
    if ((da < 0.03 && db < 0.03) || otwarte) {
      if (stoi) { zamknij(stoi.P, stoi.i, stoi.z, 1); stoi = null; }
      // w otworze zostaje samo lico do wysokości nawierzchni obok
      if (otwarte && (da > 0.03 || db > 0.03)) { B.zacznij('grunt', a[0], a[1]).pedzel(R.kraweznik); B.sciana(a[0], a[1], b[0], b[1], ia - T.wGrunt, oa + 0.15, ib - T.wGrunt, ob + 0.15, 1, s0, s1); }
      continue;
    }
    const gora = (o, d) => { const v = Math.max(0, Math.min(1, (d - T.odGlebokosci + 0.3) / 0.6)); return o + T.korona + T.parapet * v * v * (3 - 2 * v); }, za = gora(oa, da), zb = gora(ob, db);
    // na końcach krawędzi mur wychodzi o tyle, o ile wystaje z działki, żeby zamknąć narożnik
    const k0 = i === 1 ? poza : 0, k1 = i === U.length - 1 ? poza : 0, A = [a[0] - ux * k0, a[1] - uy * k0], C = [b[0] + ux * k1, b[1] + uy * k1];
    // wysoki mur rzuca cień: ta warstwa siatek idzie też do mapy cienia
    B.zacznij(Math.max(da, db) > T.zCieniem ? 'estakady' : 'grunt', a[0], a[1]);
    if (!stoi) zamknij(A, ia, za, -1);
    B.pedzel(R.sciezka); B.sciana(A[0] + nx * w, A[1] + ny * w, C[0] + nx * w, C[1] + ny * w, ia - T.wGrunt, za, ib - T.wGrunt, zb, 1, s0, s1);
    B.pedzel(R.kraweznik); B.sciana(A[0] + nx * poza, A[1] + ny * poza, C[0] + nx * poza, C[1] + ny * poza, oa - 0.1, za, ob - 0.1, zb, -1, s0, s1);
    const v = (P, z, o) => B.v(P[0] + nx * o, P[1] + ny * o, z, 0, 0, 1, s0, o); B.q(v(A, za, w), v(C, zb, w), v(C, zb, poza), v(A, za, poza));
    stoi = { P: C, i: ib, z: zb }; dl += s1 - s0; naj = Math.max(naj, da, db);
  }
  if (stoi) zamknij(stoi.P, stoi.i, stoi.z, 1);
  return [dl, naj];
}
