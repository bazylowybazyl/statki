// ============================================================
// RADAR 3D KOKPITU — OBRAZ: „DYSK Z NÓŻKAMI” (Canvas 2D; wejście i zasady: `wejscie.js`).
//
// Leży w szybie wieżyczki na środku pasa walki. Pochylony dysk = płaszczyzna na wysokości własnego okrętu, środek = własny okręt, skraj = zasięg. Kontakt stoi w swoim
// miejscu 3D: symbol strony i klasy (stemple z `radarSymbols.js`), stopa na dysku i pionowa nóżka między nimi — nad
// płaszczyzną pełna, pod nią przerywana i ciemniejsza. Skala wysokości jest ściśnięta (`scisnijWysokosc`).
//   rzut.js — rzut i jego odwrotność, skala wysokości (czysty)      dysk.js — szkło, okręgi, podziałka, kurs, własny okręt
//   podklad.js — Słońce, planety, ring, pas, fala skanu             uklad.js — miejsce symboli i napisów w szybie (czysty)
//
// KOLEJNOŚĆ: szkło → podkład → kontakty pod płaszczyzną → okręgi (idą NAD nimi) → fala, podziałka, kurs → neutralni nad
// płaszczyzną → własny okręt → wrogowie i swoi nad płaszczyzną → wyróżnione (cel misji, namiar) → zniszczone → kursor →
// napisy. W każdej grupie od tyłu dysku do przodu; dalsza strona jest nieco mniejsza i ciemniejsza.
//
// TŁUM (ruch przy ringu, 100+ neutralnych): im więcej neutralnych w zasięgu, tym mniejsze ich symbole, a od połowy
// przejścia `TLUM` są kropkami bez nóżek — zostaje widoczny układ pasów i wysokości, a wróg, swój, namierzony i cel misji
// mają pełny rysunek. Jasność neutralnego mówi, czy jest rozpoznany (skan X, bliskość): nierozpoznane są przygaszone.
// Nóżki mają tylko okręty, stacje i wyróżnione — rakiety, myśliwce i drony nie (decyzja użytkownika 2026-10-08: „przy
// dużych walkach robi się za dużo kresek”).
//
// Bez alokacji w klatce: rekordy z puli, stan śladu (narysowane miejsce i wysokość) w WeakMap, kreski jako prostokąty na całych
// pikselach (jedna ścieżka na barwę), stałe warstwy w pamięci podręcznej płócien.
// ============================================================
import { formatRadarDistance } from '../radar/radarConfig.js';
import { radarColor, radarSymbolSize, stampRadarSymbol, stampRadarText } from '../radar/radarSymbols.js';
import { BARWY_RADARU, blyskSkanu, ustalony, zRadaru } from './wejscie.js';
import { opisSladu, utworzOpis } from './napisy.js';
import { katNaEkranie, rzutuj, scisnijWysokosc, ustawRzut } from './rzut.js';
import { rysujFale, rysujPodklad } from './podklad.js';
import { pismo, utworzDysk } from './dysk.js';
import { granice, szerNapisu, utworzUklad } from './uklad.js';

const TAU = Math.PI * 2;

/** Neutralnych w zasięgu: od `od` symbole maleją, w połowie drogi do `pelny` stają się kropkami. */
const TLUM = Object.freeze({ od: 24, pelny: 60 });
/** Symbol radaru 3D względem tarczy 2D (dysk jest mniejszy od tarczy). */
const SYMBOL = 0.86;
/**
 * Ślad po odświeżeniu wiązką (co 2,4 s) albo skanem przeskakuje na prawdziwe miejsce — myśliwiec w zwrocie o setki metrów.
 * Symbol dojeżdża tam wykładniczo [s]; między odświeżeniami leci z ostatnią prędkością, więc w locie po prostej nie zostaje w tyle.
 */
const TAU_WYSOKOSCI = 0.14, TAU_MIEJSCA = 0.12;
/** Pamięć śladu: narysowana wysokość i miejsce w świecie, chwila narodzin (inna — ten sam ślad dla nowego bytu, np. z puli rakiet). */
const SW = 0, SX = 1, SY = 2, SN = 3;
/** Poniżej tego ułamka nóżki kontakt leży „na dysku”: bez nóżki. */
const NA_DYSKU = 0.03;
/** Pod płaszczyzną: jasność symbolu i nóżki. */
const POD = Object.freeze({ symbol: 0.78, nozka: 0.6 });

const TLO = 0, ZWYKLY = 1, WAZNY = 2;   // grupa kontaktu: tło (neutralni, wraki, wyłączeni z walki, łup) / wróg i swój / cel misji i namiar

function smooth(a, b, v) {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
}

const nowyPunkt = () => ({
  slad: null, X: 0, Y: 0, w: 0, x: 0, y: 0, xs: 0, ys: 0, s: 1, r: 4, alfa: 1, grupa: 0, rgb: '', neutralny: false, kropka: false, nozka: false, pod: false,
  misja: null, namiar: false
});

export function utworzObraz() {
  const r = {}, p = { X: 0, Y: 0, Z: 0 }, q = { x: 0, y: 0, s: 1 }, q2 = { x: 0, y: 0, s: 1 }, lim = { gora: 0, dol: 0 };
  const punktMisji = nowyPunkt();
  const pula = [], skraj = [], wsk = [], pulaWsk = [], barwy = [];
  let kolej = new Int16Array(256), n = 0, nKolej = -1;
  // długości list liczone osobno: `length = 0` oddaje V8 pamięć tablicy i każda klatka budowałaby ją od nowa
  let nSkraj = 0, nWsk = 0, nBarw = 0;
  const stany = new WeakMap();                 // ślad → pamięć śladu (`SW`, `SX`, `SY`, `SN`)
  let czasRysunku = -1;                        // czas radaru poprzedniego rysunku
  const wysNumeru = new Float32Array(512);     // ostatnia wysokość śladu o numerze — miejsce ✕ zniszczonego
  const symbol = { kind: 'ship', aff: 'unknown', rgb: null, cls: '', capital: false, s: 4, alpha: 1, rotation: 0, lw: 1.2, fill: null, dashed: false, halo: 0, shape: null };
  const dysk = utworzDysk(), uklad = utworzUklad(), opisKursora = utworzOpis();
  const stemple = { nazwa: null, liczby: null, misja: [], skrajOpis: [], skrajKm: [], cel: null };
  let tlum = 0, font = '', u = 1, linia = 1, W = 0, H = 0, kadr = null, podpisany = null;   // podpisany — cel misji z podpisem kursora
  let doNamierzenia = null;   // `we.doNamierzenia` ostatniego rysunku
  let Q = BARWY_RADARU;        // barwy tej klatki (`we.barwy`)

  /** Barwa strony albo rodzaju kontaktu. */
  function barwaStrony(aff, kind) {
    if (kind === 'missile') return aff === 'hostile' ? Q.rakietaWroga : Q.rakietaSwoja;
    if (kind === 'wreck') return Q.wrak;
    if (kind === 'loot') return Q.lup;
    if (kind === 'pod') return Q.kapsula;
    if (kind === 'body') return Q.cialo;
    return aff === 'hostile' ? Q.wrog : aff === 'friendly' ? Q.swoj : aff === 'neutral' ? Q.neutralny : aff === 'derelict' ? Q.wrak : Q.cel;
  }

  /** Ile zasłoniłby napis w prostokącie [px]: ważny kontakt 4, wróg i swój 1,5, tłum 0,15, własny okręt 3, opis okręgu 0,6. */
  function zaslania(x0, y0, x1, y1) {
    let k = 0.6 * dysk.zaslonieteOpisy(kadr, x0, y0, x1, y1);
    for (let i = 0; i < n; i++) {
      const P = pula[i];
      if (P.x + P.r > x0 && P.x - P.r < x1 && P.y + P.r > y0 && P.y - P.r < y1) k += P.grupa === WAZNY ? 4 : P.grupa === ZWYKLY ? 1.5 : 0.15;
    }
    if (r.cx + 6 * u > x0 && r.cx - 6 * u < x1 && r.cy + 3 * u > y0 && r.cy - 3 * u < y1) k += 3;
    return k;
  }

  // ---------------------------------------------------------------- ślady → punkty
  function znakMisji(we, slad) {
    const Z = we.celeFabuly;
    for (let i = 0; i < Z.length; i++) if (Z[i].slad === slad) return Z[i];
    return null;
  }

  function zbierz(we, c, s) {
    const L = we.slady, O = we.okret, K = 1 / we.zasieg, g = we.dt > 0 ? 1 - Math.exp(-we.dt / TAU_WYSOKOSCI) : 1;
    const minelo = we.czas - czasRysunku, plynnie = minelo >= 0 && minelo < 0.5, gm = we.dt > 0 ? 1 - Math.exp(-we.dt / TAU_MIEJSCA) : 1;
    let neutralni = 0;
    czasRysunku = we.czas;
    n = 0;
    nSkraj = 0;
    for (let i = 0; i < L.length; i++) {
      const t = L[i], cel = scisnijWysokosc(t.sz - O.z);
      let st = stany.get(t);
      if (!st) { st = new Float64Array(4); st[SN] = NaN; stany.set(t, st); }
      if (st[SN] !== t.bornT) { st[SN] = t.bornT; st[SW] = cel; st[SX] = t.sx; st[SY] = t.sy; }
      else if (!plynnie) { st[SX] = t.sx; st[SY] = t.sy; }
      else {
        st[SX] += t.svx * minelo; st[SX] += (t.sx - st[SX]) * gm;
        st[SY] += t.svy * minelo; st[SY] += (t.sy - st[SY]) * gm;
      }
      zRadaru((st[SX] - O.x) * K, (st[SY] - O.y) * K, 0, c, s, p);
      const ro2 = p.X * p.X + p.Y * p.Y, misja = t.objective ? znakMisji(we, t) : null;
      if (ro2 > 1) {
        if (misja || t.locked) naSkraj(t, misja, misja ? misja.etykieta : '', t.sx, t.sy, t.sz, p.X, p.Y);
        continue;
      }
      st[SW] += (cel - st[SW]) * g;
      if (t.no > 0) wysNumeru[t.no & 511] = st[SW];
      const P = pula[n] || (pula[n] = nowyPunkt());
      n++;
      P.slad = t; P.X = p.X; P.Y = p.Y; P.w = st[SW]; P.misja = misja; P.namiar = t.locked;
      P.neutralny = t.kind === 'ship' && t.aff === 'neutral';
      if (P.neutralny) neutralni++;
      P.grupa = misja || t.locked ? WAZNY
        : P.neutralny || t.aff === 'derelict' || t.kind === 'wreck' || t.kind === 'loot' || t.kind === 'pod' ? TLO : ZWYKLY;
      P.rgb = misja ? Q.misja : t.locked ? Q.cel : barwaStrony(t.aff, t.kind);
      rzutuj(r, p.X, p.Y, 0, q);
      P.xs = q.x; P.ys = q.y; P.s = q.s;
      rzutuj(r, p.X, p.Y, st[SW], q);
      P.x = q.x; P.y = q.y;
      const ro = Math.sqrt(ro2), wiek = we.czas - t.newT;
      // skraj dysku i świeży ślad wchodzą łagodnie, dalsza strona ciemniejsza
      P.alfa = (0.86 - 0.14 * p.Y) * (ro > 0.965 ? Math.max(0, (1 - ro) / 0.035) : 1) * (wiek >= 0 && wiek < 0.3 ? 0.25 + 2.5 * wiek : 1);
    }
    // cel misji bez śladu (punkt w przestrzeni, okręt jeszcze niewykryty) — też ma znak
    const Z = we.celeFabuly;
    for (let i = 0; i < Z.length; i++) {
      const m = Z[i];
      if (m.slad) continue;
      zRadaru((m.x - O.x) * K, (m.y - O.y) * K, 0, c, s, p);
      naSkraj(null, m, m.etykieta, m.x, m.y, m.z, p.X, p.Y);
    }
    // gęstość ruchu z wygładzeniem — symbole nie migają, gdy liczba kontaktów krąży wokół progu
    const cel = smooth(TLUM.od, TLUM.pelny, neutralni);
    tlum += (cel - tlum) * (we.dt > 0 ? 1 - Math.exp(-we.dt / 0.35) : 1);
    if (Math.abs(cel - tlum) < 0.004) tlum = cel;
  }

  /** Znak bez kontaktu na dysku: namierzony albo cel misji poza zasięgiem, punkt misji bez śladu. */
  function naSkraj(slad, misja, etykieta, x, y, z, X, Y) {
    if (nSkraj >= 6) return;
    const o = skraj[nSkraj] || (skraj[nSkraj] = { slad: null, etykieta: '', wx: 0, wy: 0, wz: 0, X: 0, Y: 0, rgb: '', x: 0, y: 0 });
    nSkraj++;
    o.slad = slad; o.etykieta = etykieta; o.wx = x; o.wy = y; o.wz = z; o.X = X; o.Y = Y;
    o.rgb = misja ? Q.misja : Q.cel;
  }

  /** Wielkości symboli, przycięcie do szyby i kolejność od tyłu. */
  function uloz(we) {
    const K = we.kadr;
    for (let i = 0; i < n; i++) {
      const P = pula[i], t = P.slad;
      P.kropka = P.neutralny && P.grupa === TLO && tlum > 0.5;
      P.r = P.kropka ? Math.max(1, Math.round(2.3 * u * P.s) / 2) : pelnyRozmiar(P, P.grupa === TLO ? 1 - 0.4 * tlum : 1);
      if (P.misja) P.r = Math.max(P.r, 4.6 * u);
      // przy skosie szyby symbol zostaje w kadrze, a nóżka się skraca
      granice(K, P.x, P.r + (P.grupa === WAZNY ? 3 * u : 0), lim);
      P.y = Math.max(lim.gora, Math.min(lim.dol, P.y));
      P.pod = P.w < -NA_DYSKU;
      P.nozka = !P.kropka && Math.abs(P.w) >= NA_DYSKU && (t.kind === 'ship' || t.kind === 'station' || t.kind === 'body' || P.grupa === WAZNY);
    }
    if (kolej.length < n) { kolej = new Int16Array(n * 2); nKolej = -1; }
    if (nKolej !== n) { for (let i = 0; i < n; i++) kolej[i] = i; nKolej = n; }
    // wstawianie: między klatkami kolejność prawie się nie zmienia
    for (let i = 1; i < n; i++) {
      const v = kolej[i], y = pula[v].Y;
      let j = i - 1;
      while (j >= 0 && pula[kolej[j]].Y < y) { kolej[j + 1] = kolej[j]; j--; }
      kolej[j + 1] = v;
    }
  }

  function pelnyRozmiar(P, skala) {
    const t = P.slad;
    return Math.max(1.6, radarSymbolSize(t.kind, t.classified ? t.cls : '', t.capital) * SYMBOL * u * P.s * skala);
  }

  // ---------------------------------------------------------------- wskazywanie
  function wskazanie(slad, x, y, xs, ys, promien, waga) {
    const w = pulaWsk[nWsk] || (pulaWsk[nWsk] = { slad: null, x: 0, y: 0, r: 0, xs: 0, ys: 0, waga: 0 });
    w.slad = slad; w.x = x; w.y = y; w.r = promien; w.waga = waga; w.xs = xs; w.ys = ys;
    wsk[nWsk++] = w;
  }

  function zbierzWskazania() {
    nWsk = 0;
    for (let i = 0; i < n; i++) {
      const P = pula[i];
      wskazanie(P.slad, P.x, P.y, P.xs, P.ys, P.r, P.misja ? 3 : P.grupa);
    }
  }

  /**
   * Kontakt pod punktem. Klik to namiar, więc okręt w promieniu wskazania wygrywa z maszyną, częścią okrętu i rakietą, choćby
   * leżały bliżej (myśliwce krążą przy okręcie); bez niego — najbliższy z reszty: ma podpis pod kursorem, bez rączki.
   */
  function wskaz(x, y, promien) {
    return najblizszy(x, y, promien, doNamierzenia) || najblizszy(x, y, promien, null);
  }

  /** Najbliższy kontakt spełniający `warunek` (null — dowolny). Warunek na końcu: liczy się tylko dla tych, które by wygrały. */
  function najblizszy(x, y, promien, warunek) {
    let naj = null, d0 = Infinity;
    // symbol: najbliższy, z lekką przewagą ważnych (w tłoku klik obok wroga albo celu misji trafia w niego)
    for (let i = 0; i < nWsk; i++) {
      const w = wsk[i], dx = w.x - x, dy = w.y - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > Math.max(promien, w.r)) continue;
      const v = d - w.waga * 0.12 * promien;
      if (v < d0 && (!warunek || warunek(w.slad))) { d0 = v; naj = w.slad; }
    }
    if (naj) return naj;
    // stopa na dysku (nie w tłumie)
    for (let i = 0; i < nWsk; i++) {
      const w = wsk[i];
      if (!w.waga) continue;
      const dx = w.xs - x, dy = w.ys - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d <= promien * 0.75 && d < d0 && (!warunek || warunek(w.slad))) { d0 = d; naj = w.slad; }
    }
    return naj;
  }

  // ---------------------------------------------------------------- nóżki
  /** Nóżki i stopy kontaktów po jednej stronie płaszczyzny (bez wyróżnionych) — jedna ścieżka na barwę. */
  function nozki(ctx, pod) {
    nBarw = 0;
    for (let i = 0; i < n; i++) {
      const P = pula[i];
      if (!P.nozka || P.pod !== pod || P.grupa === WAZNY) continue;
      let k = 0;
      while (k < nBarw && barwy[k] !== P.rgb) k++;
      if (k === nBarw) barwy[nBarw++] = P.rgb;
    }
    for (let b = 0; b < nBarw; b++) {
      const rgb = barwy[b], cichy = rgb === Q.neutralny || rgb === Q.wrak;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const P = pula[i];
        if (P.rgb !== rgb || !P.nozka || P.pod !== pod || P.grupa === WAZNY) continue;
        nozka(ctx, P, linia);
        stopa(ctx, P, cichy ? 0.7 : 1);
      }
      ctx.fillStyle = radarColor(rgb, (pod ? POD.nozka : 0.8) * (cichy ? 0.7 - 0.45 * tlum : 1));
      ctx.fill();
    }
  }

  /** Pionowa kreska od stopy do symbolu na całych pikselach (zaokrąglona jak stempel symbolu): nad płaszczyzną pełna, pod nią przerywana. */
  function nozka(ctx, P, lw) {
    const x = Math.round(P.x) - (lw >> 1), y0 = Math.round(P.ys);
    if (P.y <= P.ys) {
      const y1 = Math.round(P.y + P.r);
      if (y0 > y1) ctx.rect(x, y1, lw, y0 - y1);
      return;
    }
    const y1 = Math.round(P.y - P.r), kr = Math.max(2, Math.round(1.6 * u)), przerwa = Math.max(1, Math.round(1.1 * u));
    for (let y = y0; y < y1; y += kr + przerwa) ctx.rect(x, y, lw, Math.min(kr, y1 - y));
  }

  /** Stopa na dysku: mała spłaszczona plamka. */
  function stopa(ctx, P, skala) {
    const a = 2.1 * u * P.s * skala, b = Math.max(0.6, a * 2 * r.h / r.D);
    ctx.moveTo(P.xs + a, P.ys);
    ctx.ellipse(P.xs, P.ys, a, b, 0, 0, TAU);
  }

  // ---------------------------------------------------------------- symbole
  /** Tłum: kwadraciki w dwóch jasnościach (rozpoznane / nie), po dotarciu fali skanu — jaśniejsze. */
  function kropki(ctx, we, pod) {
    for (let v = 0; v < 2; v++) {
      let sa = false;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const P = pula[i];
        if (!P.kropka || P.pod !== pod || (P.slad.classified ? 1 : 0) !== v || P.alfa < 0.2) continue;
        kwadracik(ctx, P, 0);
        sa = true;
      }
      if (!sa) continue;
      ctx.fillStyle = radarColor(Q.neutralny, (v ? 1 : 0.58) * (pod ? POD.symbol : 1));
      ctx.fill();
    }
    for (let i = 0; i < n; i++) {
      const P = pula[i];
      if (!P.kropka || P.pod !== pod) continue;
      const b = blyskSkanu(P.slad, we.czas);
      if (!(b > 0)) continue;
      ctx.beginPath();
      kwadracik(ctx, P, 1);
      ctx.fillStyle = radarColor(Q.skan, b);
      ctx.fill();
    }
  }

  function kwadracik(ctx, P, wiecej) {
    const a = Math.max(2, Math.round(P.r * 2)) + wiecej;
    ctx.rect(Math.round(P.x - a / 2), Math.round(P.y - a / 2), a, a);
  }

  function rysujSymbol(ctx, we, P, alfa) {
    const t = P.slad, o = symbol;
    const nowy = we.znak !== null && t.kind === 'ship' && ustalony(t);
    if (nowy) {
      // znak strony z gry: rozpoznany pełny, nierozpoznany pusty w środku
      ctx.globalAlpha = Math.min(1, P.alfa * alfa);
      we.znak(ctx, t.aff === 'hostile' ? 'wrog' : t.aff === 'friendly' ? 'swoj' : t.aff === 'derelict' ? 'wrak' : 'neutralny', P.x, P.y, P.r, 0.62 * u, t.classified ? 1 : 0);
      ctx.globalAlpha = 1;
    }
    o.kind = t.kind; o.aff = t.aff; o.cls = t.classified ? t.cls : ''; o.capital = t.capital; o.rgb = barwaStrony(t.aff, t.kind);
    o.shape = t.kind === 'ship' && !ustalony(t) ? 'acq' : null;
    o.s = P.r;
    o.lw = Math.max(1, (P.grupa === TLO ? 0.85 : 1.1) * u);
    o.halo = P.grupa === TLO ? 0 : t.aff === 'hostile' ? 0.6 : 0.3;
    o.fill = t.aff === 'neutral' ? (t.classified ? 0.45 : 0) : null;
    o.dashed = false;
    o.rotation = 0;
    if (t.kind === 'fighter' || t.kind === 'missile') {
      const k = (t.svx * t.svx + t.svy * t.svy > 25 ? Math.atan2(t.svy, t.svx) : t.angle) + we.theta;
      o.rotation = katNaEkranie(r, P.X, P.Y, Math.cos(k), -Math.sin(k));
    }
    o.alpha = Math.min(1, P.alfa * alfa);
    if (!nowy) stampRadarSymbol(ctx, P.x, P.y, o);
    const b = blyskSkanu(t, we.czas);
    if (!(b > 0)) return;
    blysk(ctx, P, b);
    if (nowy) return;
    o.rgb = Q.skan; o.alpha = b * 0.8; o.halo = 0;
    stampRadarSymbol(ctx, P.x, P.y, o);
  }

  /** Dotarcie fali skanu: pierścień zamyka się na kontakcie. */
  function blysk(ctx, P, b) {
    ctx.beginPath();
    ctx.arc(P.x, P.y, P.r + (1.2 + 2.6 * b) * u, 0, TAU);
    ctx.lineWidth = linia;
    ctx.strokeStyle = radarColor(Q.skan, b * 0.85);
    ctx.stroke();
  }

  /** Symbole po jednej stronie płaszczyzny: tło (neutralni, wraki) osobno od wrogów i swoich. */
  function symbole(ctx, we, pod, tlo) {
    const T = we.tune ? we.tune.newContactSec : 1.1;
    for (let k = 0; k < n; k++) {
      const P = pula[kolej[k]];
      if (P.grupa === WAZNY || P.kropka || P.pod !== pod || (P.grupa === TLO) !== tlo) continue;
      const t = P.slad;
      rysujSymbol(ctx, we, P, (pod ? POD.symbol : 1) * (P.grupa === TLO && !t.classified ? 0.75 : 1.12));
      // świeży wrogi okręt: rozchodzący się pierścień
      const wiek = we.czas - t.newT;
      if (t.aff === 'hostile' && t.kind === 'ship' && wiek >= 0 && wiek < T) {
        ctx.beginPath();
        ctx.arc(P.x, P.y, P.r + (2 + 9 * wiek / T) * u, 0, TAU);
        ctx.lineWidth = linia;
        ctx.strokeStyle = radarColor(P.rgb, 0.8 * (1 - wiek / T));
        ctx.stroke();
      }
    }
  }

  // ---------------------------------------------------------------- wyróżnione: namiar, cel misji, kursor
  /** Nóżka z ciemną obwódką, stopa z pierścieniem na dysku. */
  function nozkaWyrozniona(ctx, P, rgb) {
    if (Math.abs(P.w) >= NA_DYSKU) {
      ctx.beginPath();
      nozka(ctx, P, linia + 2);
      ctx.fillStyle = radarColor(Q.obwodka, 0.6);
      ctx.fill();
      ctx.beginPath();
      nozka(ctx, P, linia);
      ctx.fillStyle = radarColor(rgb, 0.95);
      ctx.fill();
    }
    ctx.beginPath();
    stopa(ctx, P, 1.1);
    ctx.fillStyle = radarColor(rgb, 0.95);
    ctx.fill();
    ctx.beginPath();
    stopa(ctx, P, 2.4);
    ctx.lineWidth = linia;
    ctx.strokeStyle = radarColor(rgb, 0.6);
    ctx.stroke();
  }

  /** Cel misji: różowy romb z jasnym rdzeniem i pulsującym pierścieniem — widoczny w tłoku. */
  function znakCeluMisji(ctx, we, x, y, prom) {
    const o = symbol, faza = (we.teraz / 1400) % 1;
    ctx.beginPath();
    ctx.arc(x, y, prom + (2 + 7 * faza) * u, 0, TAU);
    ctx.lineWidth = 1.2 * u;
    ctx.strokeStyle = radarColor(Q.misja, 0.85 * (1 - faza));
    ctx.stroke();
    o.kind = 'ship'; o.aff = 'unknown'; o.cls = ''; o.capital = false; o.rgb = Q.misja; o.shape = 'diamond';
    o.s = prom; o.lw = Math.max(1, 1.3 * u); o.fill = 0.55; o.halo = 1; o.alpha = 1; o.rotation = 0; o.dashed = false;
    stampRadarSymbol(ctx, x, y, o);
    ctx.beginPath();
    ctx.arc(Math.round(x), Math.round(y), Math.max(1.2, prom * 0.34), 0, TAU);
    ctx.fillStyle = radarColor(Q.napis, 1);
    ctx.fill();
  }

  function wyroznione(ctx, we) {
    for (let k = 0; k < n; k++) {
      const P = pula[kolej[k]];
      if (P.grupa !== WAZNY) continue;
      if (P.namiar) {
        // linia od własnego okrętu do stopy celu
        rzutuj(r, 0, 0, 0, q2);
        ctx.beginPath();
        ctx.moveTo(q2.x, q2.y);
        ctx.lineTo(P.xs, P.ys);
        ctx.lineWidth = linia + 1.5;
        ctx.strokeStyle = radarColor(Q.obwodka, 0.55);
        ctx.stroke();
        ctx.lineWidth = linia;
        ctx.strokeStyle = radarColor(Q.cel, 0.85);
        ctx.stroke();
      }
      nozkaWyrozniona(ctx, P, P.rgb);
      if (P.misja) {
        znakCeluMisji(ctx, we, P.x, P.y, P.r);
        const b = blyskSkanu(P.slad, we.czas);
        if (b > 0) blysk(ctx, P, b);
      } else rysujSymbol(ctx, we, P, 1.4);
      if (P.namiar) klamry(ctx, P);
    }
  }

  /** Złote łuki po bokach — jak przy namierzonym okręcie w świecie. */
  function klamry(ctx, P) {
    const b = P.r + (P.misja ? 4.6 : 3.6) * u;
    ctx.beginPath();
    ctx.arc(P.x, P.y, b, -0.72, 0.72);
    ctx.moveTo(P.x + Math.cos(Math.PI - 0.72) * b, P.y + Math.sin(Math.PI - 0.72) * b);
    ctx.arc(P.x, P.y, b, Math.PI - 0.72, Math.PI + 0.72);
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.9 * u;
    ctx.strokeStyle = radarColor(Q.obwodka, 0.85);
    ctx.stroke();
    ctx.lineWidth = 1.35 * u;
    ctx.strokeStyle = radarColor(Q.cel, 1);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  /** Kontakt pod kursorem: jasny pierścień, pełna nóżka i podpis — nazwa (celu misji: jego etykieta), pod nią odległość i Δz. */
  function podKursorem(ctx, we) {
    const K = we.kadr;
    podpisany = null;
    if (!we.kursor) return;
    const slad = wskaz(we.kursor.x, we.kursor.y, 6.5 * u);
    let P = null;
    if (slad) for (let i = 0; i < n; i++) if (pula[i].slad === slad) { P = pula[i]; break; }
    if (!P) return;
    const rgb = P.grupa === WAZNY ? P.rgb : barwaStrony(slad.aff, slad.kind);
    if (P.grupa !== WAZNY) {
      if (P.kropka) P.r = pelnyRozmiar(P, 1);
      nozkaWyrozniona(ctx, P, rgb);
      rysujSymbol(ctx, we, P, 1.5);
    }
    const lw = Math.max(1, 1.1 * u);
    ctx.beginPath();
    ctx.arc(P.x, P.y, P.r + 3.2 * u, 0, TAU);
    ctx.lineWidth = lw + 2;
    ctx.strokeStyle = radarColor(Q.obwodka, 0.65);
    ctx.stroke();
    ctx.lineWidth = lw;
    ctx.strokeStyle = radarColor(Q.napis, 1);
    ctx.stroke();
    const o = opisSladu(opisKursora, slad, we.okret), nazwa = P.misja ? P.misja.etykieta : o.nazwa;
    const wys = K.czcionka * 2.15, szer = Math.max(szerNapisu(K, nazwa), szerNapisu(K, o.liczby));
    if (!uklad.znajdz(P.x, P.y, P.r + 3 * u, szer, wys, zaslania)) return;
    podpisany = P.misja;
    const st = uklad.strona, x = uklad.x + (st < 0 ? szer : st > 0 ? 0 : szer / 2), al = st < 0 ? 'right' : st > 0 ? 'left' : 'center';
    stemple.nazwa = stampRadarText(ctx, stemple.nazwa, nazwa, font, x, uklad.y + wys * 0.27, rgb, 1, al, 'middle', 2.6 * u);
    stemple.liczby = stampRadarText(ctx, stemple.liczby, o.liczby, font, x, uklad.y + wys * 0.77, Q.napis, 1, al, 'middle', 2.6 * u);
  }

  // ---------------------------------------------------------------- zniszczone, znaki na skraju, napisy
  function zniszczone(ctx, we, c, s) {
    const L = we.zestrzelone, K = 1 / we.zasieg, T = we.tune ? we.tune.killFade : 2.8;
    for (let i = 0; i < L.length; i++) {
      const z = L[i], wiek = we.czas - z.t;
      if (!(wiek >= 0 && wiek < T)) continue;
      zRadaru((z.x - we.okret.x) * K, (z.y - we.okret.y) * K, 0, c, s, p);
      if (p.X * p.X + p.Y * p.Y > 1) continue;
      rzutuj(r, p.X, p.Y, z.no > 0 ? wysNumeru[z.no & 511] : 0, q);
      const a = 1 - wiek / T, o = symbol, rgb = barwaStrony(z.aff, z.kind);
      o.kind = 'wreck'; o.aff = z.aff; o.cls = ''; o.capital = false; o.rgb = rgb; o.shape = 'cross'; o.fill = 0; o.halo = 0.5; o.dashed = false; o.rotation = 0;
      o.s = (z.capital ? 4.4 : 3) * u; o.lw = 1.4 * u; o.alpha = a;
      stampRadarSymbol(ctx, q.x, q.y, o);
      ctx.beginPath();
      ctx.arc(q.x, q.y, (4 + 9 * wiek / T) * u, 0, TAU);
      ctx.lineWidth = linia;
      ctx.strokeStyle = radarColor(rgb, 0.7 * a);
      ctx.stroke();
    }
  }

  function napisyMisji(ctx, we) {
    const K = we.kadr, wys = K.czcionka * 1.15;
    let j = 0;
    for (let i = 0; i < n && j < 4; i++) {
      const P = pula[i];
      if (!P.misja || P.misja === podpisany) continue;
      if (uklad.znajdz(P.x, P.y, P.r + 2.5 * u, szerNapisu(K, P.misja.etykieta), wys, zaslania, P.y <= P.ys ? -1 : 1)) {
        stemple.misja[j] = stampRadarText(ctx, stemple.misja[j] || null, P.misja.etykieta, font, uklad.x + 1, uklad.y + wys / 2, Q.misja, 1, 'left', 'middle', 2.6 * u);
      }
      j++;
    }
  }

  /** Namierzony i cel misji poza zasięgiem — grot na skraju z odległością; punkt misji bez śladu — jego znak; cel podróży. */
  function znakiSkraju(ctx, we, c, s) {
    const K = we.kadr;
    for (let i = 0; i < nSkraj; i++) {
      const o = skraj[i], poza = o.X * o.X + o.Y * o.Y > 1;
      if (poza) grot(ctx, o);
      else {
        const P = punktMisji;
        P.w = scisnijWysokosc(o.wz - we.okret.z);
        P.r = 4.6 * u;
        rzutuj(r, o.X, o.Y, 0, q);
        P.xs = q.x; P.ys = q.y; P.s = q.s;
        rzutuj(r, o.X, o.Y, P.w, q);
        granice(K, q.x, P.r, lim);
        P.x = o.x = q.x; P.y = o.y = Math.max(lim.gora, Math.min(lim.dol, q.y));
        nozkaWyrozniona(ctx, P, o.rgb);
        znakCeluMisji(ctx, we, P.x, P.y, P.r);
      }
      if (o.slad) wskazanie(o.slad, o.x, o.y, o.x, o.y, 4.5 * u, 2);
      const dx = o.wx - we.okret.x, dy = o.wy - we.okret.y, dz = o.wz - we.okret.z;
      const km = formatRadarDistance(Math.sqrt(dx * dx + dy * dy + dz * dz)), ma = o.etykieta !== '';
      const szer = Math.max(szerNapisu(K, km), ma ? szerNapisu(K, o.etykieta) : 0), wys = K.czcionka * (ma ? 2.1 : 1.1);
      if (!uklad.znajdz(o.x, o.y, 4 * u, szer, wys, zaslania)) continue;
      const st = uklad.strona, x = uklad.x + (st < 0 ? szer : st > 0 ? 0 : szer / 2), al = st < 0 ? 'right' : st > 0 ? 'left' : 'center';
      if (ma) stemple.skrajOpis[i] = stampRadarText(ctx, stemple.skrajOpis[i] || null, o.etykieta, font, x, uklad.y + wys * 0.27, o.rgb, 1, al, 'middle', 2.6 * u);
      stemple.skrajKm[i] = stampRadarText(ctx, stemple.skrajKm[i] || null, km, font, x, uklad.y + wys * (ma ? 0.77 : 0.5), Q.napis, 1, al, 'middle', 2.6 * u);
    }
    const N = we.podroz;
    if (!N) return;
    zRadaru((N.x - we.okret.x) / we.zasieg, (N.y - we.okret.y) / we.zasieg, 0, c, s, p);
    const ro = Math.sqrt(p.X * p.X + p.Y * p.Y), k = ro > 1 ? 1 / ro : 1, a = 3 * u;
    rzutuj(r, p.X * k, p.Y * k, 0, q);
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - a); ctx.lineTo(q.x + a, q.y); ctx.lineTo(q.x, q.y + a); ctx.lineTo(q.x - a, q.y);
    ctx.closePath();
    ctx.lineWidth = linia + 2;
    ctx.strokeStyle = radarColor(Q.obwodka, 0.8);
    ctx.stroke();
    ctx.fillStyle = radarColor(Q.podroz, 1);
    ctx.fill();
    if (N.label && uklad.znajdz(q.x, q.y, a, szerNapisu(K, N.label), K.czcionka * 1.1, zaslania)) {
      stemple.cel = stampRadarText(ctx, stemple.cel, N.label, font, uklad.x + 1, uklad.y + K.czcionka * 0.55, Q.podroz, 1, 'left', 'middle', 2.6 * u);
    }
  }

  /** Grot na skraju dysku w stronę (o.X, o.Y); zapisuje swoje miejsce w o.x, o.y. */
  function grot(ctx, o) {
    const d = Math.sqrt(o.X * o.X + o.Y * o.Y);
    rzutuj(r, o.X / d, o.Y / d, 0, q);
    let dx = q.x - r.cx, dy = q.y - r.cy;
    const m = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= m; dy /= m;
    const a = 8 * u, b = 4.2 * u, bx = q.x - dx * a, by = q.y - dy * a;
    o.x = q.x - dx * a * 0.55; o.y = q.y - dy * a * 0.55;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(bx - dy * b, by + dx * b);
    ctx.lineTo(q.x - dx * a * 0.72, q.y - dy * a * 0.72);
    ctx.lineTo(bx + dy * b, by - dx * b);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4 * u;
    ctx.strokeStyle = radarColor(Q.obwodka, 0.85);
    ctx.stroke();
    ctx.fillStyle = radarColor(o.rgb, 1);
    ctx.fill();
  }

  // ---------------------------------------------------------------- klatka
  return {
    zmianaKadru() { W = 0; dysk.zmianaKadru(); },
    rysuj(ctx, we) {
      const K = we.kadr, c = Math.cos(we.theta), s = Math.sin(we.theta);
      if (W !== K.W || H !== K.H) {
        W = K.W; H = K.H; u = K.u;
        linia = Math.max(1, Math.round(0.75 * u));
        font = pismo(K.czcionka);
        ustawRzut(K, r);
      }
      doNamierzenia = we.doNamierzenia;
      Q = we.barwy;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      dysk.przygotuj(r, we, linia);
      zbierz(we, c, s);
      uloz(we);
      zbierzWskazania();
      uklad.zacznij(K);
      kadr = K;

      dysk.tlo(ctx, r, we, linia);
      rysujPodklad(ctx, r, we, c, s, linia);
      nozki(ctx, true);
      kropki(ctx, we, true);
      symbole(ctx, we, true, true);
      symbole(ctx, we, true, false);
      dysk.siatka(ctx, r, we, linia, c, s);
      dysk.zasiegBroni(ctx, r, we, linia);
      rysujFale(ctx, r, we, c, s, u);
      dysk.podzialka(ctx, r, K, c, s, linia, font, Q);
      dysk.kurs(ctx, r, we, linia);
      nozki(ctx, false);
      kropki(ctx, we, false);
      symbole(ctx, we, false, true);
      dysk.okret(ctx, r, we);   // po ruchu neutralnym: strumień statków przy ringu nie zasłania własnego okrętu
      symbole(ctx, we, false, false);
      wyroznione(ctx, we);
      zniszczone(ctx, we, c, s);
      podKursorem(ctx, we);
      napisyMisji(ctx, we);
      znakiSkraju(ctx, we, c, s);
      if (wsk.length !== nWsk) wsk.length = nWsk;
    },
    wskaz,
    wskazania: () => wsk
  };
}
