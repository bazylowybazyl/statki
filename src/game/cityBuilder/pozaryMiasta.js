// City builder — POŻARY: iskra, ogień, gaszenie, ruina i odbudowa. Czysty JS, bez three, DOM i Math.random: to samo miasto i ten sam czas dają
// ten sam pożar. Zlecenie użytkownika 2026-12-28: „pozary i ogien. / potrzebe zeby dzialal straz pozarna”.
//
// Jeden wspólny zapis `G.pozary.lista` (pola — reguła `pozary-miasta`) czytają obraz, wozy i gospodarka, a zmienia go tylko ten plik.
//  - Ogień rośnie sam i sam pali budynek (`spalone`). Gaszą go wyłącznie wozy, które STOJĄ na miejscu, więc o wyniku decyduje prawdziwy dojazd:
//    straż blisko i drożna ulica to krótka przerwa i naprawa, brak straży to ruina i ogień u sąsiadów.
//  - Ruch uliczny (`agenciSluzby.js`) pyta o `wezwania` i melduje wozy (`wozWyjechal`, `wozNaMiejscu`, `wozOdjechal`). Bez niego
//    (`G.agenciCzynni` puste) wóz liczy się sam z czasu przejazdu po pustej drodze.
//  - Nikt nie ginie: mieszkańcy ruiny czekają jak przy przebudowie i wracają.
//  - Uczciwość: ostrzeżenie dobę przed pierwszym pożarem, limit ognisk naraz i budynków w jednym ognisku.
import { AGENCI, los01 } from './agenciLiczby.js';
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { BUDOWLE } from './budowleBudowy.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { POZARY } from './pozaryLiczby.js';

const C = POZARY, O = C.ogien, Q = C.gaszenie, P = C.po;
const ogranicz = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const PROG = GOSPODARKA.zadowolenie.usluga.od.straz, NR_STRAZY = 0;             // `USLUGI[0]`
const GASNICE = new Set(['elektrownia', 'mala-elektrownia', 'magazyn-energii', 'magazyn']);
/** Źródło prądu albo wody: gasi się samo, bo bez niego staje całe miasto. */
const zrodlo = (b) => { const d = b.typ === 'usluga' ? GOSPODARKA.budowle[b.kl] : null; return !!d && (d.daje.prad > 0 || d.daje.woda > 0); };
/** Płonie albo dogasa: potrzebuje wozu. */
export const plonie = (p) => p.sila > 0;

export const utworzPozary = () => ({ wlaczone: C.wlaczone, ostrzezenie: null, nr: 0, ostatni: -1e9, lista: [], kasa: 0, historia: [], konto: Infinity });

const budynek = (G, id) => { const i = G.mapa.get(id); return i === undefined ? null : G.B[i]; };
const straznica = (b) => !!b && !b.plac && b.typ === 'usluga' && GOSPODARKA.budowle[b.kl]?.usluga === 'straz';
const waga = (b) => (straznica(b) ? 0 : C.waga[b.typ === 'usluga' ? b.kl : b.typ] || 0);
/** Osoby i etaty: miara wielkości budynku. */
const wielkosc = (b) => (b.m0 || b.m) + b.p;
/** Koszt postawienia budynku od nowa [kr]. */
export const wartoscBudynku = (b) => Math.max(C.koszt.najmniej, Math.round(b.typ === 'usluga' ? (BUDOWLE[b.kl]?.koszt || 0) * C.koszt.budowla : (b.m0 || b.m) * C.koszt.mieszkanie + b.p * C.koszt.etat));
/** Pożary już się zdarzają: gracz je ma, a od ostrzeżenia minęła doba. */
export const pozaryCzynne = (G) => G.pozary.wlaczone && G.pozary.ostrzezenie !== null && G.czas >= G.pozary.ostrzezenie + C.ostrzezenie;

/** Szansa budynku na pożar w ciągu doby (bez limitów miasta). */
export function szansaPozaru(G, b) {
  const w = waga(b), M = C.mnoznik;
  if (!w || b.plac || b.zamkniety) return 0;
  let s = C.szansa.naDobe * w * ogranicz(Math.sqrt(wielkosc(b) / 40), 0.5, 3) * (1000 / Math.max(1000, G.sumy.ludnosc)) ** C.szansa.wzrost;
  if (b.m > 0 && b.poziom <= 1 && G.czas - b.od > M.wiek && b.mieszka >= M.pelny * b.m) s *= M.stare;
  if (!b.woda) s *= M.bezWody;
  if (b.p > 0 && b.m === 0 && b.pracuje + (b.roboty || 0) < b.p / 2) s *= M.zaloga;
  if (b.tUslug[NR_STRAZY] <= GOSPODARKA.zadowolenie.usluga.minuty) s *= M.straz;
  return s;
}
/** Trwa tu impreza: stadion pełen ludzi nie staje w ogniu w środku meczu. */
const impreza = (G, b) => G.rozrywka?.imprezy.some((e) => e.stadion === b.id && e.stan !== 'plan');

/** Nowy pożar w budynku `b`; `z` — pożar, z którego ogień przeszedł. */
export function podpal(G, b, zd = [], z = null) {
  const R = G.pozary;
  if (!b || b.plac || R.lista.some((p) => p.id === b.id)) return null;
  const p = {
    nr: ++R.nr, id: b.id, x: b.x, y: b.y, r: b.r, faza: 'iskra', sila: 0.02, spalone: 0, ruina: false, od: G.czas, t: G.czas, wozy: 0, postep: 0,
    ognisko: z ? z.ognisko : R.nr, zgloszony: false, zamkniety: false, wlasne: false, pierwszy: null, droga: [], stoja: [], koszt: 0, gasnie: false
  };
  R.lista.push(p); if (!z) R.ostatni = G.czas;
  if (z) zd.push({ typ: 'pozar', stan: 'przeskok', nr: p.nr, id: p.id, nazwa: nazwaBudynku(b), x: p.x, y: p.y });
  return p;
}

// ------------------------------------------------------------------------------------------------ wozy

const potrzeba = (p) => (p.sila >= Q.drugi ? 2 : 1) + (p.r > Q.duzy && p.sila >= O.maly ? 1 : 0);
/** Zgłoszone pożary, do których trzeba jeszcze wozów: [{ nr, id, cel — numer w `G.B`, od, brakuje }]. */
export function wezwania(G) {
  const out = [];
  for (const p of G.pozary.lista) {
    if (!p.zgloszony || !plonie(p) || p.gasnie) continue;
    const cel = G.mapa.get(p.id), brakuje = potrzeba(p) - p.droga.length - p.stoja.length;
    if (cel !== undefined && brakuje > 0) out.push({ nr: p.nr, id: p.id, cel, od: p.od + O.zgloszenie, brakuje });
  }
  return out;
}
const wpis = (G, nr) => G.pozary.lista.find((p) => p.nr === nr) || null;
const wyjmij = (l, stacja) => { const i = l.findIndex((w) => w.stacja === stacja); if (i >= 0) l.splice(i, 1); return i >= 0; };
/** Wóz stacji `stacja` (id) ruszył do pożaru; `zaIle` — przewidywane sekundy jazdy. */
export function wozWyjechal(G, nr, stacja, zaIle = 0, agent = true) { const p = wpis(G, nr); if (p) p.droga.push({ stacja, kiedy: G.czas + zaIle, od: G.czas, agent }); }
/** Wóz stoi przy pożarze i gasi. */
export function wozNaMiejscu(G, nr, stacja, agent = true) { const p = wpis(G, nr); if (!p) return; wyjmij(p.droga, stacja); p.stoja.push({ stacja, agent }); p.wozy = p.stoja.length; if (p.pierwszy === null) p.pierwszy = G.czas; }
/** Wóz odjechał albo nie dojechał. */
export function wozOdjechal(G, nr, stacja) { const p = wpis(G, nr); if (!p) return; if (!wyjmij(p.stoja, stacja)) wyjmij(p.droga, stacja); p.wozy = p.stoja.length; }
/** Czy wóz może wracać: ognia już nie ma. */
export function mozeWracac(G, nr) { const p = wpis(G, nr); return !p || !plonie(p); }

/** Wozy bez ruchu ulicznego: najbliższa straż z wolnym wozem, przyjazd po czasie przejazdu. */
function wozySame(G) {
  const R = G.pozary, zajete = new Map(), V = C.wozy;
  for (const p of R.lista) {
    for (const w of p.droga.filter((q) => !q.agent && G.czas >= q.kiedy)) wozNaMiejscu(G, p.nr, w.stacja, false);
    for (const w of p.droga.concat(p.stoja)) zajete.set(w.stacja, (zajete.get(w.stacja) || 0) + 1);
  }
  for (const z of wezwania(G)) for (let n = z.brakuje; n > 0; n--) {
    let naj = Infinity, kto = null;
    for (let i = 1; i < G.B.length; i++) {
      const b = G.B[i];
      if (!straznica(b) || !b.prad || !b.woda || !(b.pracuje > 0) || !G.kot[i] || !G.kot[z.cel] || (zajete.get(b.id) || 0) >= (AGENCI.sluzby.wozow[b.kl] || 1)) continue;
      const t = czasPrzejazdu(G.siec, G.kot[i], G.kot[z.cel], true);
      if (t < naj) { naj = t; kto = b; }
    }
    if (!kto) break;
    zajete.set(kto.id, (zajete.get(kto.id) || 0) + 1);
    wozWyjechal(G, z.nr, kto.id, V.wyjazd + naj * V.naMinute, false);
  }
}

// ------------------------------------------------------------------------------------------------ krok

function ustawFaze(G, p, faza) { if (p.faza !== faza) { p.faza = faza; p.t = G.czas; } }
/** Znaczniki na rekordach budynków, które czyta gospodarka. */
function oznacz(G, p, b) {
  if (p.sila >= (zrodlo(b) ? C.zrodla.od : O.zamyka)) p.zamkniety = true;                                  // raz zamknięty czeka do końca naprawy
  const spalony = p.ruina, zamkniety = !spalony && p.zamkniety;
  if (b.spalony !== spalony) { b.spalony = spalony; b.plac = spalony; if (spalony) b.prad = b.woda = false; G.wersjaZabudowy++; }
  if (b.zamkniety !== zamkniety) { b.zamkniety = zamkniety; G.wersjaZabudowy++; }
}
function zwolnijBudynek(G, b) { if (b && (b.spalony || b.zamkniety)) { if (b.spalony) { b.plac = false; b.spalony = false; } b.zamkniety = false; G.wersjaZabudowy++; } }

/** Budynek wpisu; po przebudowie drogi obok ma nowe id, ale stoi w tym samym miejscu. */
function znajdz(G, p) {
  const b = budynek(G, p.id);
  if (b) return b;
  const q = G.B.find((o) => o && o.typ !== 'cytadela' && Math.abs(o.x - p.x) < 1 && Math.abs(o.y - p.y) < 1 && Math.abs(o.r - p.r) < 0.5) || null;
  if (q) p.id = q.id;
  return q;
}

/** Zakończony pożar idzie do historii panelu, a rachunek na konto. */
function rozlicz(G, p, b, zd) {
  const R = G.pozary;
  p.koszt = Math.round(wartoscBudynku(b) * (p.ruina ? 1 : p.spalone));
  R.historia.push({ nr: p.nr, id: p.id, nazwa: nazwaBudynku(b), kiedy: Math.round(p.od), stracony: p.ruina, koszt: p.koszt, dojazd: p.pierwszy === null ? null : Math.round(p.pierwszy - p.od), ognisko: p.ognisko });
  if (R.historia.length > C.historia) R.historia.shift();
  zd.push({ typ: 'pozar', stan: p.ruina ? 'spalony' : 'ugaszony', nr: p.nr, id: p.id, nazwa: nazwaBudynku(b), x: p.x, y: p.y, koszt: p.koszt, roboty: p.ruina && b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].roboty > 0 });
}
const zaplac = (G, p) => { G.pozary.kasa -= p.koszt; };

/** Ogień w jednym budynku przez `dt` s. */
function plomien(G, p, b, dt, zd) {
  const rozmiar = ogranicz((p.r / 14) ** 0.4, 1, O.duzy) * (GASNICE.has(b.kl) ? O.gasnica : 1);
  if (!p.wlasne && p.sila >= C.zrodla.od && zrodlo(b)) p.wlasne = true;
  const woda = p.gasnie ? 1 / Q.wylaczone : p.wozy * Q.woz * (b.woda ? 1 : Q.bezWody) + (p.wlasne ? 1 / C.zrodla.gasi : 0), przed = p.sila;
  p.sila = ogranicz(p.sila + (p.gasnie || p.wlasne ? 0 : dt / (O.rozwoj * rozmiar)) - woda * dt);
  p.spalone = Math.min(1, p.spalone + (p.wlasne ? (C.zrodla.strata * dt) / (C.zrodla.od * C.zrodla.gasi) : (p.sila * p.sila * dt) / (O.wypala * rozmiar)));      // płynnie, bo obraz to pokazuje
  if (!p.zgloszony && G.czas - p.od >= O.zgloszenie) { p.zgloszony = true; zd.push({ typ: 'pozar', stan: 'zgloszony', nr: p.nr, id: p.id, nazwa: nazwaBudynku(b), x: p.x, y: p.y }); }
  if (p.spalone >= 1) { p.ruina = true; ustawFaze(G, p, 'dogaszanie'); rozlicz(G, p, b, zd); return; }
  if (p.sila <= 0) { ustawFaze(G, p, 'slad'); rozlicz(G, p, b, zd); zaplac(G, p); return; }
  ustawFaze(G, p, p.sila < przed ? 'dogaszanie' : p.sila >= O.caly ? 'caly' : p.sila >= O.maly ? 'maly' : 'iskra');
}

/** Ogień idzie na sąsiada, gdy ściany dzieli kilka metrów. */
function przeskok(G, p, s, zd) {
  const S = C.przeskok, R = G.pozary;
  if (p.ruina || p.gasnie || p.sila < S.od || (s + p.nr) % S.co || los01(p.nr, s, 211) >= S.szansa * (p.wozy ? S.przyWozie : 1)) return;
  let razem = 0;
  for (const q of R.lista) if (q.ognisko === p.ognisko) razem++;
  for (const h of R.historia) if (h.ognisko === p.ognisko && !wpis(G, h.nr)) razem++;
  if (razem >= S.razem) return;
  let naj = S.m, cel = null;
  for (let i = 1; i < G.B.length; i++) {
    const b = G.B[i];
    if (!b || b.plac || b.id === p.id || !waga(b)) continue;
    const dx = b.x - p.x, dy = b.y - p.y, d = Math.sqrt(dx * dx + dy * dy) - b.r - p.r;
    if (d < naj && !R.lista.some((q) => q.id === b.id)) { naj = d; cel = b; }
  }
  if (cel) podpal(G, cel, zd, p);
}

/** Ile trwa naprawa ocalałego budynku [s]. */
export const czasNaprawy = (p, b) => (zrodlo(b) ? C.zrodla.naprawa : P.naprawa + P.naprawaSpalone * p.spalone);
/** Po ogniu: naprawa ocalałego budynku albo sprzątanie i odbudowa ruiny. Zwraca true, gdy budynek znów stoi. */
function poPozarze(G, p, b, dt, zd) {
  if (!p.ruina) return G.czas - p.t >= czasNaprawy(p, b);
  if (p.faza === 'dogaszanie') { p.sila = Math.max(0, p.sila - dt / O.dopala - p.wozy * Q.woz * dt); if (p.sila <= 0) ustawFaze(G, p, 'slad'); return false; }
  if (p.faza === 'slad') {
    if (G.czas - p.t < P.sprzatanie || G.pozary.konto + G.pozary.kasa < p.koszt) return false;
    zaplac(G, p); ustawFaze(G, p, 'odbudowa');
    zd.push({ typ: 'pozar', stan: 'odbudowa', nr: p.nr, id: p.id, nazwa: nazwaBudynku(b), x: p.x, y: p.y, koszt: p.koszt });
  }
  p.postep = Math.min(1, p.postep + dt / Math.min(P.najdluzej, P.odbudowa + P.naOsobe * wielkosc(b)));
  p.spalone = 1 - p.postep;
  return p.postep >= 1;
}

/** Losowanie nowych pożarów: budynek pyta o los co `szansa.co` s, żeby krok w dużym mieście był tani. */
function nowePozary(G, s, dt, zd) {
  const R = G.pozary, S = C.szansa;
  if (!pozaryCzynne(G) || G.czas - R.ostatni < S.odstep) return;
  const ogniska = new Set(); for (const p of R.lista) if (plonie(p)) ogniska.add(p.ognisko);
  if (ogniska.size >= Math.min(S.maks, 1 + Math.floor(G.sumy.ludnosc / S.naOgnisko))) return;
  for (let i = 1 + ((S.co - (s % S.co)) % S.co); i < G.B.length; i += S.co) {
    const b = G.B[i];
    if (!b || !waga(b) || los01(i, s, 201) >= (szansaPozaru(G, b) * S.co) / AGENCI.doba || impreza(G, b)) continue;
    if (podpal(G, b, zd)) return;
  }
}

/** Krok pożarów o `dt` s (gospodarka: 1 s). Zdarzenia { typ: 'pozar', stan: 'zapowiedz' | 'zgloszony' | 'przeskok' | 'ugaszony' | 'spalony' | 'odbudowa' | 'koniec', … }. */
export function krokPozarow(G, dt, zd = []) {
  const R = G.pozary, s = Math.floor(G.czas + 1e-6);
  if (R.wlaczone && R.ostrzezenie === null && G.sumy.ludnosc >= PROG) { R.ostrzezenie = G.czas; zd.push({ typ: 'pozar', stan: 'zapowiedz', za: C.ostrzezenie }); }
  if (!G.agenciCzynni) wozySame(G);
  let n = 0;
  const l = R.lista, ile = l.length;
  for (let k = 0; k < ile; k++) {
    const p = l[k], b = znajdz(G, p);
    if (!b) continue;                                                           // zburzony albo zastąpiony nowym
    if (p.droga.length) p.droga = p.droga.filter((w) => G.czas - w.od < C.wozy.zgubiony);
    if (!R.wlaczone && plonie(p)) p.gasnie = true;
    if (p.faza !== 'slad' && p.faza !== 'odbudowa' && !p.ruina) { plomien(G, p, b, dt, zd); przeskok(G, p, s, zd); } else if (poPozarze(G, p, b, dt, zd)) {
      zwolnijBudynek(G, b); zd.push({ typ: 'pozar', stan: 'koniec', nr: p.nr, id: p.id, nazwa: nazwaBudynku(b), odbudowany: p.ruina }); continue;
    }
    if (!plonie(p) && (p.stoja.length || p.droga.length)) { p.droga = p.droga.filter((w) => w.agent); p.stoja = p.stoja.filter((w) => w.agent); p.wozy = p.stoja.length; }
    oznacz(G, p, b); l[n++] = p;
  }
  for (let k = ile; k < l.length; k++) l[n++] = l[k];                          // ogień, który przeszedł w tym kroku
  l.length = n;
  nowePozary(G, s, dt, zd);
}

/** Włącza albo wyłącza pożary: po wyłączeniu ogień gaśnie sam, a ruiny i tak się odbudują. */
export function ustawPozary(G, tak) { G.pozary.wlaczone = !!tak; if (tak) for (const p of G.pozary.lista) p.gasnie = false; }
/** Pieniądze za naprawy i odbudowę od ostatniego pytania [kr, ujemne] — do dodania do konta. `konto` — ile gracz ma: odbudowa czeka na pieniądze. */
export function odbierzKasePozarow(G, konto = null) { const R = G.pozary, v = Math.round(R.kasa); R.kasa -= v; if (Number.isFinite(konto)) R.konto = konto + v; return v; }

// ------------------------------------------------------------------------------------------------ zapis

export function zapiszPozary(R) { const { konto: _, ...d } = R; return JSON.parse(JSON.stringify(d)); }
/** Wczytanie: brak pola albo zepsute dane — miasto bez pożarów. Wozy z ruchu ulicznego się nie zapisują, więc ogień prosi o nie od nowa. */
export function wczytajPozary(d) {
  const R = utworzPozary();
  if (!d || !Array.isArray(d.lista)) return R;
  R.wlaczone = d.wlaczone !== false;
  for (const k of ['nr', 'ostatni', 'kasa']) if (Number.isFinite(d[k])) R[k] = d[k];
  if (Number.isFinite(d.ostrzezenie)) R.ostrzezenie = d.ostrzezenie;
  if (Array.isArray(d.historia)) R.historia = d.historia.filter((h) => h && Number.isFinite(h.kiedy)).slice(-C.historia);
  for (const p of d.lista) {
    if (!p || !p.id || ![p.nr, p.x, p.y, p.r, p.sila, p.spalone, p.od, p.t].every(Number.isFinite)) continue;
    const bez = (l) => (Array.isArray(l) ? l.filter((w) => w && !w.agent) : []), stoja = bez(p.stoja);
    R.lista.push({ ...JSON.parse(JSON.stringify(p)), droga: bez(p.droga), stoja, wozy: stoja.length });
  }
  return R;
}
/** Po wczytaniu i zebraniu budynków miasta: znaczniki ruin i zamkniętych budynków. */
export function odtworzPozary(G) { for (const p of G.pozary.lista) { const b = znajdz(G, p); if (b) oznacz(G, p, b); } }

const RODZAJ = Object.freeze({ mieszkaniowa: 'blok mieszkalny', handlowa: 'sklep', biurowa: 'biurowiec', przemyslowa: 'fabryka' });
export const nazwaBudynku = (b) => (b.typ === 'usluga' ? (BUDOWLE[b.kl]?.nazwa || 'budowla').toLowerCase() : RODZAJ[b.typ] || 'budynek');
