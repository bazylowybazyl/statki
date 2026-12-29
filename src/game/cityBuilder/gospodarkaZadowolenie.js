// City builder — ZADOWOLENIE I RENOMA. Zadowolenie ma każdy dom: `baza` + punkty za prąd, wodę, pracę, dojazd, sklep, usługi
// i fabrykę obok — z tego, co domownicy naprawdę mają, więc przy każdym domu da się powiedzieć dlaczego. Renoma kolonii to
// średnie zadowolenie mieszkańców, które dociera w kosmos z opóźnieniem; od niej zależy, ilu chętnych przywozi statek.
// Czysty JS, bez three, DOM i Math.random.
import { GOSPODARKA, USLUGI, NAZWY_USLUG, USLUG_POZIOMU, miejscaStatku } from './gospodarkaLiczby.js';
import { RODZAJE_BUDOWLI } from './budowleBudowy.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { progDomu } from './gospodarkaLudzie.js';
import { CZYNSZE, czynszOd } from './gospodarkaPrzywileje.js';
import { wartoscW, widokW } from './gospodarkaWartosc.js';
import { punktyDomuP, opisDomuP } from './podatkiMiasta.js';
import { KLUCZE_ROZRYWKI, punktyRozrywki, opisRozrywki } from './rozrywkaMiasta.js';

const Q = GOSPODARKA.zadowolenie;
/** Od ilu mieszkańców brakuje usługi. Szkoła dopiero, gdy gracz ma ją w pasku budowy: nie karze się go za coś, czego nie może postawić. */
const BRAK_OD = USLUGI.map((u) => (u === 'szkola' && !RODZAJE_BUDOWLI.includes(u) ? Infinity : Q.usluga.od[u]));
/** Budynek działa: ma prąd i wodę, nie pali się ani nie jest w naprawie (`zamkniety`) i stoi (`plac` — przebudowa albo ruina). Pytaj tylko tak. */
export const dziala = (b) => !!(b.prad && b.woda && !b.zamkniety && !b.plac);

/**
 * OTOCZENIE budynku `nr` (czasy do sklepu i usług, fabryka obok) — zmienia się tylko z drogami i zabudową, więc liczy się raz na wersję
 * miasta (`G.wersjaOkolicy`), po trochu. `inne` — numery sklepów, usług i fabryk (`budynkiOkolicy`).
 */
export function policzOtoczenie(G, S, nr, inne) {
  const { B, kot } = G, b = B[nr], U = b.tUslug;
  U.fill(Infinity); b.tSklep = b.tLuksus = Infinity; b.halas = b.obokRobotow = b.czynsz = 0;
  b.widok = widokW(G, b.x, b.y);
  for (const j of inne) {
    const o = B[j];
    if (o.typ === 'przemyslowa') {
      const dx = o.x - b.x, dy = o.y - b.y, m = Q.fabryka.m + o.r + b.r;
      if (dx * dx + dy * dy < m * m) b.halas = Math.max(b.halas, Math.min(1, 1 - (Math.sqrt(dx * dx + dy * dy) - o.r - b.r) / Q.fabryka.m));
      continue;
    }
    if (o.m > 0) {                                                              // rezydencja podnosi czynsze sąsiadom
      if (o !== b && b.grupa !== 'patrycjusze') { const dx = o.x - b.x, dy = o.y - b.y; b.czynsz = Math.min(1, b.czynsz + czynszOd(o, Math.sqrt(dx * dx + dy * dy) - o.r - b.r)); }
      continue;
    }
    if (o.typ === 'usluga' && GOSPODARKA.budowle[o.kl].roboty) {
      const dx = o.x - b.x, dy = o.y - b.y, d = Math.sqrt(dx * dx + dy * dy) - o.r - b.r;
      b.obokRobotow = Math.max(b.obokRobotow, Math.max(0, Math.min(1, 1.25 * (1 - Math.max(0, d) / Q.roboty.m))));
      continue;
    }
    // straż, policja i karetka jadą na sygnale: korek ich nie zatrzymuje, więc zasięg liczy się po pustych drogach
    const nrU = o.typ === 'usluga' ? USLUGI.indexOf(GOSPODARKA.budowle[o.kl].usluga) : -1, t = czasPrzejazdu(S, kot[nr], kot[j], nrU >= 0 && nrU < USLUG_POZIOMU);
    if (o.typ !== 'usluga') { if (t < b.tSklep) b.tSklep = t; if (o.poziom >= 2 && t < b.tLuksus) b.tLuksus = t; } else {
      // własny zasięg (przychodnia krótszy, uczelnia dłuższy): czas przesunięty tak, żeby kończył się na tym samym progu co zwykły
      const d = GOSPODARKA.budowle[o.kl], u = nrU, tu = d.zasieg ? t + Q.usluga.minuty - d.zasieg : t;
      if (tu < U[u]) U[u] = tu;
    }
  }
  b.okolica = G.wersjaOkolicy;
}
/** Numery budynków, które liczą się w otoczeniu: czynne sklepy z towarem (`puste` — id sklepów bez niego; cytadela zawsze go ma), usługi i bazy robotów, wszystkie fabryki i rezydencje. */
export function budynkiOkolicy(B, out = [], puste = null) {
  out.length = 0;
  for (let j = 0; j < B.length; j++) {
    const o = B[j];
    if (!o || o.plac || (o.m > 0 && o.grupa !== 'patrycjusze')) continue;
    if (o.m > 0 || o.typ === 'przemyslowa' || (dziala(o) && (o.typ === 'cytadela' || (o.typ === 'handlowa' && o.pracuje > 0 && !puste?.has(o.id)) || (o.typ === 'usluga' && (GOSPODARKA.budowle[o.kl].usluga || GOSPODARKA.budowle[o.kl].roboty))))) out.push(j);
  }
  return out;
}

// miejsca w tablicy punktów: fabryka i podatki za usługami, potem rozrywka i grupy
const FAB = 5 + USLUGI.length, POD = FAB + 1, ROZ = FAB + 2, GR = ROZ + KLUCZE_ROZRYWKI.length;
const KLUCZE = ['prad', 'woda', 'praca', 'dojazd', 'sklep', ...USLUGI, 'fabryka', 'podatki', ...KLUCZE_ROZRYWKI, 'miejsce', 'roboty', 'sluzba', 'luksus', 'przywileje', 'czynsz', 'ratusz'], P = new Float64Array(KLUCZE.length);
/** Punkty domu w kolejności `KLUCZE` (wspólna tablica); `obsluga` — jaka część potrzeb handlu miasta jest obsadzona (0…1). */
function licz(b, ludnosc, obsluga, podatki) {
  P.fill(0);
  if (!b.prad) P[0] = Q.prad;
  if (!b.woda) P[1] = Q.woda;
  if (b.pracownicy > 0) P[2] = Q.praca.minus + ((Q.praca.plus - Q.praca.minus) * b.zatrudnieni) / b.pracownicy;
  if (b.zatrudnieni > 0) P[3] = Math.max(Q.dojazd.minus, Q.dojazd.plus - Math.max(0, b.sumaMin / b.zatrudnieni - Q.dojazd.dobry) * Q.dojazd.naMin);
  if (b.okolica) {
    P[4] = b.tSklep <= Q.sklep.minuty ? Q.sklep.minus + (Q.sklep.plus - Q.sklep.minus) * obsluga : Q.sklep.minus;
    for (let i = 0; i < USLUGI.length; i++) P[5 + i] = b.tUslug[i] <= Q.usluga.minuty ? Math.max(Q.usluga.wolno.minus, Q.usluga.plus - Math.max(0, minutSluzby(b, i) - Q.usluga.wolno.od) * Q.usluga.wolno.naMin) : ludnosc >= BRAK_OD[i] ? Q.usluga.minus : 0;
    P[FAB] = Q.fabryka.minus * b.halas;
  }
  if (podatki) P[POD] = punktyDomuP(podatki, b);
  punktyRozrywki(b, P, ROZ);
  P[GR + 6] = b.ratusz ? Q.ratusz : 0;
  if (b.grupa !== 'patrycjusze') {
    P[GR] = Q.widok * b.widok; P[GR + 1] = Q.roboty.minus * b.obokRobotow; P[GR + 5] = CZYNSZE.pkt * b.czynsz;
    return P;
  }
  const A = Q.patrycjusz;
  P[FAB] *= A.fabryka;
  P[GR] = Math.max(A.miejsce.minus, Math.min(A.miejsce.plus, (b.wartosc - A.miejsce.od) * A.miejsce.za));
  P[GR + 1] = A.roboty * b.obokRobotow;
  P[GR + 2] = A.sluzba.minus + ((A.sluzba.plus - A.sluzba.minus) * b.pracuje) / Math.max(1, b.p);
  P[GR + 4] = b.nastroj;
  if (b.okolica) P[GR + 3] = b.tLuksus <= A.luksus.minuty ? A.luksus.plus : A.luksus.minus;
  return P;
}
const minutSluzby = (b, i) => (b.sluzby && b.sluzby[i]) || 0;
/** Kto przyjeżdża na wezwanie usługi (mianownik i biernik) i co dostawić, gdy wozów jest za mało. */
export const WOZY = Object.freeze({ straz: ['straż', 'straż', 'drugą straż pożarną'], policja: ['policja', 'policję', 'posterunek'], szpital: ['karetka', 'karetkę', 'przychodnię'] });
/**
 * Średni czas od zgłoszenia do przyjazdu [min] w kolejności `USLUGI`, zmierzony przez ruch uliczny (`G.sluzby`, `agenciSluzby.js`); 0 — za mało
 * wyjazdów albo ruch nie chodzi, wtedy liczy się sam zasięg.
 */
export function czasySluzb(G) {
  return USLUGI.map((u) => { const w = G.sluzby?.[u]; return w && w.wyjazdow >= Q.usluga.wolno.wyjazdow ? w.minut : 0; });
}
/** Zdanie o usłudze: zasięg i — gdy znany — czas przyjazdu wozu. */
function opisUslugi(b, klucz) {
  const i = USLUGI.indexOf(klucz), m = minutSluzby(b, i), blisko = b.tUslug[i] <= Q.usluga.minuty;
  if (!blisko) return `${NAZWY_USLUG[klucz]} za daleko albo wcale`;
  if (klucz === 'szkola') return 'szkoła albo uczelnia w zasięgu';
  if (!m) return `${NAZWY_USLUG[klucz]} blisko`;
  return m > Q.usluga.wolno.od ? `${WOZY[klucz][0]} jedzie średnio ${Math.round(m)} min, brakuje wozów` : `${NAZWY_USLUG[klucz]} blisko, ${WOZY[klucz][0]} dojeżdża w ${Math.max(1, Math.round(m))} min`;
}
/** Zdanie do punktów domu. */
function opis(b, obsluga, klucz, pkt, podatki) {
  switch (klucz) {
    case 'prad': return 'brak prądu';
    case 'woda': return 'brak wody';
    case 'praca': return b.zatrudnieni === b.pracownicy ? 'wszyscy mają pracę' : `bez pracy: ${b.pracownicy - b.zatrudnieni} z ${b.pracownicy}`;
    case 'dojazd': return `dojazd do pracy ${Math.round(b.sumaMin / b.zatrudnieni)} min`;
    case 'sklep': return b.tSklep === Infinity ? 'brak sklepu' : b.tSklep > Q.sklep.minuty ? `do sklepu ${Math.round(b.tSklep)} min` : obsluga < 0.8 ? 'sklepów jest za mało na tylu ludzi' : `sklep ${Math.round(b.tSklep)} min od domu`;
    case 'podatki': return opisDomuP(podatki, b, pkt);
    case 'fabryka': return 'fabryka tuż obok';
    case 'miejsce': return b.grupa !== 'patrycjusze' ? 'ładny widok z okna' : pkt >= 0 ? 'wyjątkowe miejsce' : `miejsce za mało warte: ${Math.round(b.wartosc)} z ${Q.patrycjusz.miejsce.od}`;
    case 'roboty': return 'baza robotów w okolicy';
    case 'sluzba': return pkt >= 0 ? 'jest służba' : `brakuje służby: ${b.pracuje} z ${b.p}`;
    case 'przywileje': return pkt >= 0 ? 'spełnione żądanie' : 'odmowa przywilejów';
    case 'ratusz': return 'ratusz dba o miasto';
    case 'czynsz': return 'drogie czynsze przy rezydencjach';
    case 'luksus': return pkt >= 0 ? 'luksusowe sklepy blisko' : 'brak luksusowych sklepów (handel poziomu 2)';
    default: if (KLUCZE_ROZRYWKI.includes(klucz)) return opisRozrywki(b, klucz, pkt); return opisUslugi(b, klucz);
  }
}
/** Powody zadowolenia domu: [{ klucz, pkt, opis }] tylko niezerowe. */
export function punktyDomu(b, ludnosc, obsluga, podatki = null) {
  const p = licz(b, ludnosc, obsluga, podatki), out = [];
  KLUCZE.forEach((klucz, i) => { if (Math.abs(p[i]) >= 0.5) out.push({ klucz, pkt: Math.round(p[i] * 10) / 10, opis: opis(b, obsluga, klucz, p[i], podatki) }); });
  return out;
}
const ogranicz = (v) => Math.max(0, Math.min(100, v));
/** Zadowolenie, do którego dom dąży. */
export function celDomu(b, ludnosc, obsluga, podatki = null) {
  const p = licz(b, ludnosc, obsluga, podatki);
  let s = Q.baza;
  for (let i = 0; i < p.length; i++) s += p[i];
  return ogranicz(s);
}

/** Ratusz pracuje: ma prąd, wodę i co najmniej połowę załogi. */
export const ratuszCzynny = (b) => b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].ratusz === true && dziala(b) && b.pracuje >= b.p / 2;

/**
 * Szansa na pracę w każdej części sieci dróg, gdy miasto ma osobne dzielnice: Map(część → 0…1); null — jest jedna część i wystarczy średnia miasta.
 * Bez tego ludzie wprowadzaliby się do osady bez fabryk, bo w mieście pracy nie brakuje.
 */
function szansaPracy(G) {
  const { B, kot, siec: S } = G;
  if (!S || !B.some((b, i) => b && b.m > 0 && kot[i] && kot[i].c !== S.glowna)) return null;
  const m = new Map();
  for (let i = 0; i < B.length; i++) {
    const b = B[i], c = b && kot[i] ? kot[i].c : -1;
    if (c < 0) continue;
    let q = m.get(c); if (!q) m.set(c, q = { ma: 0, chce: 0, wolne: 0 });
    q.ma += b.zatrudnieni; q.chce += b.pracownicy; q.wolne += Math.max(0, b.etaty - b.pracuje);
  }
  for (const [c, q] of m) m.set(c, q.chce > 0 ? Math.min(1, (q.ma + q.wolne) / q.chce) : q.wolne > 0 ? 1 : 0);
  return m;
}

/** Krok zadowolenia domów o `dt` s; zwraca średnią ważoną mieszkańcami (null — nikt nie mieszka w domach). */
export function krokZadowolenia(G, dt) {
  const a = 1 - Math.exp(-dt / Q.tau);
  const zatr = G.sumy.pracownicy > 0 ? G.sumy.zatrudnieni / G.sumy.pracownicy : 1, praca = Q.praca.minus + (Q.praca.plus - Q.praca.minus) * zatr;
  const ratusz = G.B.some((b) => b && ratuszCzynny(b)), sluzby = czasySluzb(G), szansa = szansaPracy(G);
  let s = 0, n = 0;
  for (let i = 0; i < G.B.length; i++) {
    const b = G.B[i];
    if (!b || !(b.m > 0)) continue;
    if (b.plac) { s += b.zad * b.mieszka; n += b.mieszka; continue; }             // przebudowa: ocena czeka na nowy dom
    const v = wartoscW(G, b.x, b.y);                                            // wygładzona: jeden nowy budynek nie skacze zarobkami
    if (v !== null) b.wartosc = b.wartosc > 0 ? b.wartosc + (v - b.wartosc) * a : v;
    b.nastroj = G.grupy.przywileje.nastroj; b.ratusz = ratusz; b.sluzby = sluzby;
    b.cel = celDomu(b, G.sumy.ludnosc, G.obsluga, G.podatki);
    // pusty dom nie pamięta poprzednich lokatorów, a nowy ocenia go z taką szansą na pracę, jaką ma reszta miasta
    if (b.mieszka > 0) b.zad += (b.cel - b.zad) * a; else b.zad = b.cel = ogranicz(b.cel + (b.grupa === 'patrycjusze' ? (b.pracuje ? 0 : -Q.patrycjusz.sluzba.minus) : szansa ? Q.praca.minus + (Q.praca.plus - Q.praca.minus) * (szansa.get(G.kot[i]?.c) ?? 0) : praca));       // pusta rezydencja: służba dopiero przyjdzie
    b.zle = b.mieszka > 0 && b.zad < progDomu(b) ? b.zle + dt : 0;
    s += b.zad * b.mieszka; n += b.mieszka;
  }
  return n > 0 ? s / n : null;
}
/** Renoma po `dt` s przy średnim zadowoleniu `srednie`. */
export const krokRenomy = (renoma, srednie, dt) => (srednie === null ? renoma : renoma + (srednie - renoma) * (1 - Math.exp(-dt / GOSPODARKA.renoma.tau)));

/** Czynne porty kolonistów, które powiększają statek (najwyżej `statek.porty`). */
export function portyKolonistow(B) {
  let n = 0;
  for (const b of B) if (b && b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].statek && dziala(b)) n++;
  return Math.min(n, GOSPODARKA.statek.porty);
}
/** Miejsca na następnym statku: według ludności i portów kolonistów. */
export const miejscaTeraz = (G) => miejscaStatku(G.sumy.ludnosc) + portyKolonistow(G.B) * GOSPODARKA.budowle['port-kolonistow'].statek;

/**
 * Chętni na statek: miejsca × renoma × wolna praca. Bez pracy przylatuje zawsze tylu co zwykłym statkiem (`zwykle` miejsc): port kolonistów
 * dowozi ludzi do wolnych etatów, a nie bezrobotnych.
 */
export function chetni(renoma, miejsca, wolnaPraca, zwykle = miejsca) {
  const S = GOSPODARKA.statek, L = GOSPODARKA.pracujacy;
  const r = Math.max(0, Math.min(1, (renoma - S.zero) / (S.komplet - S.zero)));
  const zawsze = S.bezPracy * Math.min(1, zwykle / miejsca), p = zawsze + (1 - zawsze) * Math.min(1, Math.max(0, wolnaPraca) / ((miejsca * L.pracuje) / L.z));
  return Math.round(miejsca * r * p);
}
