// City builder — TRZY GRUPY MIESZKAŃCÓW (decyzja użytkownika 2026-12-27: „moze zamiast zamoznosci - ludzie, roboty i "szlachta"”, „Tak,
// robimy”). Ludzie są w `gospodarkaLudzie.js`; tu roboty i patrycjusze. Czysty JS, bez three, DOM i Math.random.
//
//  - ROBOTY składają fabryki, gdy jest wolne miejsce w bazie z ładowarkami. To liczniki na bazę (`b.roboty` — stoi) i na fabrykę (`b.roboty` —
//    pracuje), nie rekordy ludzi. Robot pracuje dzień i noc, więc zastępuje `naEtaty` etaty, tylko w fabrykach. Pusty etat zajmuje od razu, a człowieka
//    wypiera powoli: cała załoga zakładu wymienia się przez kilka miesięcy (decyzja użytkownika: „powoli”), żeby gracz zdążył zareagować. Roboty naprawia technik — człowiek z etatem w bazie; bez techników stają. Dlatego miasto samych robotów nie działa: bezrobotni
//    odlatują, a z nimi technicy i klienci sklepów;
//  - PATRYCJUSZE przylatują dopiero do sławnej kolonii i mieszkają tylko w REZYDENCJACH. Rezydencja powstaje sama z domu w miejscu o wysokiej
//    wartości (dotychczasowi mieszkańcy dostają inne mieszkania) i daje pracę służbie. Dlatego miasto samych patrycjuszy nie działa: bez
//    ludzi do służby odlatują, razem z pieniędzmi i renomą;
//  - grupa domu (`b.grupa`) nie zależy od poziomu zabudowy 1–4: poziom to wysokość, grupa — kto tam mieszka.
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { PATRYCJUSZ, WYJEZDZA, zwolnij, odejdz, wolneMieszkania } from './gospodarkaLudzie.js';
import { wartoscW } from './gospodarkaWartosc.js';
import { czescRobotow, mnoznikChetnych } from './podatkiMiasta.js';
import { celDomu, dziala } from './gospodarkaZadowolenie.js';
import { utworzPrzywileje, wczytajPrzywileje, zadanieTeraz, kosztDworu } from './gospodarkaPrzywileje.js';

const z = Object.freeze;
/**
 * RODZAJE ROBOTÓW (decyzja użytkownika 2026-12-27: „Humanoidalne i ciężkie na kołach”) wynikają z miejsca pracy, nie z ustawienia gracza:
 * fabryka — humanoidalne, magazyn (`ciezkie` w `GOSPODARKA.budowle`, potem kopalnie) — ciężkie. Baza jest wspólna.
 */
export const RODZAJE_ROBOTOW = z({ humanoidalne: 'humanoidalne', ciezkie: 'ciężkie na kołach' });
/** Nazwy grup w grze — jedyne miejsce, w którym się je zmienia. */
export const NAZWY_GRUP_LUDZI = z({ ludzie: 'mieszkańcy', roboty: 'roboty', patrycjusze: 'patrycjusze', patrycjuszy: 'patrycjuszy', rezydencja: 'Rezydencja' });
export const GRUPY = z({
  /** `naEtaty` — etaty na robota, `maks` — część obsady fabryki, `prad` i `pradCiezkiego` [kW] na robota w bazie, `naTechnika` robotów, `naprawa` pracującego [kr na miesiąc], `skladanie` — robotów na sekundę z obsadzonego etatu fabryki, `wymiana` [s] — przez tyle roboty wypierają całą załogę zakładu. */
  roboty: z({ naEtaty: 2, maks: 0.8, prad: 6, pradCiezkiego: 15, naTechnika: 20, naprawa: 10, skladanie: 0.001, wymiana: 600 }),
  /**
   * `renoma` — od niej ktoś przylatuje, komplet przy `komplet`; `czesc` miejsc statku; `wartosc` — miejsce na rezydencję, `wyjscie` — poniżej niej
   * rezydencja upada po `po` s; `zapas` — o tyle punktów ponad próg odejścia musi wychodzić ocena nowej; długo `pusta` [s] wraca do ludzi; `odplyw` — bez zgody gracza co `co` s wyprowadza się `czesc`, z upadłej rezydencji co `coUpadla` s `czescUpadla`; `powierzchnia` × mieszkania zwykłej osoby; `sluzba` — etatów na patrycjusza; `klienci` — za ilu kupuje; `coIle` s
   * jedna nowa rezydencja, z domu najwyżej `maksDom` mieszkań; `czeka` s bez rezydencji w cytadeli; `prestiz` — renoma przy części `czescPrestizu`
   * ludności; `wstyd` — za ilu ludzi liczy się w renomie odlot jednego.
   */
  patrycjusze: z({ renoma: 75, komplet: 95, czesc: 0.1, wartosc: 70, wyjscie: 58, zapas: 8, pusta: 300, po: 60, odplyw: z({ co: 30, czesc: 0.03, coUpadla: 10, czescUpadla: 0.1 }), powierzchnia: 5, sluzba: 2, klienci: 4, coIle: 20, maksDom: 400, czeka: 120, prestiz: 10, czescPrestizu: 0.04, wstyd: 10 })
});
const R = GRUPY.roboty, A = GRUPY.patrycjusze, PROG = GOSPODARKA.zadowolenie.patrycjusz.prog;
const j01 = (v) => Math.max(0, Math.min(1, v));

/** Stan grup w zapisie: roboty, ułamek składanego robota, zgoda gracza na patrycjuszy, kiedy ostatnia rezydencja. */
export const utworzGrupy = () => ({ roboty: 0, wyrob: 0, przyjmuj: true, ostatnia: -1e9, miejsc: 0, sprawne: 0, pracuje: 0, wypieraja: 0, ciezkie: 0, przywileje: utworzPrzywileje() });
export const zapiszGrupy = (g) => ({ roboty: g.roboty, wyrob: g.wyrob, przyjmuj: g.przyjmuj, ostatnia: g.ostatnia, wypieraja: g.wypieraja, ciezkie: g.ciezkie, przywileje: g.przywileje });
export function wczytajGrupy(d) {
  const g = utworzGrupy();
  if (d && typeof d === 'object') { for (const k of ['roboty', 'wyrob', 'ostatnia', 'wypieraja', 'ciezkie']) if (Number.isFinite(d[k])) g[k] = d[k]; g.przyjmuj = d.przyjmuj !== false; g.przywileje = wczytajPrzywileje(d.przywileje); }
  return g;
}

// ------------------------------------------------------------------------------------------------ roboty

const MIESIAC = 120;                                                            // miesiąc gry [s], jak w budżecie
const miejscBazy = (b) => (b.typ === 'usluga' ? GOSPODARKA.budowle[b.kl].roboty || 0 : 0);
/** Rodzaj robotów, które pracują w budynku; null — nie biorą go. */
export const rodzajRobotow = (b) => (b.typ === 'przemyslowa' ? 'humanoidalne' : b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].ciezkie ? 'ciezkie' : null);
/** Obsadzone etaty zakładu razem z robotami. */
export const obsada = (b) => (rodzajRobotow(b) ? Math.min(b.p, b.pracuje + b.roboty * R.naEtaty) : b.pracuje);
/** Etaty fabryki, które zostają dla ludzi, z `ile` otwartych. */
export const dlaLudzi = (b, ile) => (rodzajRobotow(b) ? Math.max(0, ile - b.roboty * R.naEtaty) : ile);
/** Prąd robotów stojących w bazie [kW]; `b.ciezkich` — ile z nich to ciężkie. */
export const pradRobotow = (b) => (miejscBazy(b) ? b.roboty * R.prad + b.ciezkich * (R.pradCiezkiego - R.prad) : 0);

const pula = new Map(), chce = new Map();
/** Krok robotów o `dt` s: składanie, rozstawienie po bazach, przydział do fabryk w tej samej części sieci dróg. */
export function krokRobotow(G, dt) {
  const g = G.grupy, { B, kot } = G;
  let miejsc = 0, zaloga = 0, wyparci = 0, ciezkie = 0;
  for (const b of B) {
    if (!b || b.plac) continue;
    miejsc += miejscBazy(b);
    if (b.typ === 'przemyslowa' && dziala(b)) zaloga += obsada(b);
  }
  g.miejsc = miejsc;
  if (!miejsc && !g.roboty) { g.sprawne = g.pracuje = g.wyrob = g.wypieraja = g.ciezkie = 0; for (const b of B) if (b) b.roboty = 0; return; }
  g.roboty = Math.min(g.roboty, miejsc);                                        // zburzona baza — roboty idą na złom
  if (g.roboty < miejsc) { g.wyrob += zaloga * R.skladanie * dt; const n = Math.min(miejsc - g.roboty, Math.floor(g.wyrob)); g.roboty += n; g.wyrob -= Math.floor(g.wyrob); } else g.wyrob = 0;
  pula.clear(); chce.clear();
  g.sprawne = g.pracuje = 0;
  let stoi = g.roboty;
  for (let i = 0; i < B.length; i++) {
    const b = B[i], m = b && !b.plac ? miejscBazy(b) : 0;
    if (!m) continue;
    b.roboty = Math.min(m, stoi); stoi -= b.roboty;
    b.ciezkich = g.roboty > 0 ? Math.round((b.roboty * Math.min(g.ciezkie, g.roboty)) / g.roboty) : 0;
    const s = dziala(b) && kot[i] ? Math.min(b.roboty, b.pracuje * R.naTechnika) : 0;
    if (s) { g.sprawne += s; pula.set(kot[i].c, (pula.get(kot[i].c) || 0) + s); }
  }
  // podatek od robotów zmniejsza część etatów, którą firmy chcą im oddać
  const chec = R.maks * czescRobotow(G.podatki), zapotrzebowanie = (b) => Math.floor((b.p * chec) / R.naEtaty), czynna = (b, i) => rodzajRobotow(b) && dziala(b) && kot[i];
  for (let i = 0; i < B.length; i++) if (B[i] && czynna(B[i], i)) chce.set(kot[i].c, (chce.get(kot[i].c) || 0) + zapotrzebowanie(B[i]));
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    const rodzaj = b && rodzajRobotow(b);
    if (!rodzaj) continue;
    const cel = czynna(b, i) && pula.has(kot[i].c) ? Math.floor(zapotrzebowanie(b) * Math.min(1, pula.get(kot[i].c) / Math.max(1, chce.get(kot[i].c)))) : 0;
    if (cel <= b.roboty) { b.roboty = cel; b.wymiana = 0; } else {
      b.roboty += Math.min(cel - b.roboty, Math.max(0, Math.floor((b.p - b.pracuje) / R.naEtaty) - b.roboty));      // puste etaty
      b.wymiana = b.roboty < cel ? b.wymiana + ((b.p / R.naEtaty) * dt) / R.wymiana : 0;                        // zajęte — po trochu
      const k = Math.min(cel - b.roboty, Math.floor(b.wymiana));
      if (k > 0) { b.wymiana -= k; b.roboty += k; wyparci += Math.min(b.pracuje, k * R.naEtaty); }
    }
    g.pracuje += b.roboty; if (rodzaj === 'ciezkie') ciezkie += b.roboty;
  }
  g.ciezkie = ciezkie;
  g.wypieraja += ((wyparci * MIESIAC) / dt - g.wypieraja) * Math.min(1, dt / 40);
}
/** Koszt napraw [kr na miesiąc] — do budżetu. Zużywa się tylko robot, który pracuje. */
export const kosztNapraw = (G) => Math.round(G.grupy.pracuje * R.naprawa);
/** Kursy robotów do ruchu ulicznego: [{ baza, zaklad (id budynków), rodzaj ('humanoidalne' | 'ciezkie'), ile }] — każda fabryka z najbliższych numerem baz, które mają kogo wysłać. */
export function trasyRobotow(G, out = []) {
  out.length = 0;
  const bazy = [];
  for (let i = 0; i < G.B.length; i++) { const b = G.B[i]; if (b && !b.plac && miejscBazy(b) && G.kot[i]) bazy.push({ b, c: G.kot[i].c, ile: Math.min(b.roboty, b.pracuje * R.naTechnika) }); }
  for (let i = 0; i < G.B.length; i++) {
    const b = G.B[i];
    const rodzaj = b && rodzajRobotow(b);
    let n = rodzaj ? b.roboty : 0;
    for (const p of bazy) { if (n <= 0) break; if (p.ile <= 0 || p.c !== G.kot[i].c) continue; const k = Math.min(n, p.ile); out.push({ baza: p.b.id, zaklad: b.id, rodzaj, ile: k }); p.ile -= k; n -= k; }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ patrycjusze

export const rezydencja = (b) => b.grupa === 'patrycjusze';
/** Ilu patrycjuszy chce przylecieć statkiem o `miejsca` miejscach. */
export const chetniPatrycjusze = (G, miejsca) => (!G.grupy.przyjmuj || G.renoma < A.renoma ? 0 : Math.ceil(miejsca * A.czesc * Math.min(1, 0.2 + (0.8 * (G.renoma - A.renoma)) / (A.komplet - A.renoma)) * mnoznikChetnych(G.podatki, G, 'patrycjusze')));
/** Dodatek do renomy za obecność patrycjuszy. */
export const prestiz = (G) => (G.sumy.ludnosc > 0 ? A.prestiz * j01(G.sumy.patrycjusze / G.sumy.ludnosc / A.czescPrestizu) : 0);
/** Zgoda gracza (decyzja użytkownika: przełącznik, domyślnie włączony). Bez niej nikt nowy nie przylatuje, a mieszkający wyprowadzają się po trochu. */
export function ustawPatrycjuszy(G, tak) { G.grupy.przyjmuj = !!tak; }

/** Jak patrycjusz oceniłby dom `b`, gdyby był rezydencją ze służbą. */
function ocenaPatrycjusza(G, b, wartosc) {
  const t = Object.create(b);
  t.grupa = 'patrycjusze'; t.wartosc = wartosc; t.p = t.pracuje = 1; t.pracownicy = t.zatrudnieni = 0; t.nastroj = G.grupy.przywileje.nastroj;
  return celDomu(t, G.sumy.ludnosc, G.obsluga, G.podatki);
}
function zrobRezydencje(G, i) {
  const { B, L } = G, b = B[i];
  for (let k = 0; k < L.n; k++) if (L.dom[k] === i) { L.dom[k] = 0; L.od[k] = G.czas; }
  b.grupa = 'patrycjusze'; b.m0 = b.m; b.m = Math.max(2, Math.round(b.m / A.powierzchnia)); b.p = b.m * A.sluzba; b.pusta = 0; b.zad = b.cel = GOSPODARKA.zadowolenie.baza; b.zle = 0;
}
/**
 * Rezydencja w przebudowie (`b.plac`) przechodzi na pierwszy pusty nowy dom swojej grupy, który nie jest za duży: dwór nie wylatuje z miasta
 * dlatego, że gracz ulepszył dzielnicę. Zwraca numer nowej rezydencji (-1 — jeszcze nie ma); `b.rez` — jej id, w zapisie.
 */
export function nowaRezydencja(G, b) {
  if (b.rez) return G.mapa.get(b.rez) ?? -1;
  if (!G.grupy.przyjmuj) return -1;
  const j = b.cele.find((c) => { const q = G.B[c]; return q.m > 0 && q.m <= A.maksDom && !q.mieszka && !rezydencja(q); });
  if (j === undefined) return -1;
  zrobRezydencje(G, j);
  G.B[j].zad = b.zad; b.rez = G.B[j].id;
  return j;
}
function cofnijRezydencje(G, i) {
  const b = G.B[i];
  zwolnij(G.L, i);
  b.grupa = 'ludzie'; b.m = b.m0; b.p = 0; b.etaty = 0; b.zle = 0;
}
/**
 * Krok rezydencji o `dt` s: nowa, gdy ktoś chce przylecieć, a nie ma wolnej (najcenniejsze miejsce, którego mieszkańcy zmieszczą się gdzie
 * indziej); upadek, gdy miejsce straciło wartość albo gracz cofnął zgodę. Zwraca true, gdy przestawiła ludzi (liczniki do policzenia).
 */
export function krokRezydencji(G, dt, miejsca) {
  const { B, L, grupy: g } = G;
  let wolne = 0, zmiana = false;
  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (!b || b.plac || !rezydencja(b)) continue;
    const v = wartoscW(G, b.x, b.y);
    b.tanio = v !== null && v < A.wyjscie ? b.tanio + dt : 0;
    b.pusta = b.mieszka ? 0 : b.pusta + dt;
    const upadla = b.tanio > A.po || b.pusta > A.pusta, Q = A.odplyw;
    if (upadla || !g.przyjmuj) {
      if (!b.mieszka) { cofnijRezydencje(G, i); zmiana = true; continue; }
      const co = upadla ? Q.coUpadla : Q.co;
      if (Math.floor(G.czas / co) !== Math.floor((G.czas - dt) / co)) { odejdz(B, L, i, Math.ceil(b.mieszka * (upadla ? Q.czescUpadla : Q.czesc))); zmiana = true; }
    } else wolne += b.m - b.mieszka;
  }
  if (G.sumy.patrycjusze) for (let k = 0; k < L.n; k++) if (L.dom[k] === 0 && (L.flagi[k] & (PATRYCJUSZ | WYJEZDZA)) === PATRYCJUSZ && G.czas - L.od[k] > A.czeka) { L.flagi[k] |= WYJEZDZA; zmiana = true; }
  const potrzebne = chetniPatrycjusze(G, miejsca);
  if (!(potrzebne > wolne) || G.czas - g.ostatnia < A.coIle) return zmiana;
  let best = -1, bv = A.wartosc;
  const luzem = wolneMieszkania(B) - G.sumy.wCytadeli;
  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (!b || b.plac || !(b.m > 0) || !b.klucz || rezydencja(b) || b.m > A.maksDom || !dziala(b)) continue;
    const v = wartoscW(G, b.x, b.y);
    if (v === null || v < bv || luzem - b.m < b.mieszka || !b.okolica) continue;
    if ((v > bv || best < 0 || b.mieszka < B[best].mieszka) && ocenaPatrycjusza(G, b, v) >= PROG + A.zapas) { best = i; bv = v; }
  }
  if (best < 0) return zmiana;
  g.ostatnia = G.czas;
  zrobRezydencje(G, best);
  return true;
}

/** Zdania o grupach do uwag miasta. */
export function uwagiGrup(G) {
  const g = G.grupy, u = [], s = G.sumy, bez = s.pracownicy - s.zatrudnieni;
  if (g.roboty > 0 && g.sprawne < g.roboty * 0.8) u.push(`Roboty stoją: ${g.roboty - g.sprawne} z ${g.roboty}. Brakuje techników albo prądu w bazie.`);
  // ostrzeżenie na czas: gdy roboty zaczynają wypierać ludzi, a nie dopiero gdy bezrobotni odlatują
  let wolna = 0;
  for (const b of G.B) if (b && b.etaty > b.pracuje) wolna += b.etaty - b.pracuje;
  const n = Math.round(g.wypieraja);
  if (g.pracuje > 0 && n >= Math.max(5, 0.005 * s.pracownicy)) u.push(`Roboty przejmują etaty w fabrykach: ok. ${n} osób na miesiąc szuka nowej pracy, a wolnych miejsc jest ${wolna}.${wolna < 3 * n ? ' Pomogą sklepy, biura albo wyższy podatek od robotów.' : ''}`);
  else if (g.pracuje > 0 && bez > 0.12 * s.pracownicy) u.push('Roboty zajęły etaty ludzi i wielu nie ma pracy. Pomogą sklepy, biura albo wyższy podatek od robotów.');
  const zad = zadanieTeraz(G);
  if (zad) u.push(`${zad.opis}${zad.kr ? ` Koszt ${zad.kr} kr.` : ''}`);
  let sluzba = 0, etaty = 0;
  for (const b of G.B) if (b && !b.plac && rezydencja(b) && b.mieszka) { sluzba += b.pracuje; etaty += b.p; }
  if (etaty > 0 && sluzba < 0.7 * etaty) u.push(`${NAZWY_GRUP_LUDZI.patrycjusze[0].toUpperCase()}${NAZWY_GRUP_LUDZI.patrycjusze.slice(1)} nie mają służby: obsadzone ${sluzba} z ${etaty} miejsc.`);
  return u;
}
/** Grupy do paska i panelu. */
export function podsumowanieGrup(G) {
  const g = G.grupy, s = G.sumy;
  let rezydencji = 0, miejsc = 0;
  for (const b of G.B) if (b && !b.plac && rezydencja(b)) { rezydencji++; miejsc += b.m; }
  return {
    ludzie: s.ludnosc - s.patrycjusze, patrycjusze: { ile: s.patrycjusze, rezydencje: rezydencji, miejsc, przyjmuj: g.przyjmuj, renomaOd: A.renoma, dwor: kosztDworu(G), zadanie: zadanieTeraz(G), nastroj: Math.round(g.przywileje.nastroj) },
    roboty: { ile: g.roboty, miejsc: g.miejsc, sprawne: g.sprawne, pracuje: g.pracuje, humanoidalne: g.pracuje - g.ciezkie, ciezkie: g.ciezkie, wypieraja: Math.round(g.wypieraja), naprawy: kosztNapraw(G) }
  };
}
