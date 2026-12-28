// City builder — PRĄD I WODA: płyną drogami (bez rur i słupów) od cytadeli, elektrowni i stacji mediów do każdego budynku
// przy połączonej drodze. Czysty JS, bez three, DOM i Math.random.
//
// Każda część sieci dróg ma własny bilans: moc wszystkich źródeł razem i zużycie razem. Gdy zabraknie, pierwsze dostają budowle
// osobne (szpital, straż, stacja mediów), potem budynki od najbliższego źródła — odcina najdalsze, więc widać, gdzie sieć się
// kończy. Najpierw liczy się prąd: stacja mediów bez prądu nie daje wody. Pora dnia (Słońce, zużycie) i magazyny energii —
// `gospodarkaEnergia.js`.
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { obsada, pradRobotow, rezydencja } from './gospodarkaGrupy.js';
import { czasyOdZrodel, czasOdZrodel } from './gospodarkaDojazdy.js';
import { krawedzieMedium, policzPrzeplywy, wezelBudynku } from './gospodarkaPrzeplywy.js';
import { SREDNIO, nowaCzesc, magazynEnergii, oddaNajwyzej, rozliczMagazyny } from './gospodarkaEnergia.js';

/** Klasa zużycia budynku (`KLASY` w `gospodarkaEnergia.js`). */
const klasaZuzycia = (b) => (b.m > 0 ? 'mieszkaniowa' : b.typ === 'usluga' || b.typ === 'cytadela' ? 'usluga' : GOSPODARKA.zuzycie[b.typ] ? b.typ : 'handlowa');
/** Zużycie budynku teraz (`pora` — `poraDoby`): 'prad' [kW] zależy od godziny, 'woda' [m³ na dobę] nie. */
export const zuzycieBudynku = (b, co, pora = SREDNIO) => zuzycieSzczytowe(b, co) * (co === 'prad' ? pora[klasaZuzycia(b)] : 1);
/** Zużycie w szczycie dnia — z mieszkańców i obsadzonych etatów; pusty budynek bierze część. */
function zuzycieSzczytowe(b, co) {
  const Z = GOSPODARKA.zuzycie;
  if (b.typ === 'cytadela') return 0;                                         // cytadela zasila się sama
  if (b.typ === 'usluga') return GOSPODARKA.budowle[b.kl].bierze[co] + (co === 'prad' ? b.dodPrad + pradRobotow(b) : 0);          // `dodPrad` — impreza na stadionie
  if (b.m > 0) return Math.max(b.mieszka, Z.puste * b.m) * (rezydencja(b) ? Z.patrycjusz : Z.osoba)[co];
  return Math.max(obsada(b), Z.puste * b.p) * (Z[b.typ] || Z.handlowa)[co];
}
/** Ile budynek daje teraz: farma słoneczna według godziny, reszta stale. */
export const mocBudynku = (b, co, pora = SREDNIO) => mocSrednia(b, co) * (co === 'prad' && naSlonce(b) ? pora.slonce : 1);
const naSlonce = (b) => b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].slonce === true;
/** Średnia moc źródła z doby (`czynnik` — wiatr w miejscu turbiny, zwykle 1); większa od zera — budynek jest źródłem, także w nocy. */
function mocSrednia(b, co) {
  if (b.zamkniety || b.plac) return 0;                                         // pożar, naprawa, ruina
  if (b.typ === 'cytadela') return GOSPODARKA.cytadela[co];
  if (b.typ !== 'usluga') return 0;
  const d = GOSPODARKA.budowle[b.kl].daje[co] * b.czynnik;
  return d > 0 && (co === 'prad' || b.prad) ? d : 0;
}

/** Pamięć rozdziału jednego medium: kolejność odbiorców (liczy się od nowa po zmianie źródeł, dróg albo zabudowy). */
export const utworzRozdzial = () => ({ siec: null, zrodla: '', zabudowa: -1, zr: [], mag: [], krawedzie: [], klucze: new Float64Array(0), kol: new Int32Array(0), n: 0, czesci: new Map() });

/** Kolejność odbiorcy w jednej liczbie (sortowanie tysięcy liczb jest wielokrotnie szybsze niż porównywanie budynków): czas × numer. */
const BEZ_DROGI = 1e4, SKALA = 1e5, NUMER = 1048576;
/** Stan części sieci `c` w tym rozdziale. */
const czescSieci = (C, c) => { let Q = C.get(c); if (!Q) C.set(c, Q = nowaCzesc()); return Q; };
/**
 * Rozdziela prąd albo wodę (`co`): ustawia `b.prad` / `b.woda` i zwraca { moc (ile może teraz popłynąć, razem z magazynami), zuzycie, bez
 * (budynki odcięte), zMagazynow, magazyn ({ energia, pojemnosc } albo null) } całego miasta.
 * `B` — budynki gospodarki (dziury — null), `kot` — ich kotwice, `R` — pamięć (`utworzRozdzial`), `zabudowa` — wersja listy budynków,
 * `pora` — mnożniki godziny (`poraDoby`), `godzin` — ile godzin doby trwa krok (0 — magazyny stoją), `polaczenia` — linie i rury (`polaczeniaSieci`).
 */
export function rozdziel(B, kot, S, co, R, zabudowa, pora = SREDNIO, godzin = 0, polaczenia = null) {
  const prad = co === 'prad', out = { moc: 0, zuzycie: 0, bez: 0, zMagazynow: 0, magazyn: null }, C = R.czesci, pole = prad ? 'tPrad' : 'tWoda';
  R.zr.length = R.mag.length = 0; C.clear();
  let podpis = '';
  const K = R.krawedzie = polaczenia?.length ? krawedzieMedium(polaczenia, co) : [], naLinii = new Set(K.flatMap((k) => [k.a, k.b]));
  for (const c of naLinii) czescSieci(C, c);
  // źródło bez drogi liczy się tylko z linią albo rurą
  const wezel = (i) => (kot[i] ? kot[i].c : naLinii.has(wezelBudynku(kot, i)) ? wezelBudynku(kot, i) : -1);
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (!b) continue;
    const m = prad && !b.zamkniety && !b.plac ? magazynEnergii(b) : null;
    if (m) {
      if (!out.magazyn) out.magazyn = { energia: 0, pojemnosc: 0 };
      out.magazyn.pojemnosc += m.pojemnosc; b.przeplyw = 0;
      if (kot[i] && godzin > 0) { const Q = czescSieci(C, kot[i].c), oda = oddaNajwyzej(b, m, godzin); R.mag.push(i); Q.mag += oda; Q.miejsce += Math.min(m.moc, (m.pojemnosc - b.energia) / godzin); Q.magMoc += m.moc; Q.pojemnosc += m.pojemnosc; out.moc += oda; }
    }
    const srednia = mocSrednia(b, co);
    if (!(srednia > 0)) continue;
    const moc = mocBudynku(b, co, pora);
    out.moc += moc; b[co] = true;                                              // źródło ma swoje medium
    if (wezel(i) >= 0) { const Q = czescSieci(C, wezel(i)); if (kot[i]) { R.zr.push(kot[i]); podpis += `${b.id},`; } Q.moc += moc; if (prad && naSlonce(b)) Q.slonce += srednia; else Q.stale += srednia; }
  }
  // koniec linii w osobnej dzielnicy jest tam źródłem: przy braku gasną budynki najdalej od niego
  if (K.length) for (const q of polaczenia) if (q.co === co && q.stan === 'dziala') for (const k of [q.ka, q.kb]) if (k && k.c !== S.glowna) { R.zr.push(k); podpis += `${q.id},`; }
  if (R.siec !== S || R.zrodla !== podpis || R.zabudowa !== zabudowa) {
    R.siec = S; R.zrodla = podpis; R.zabudowa = zabudowa; R.n = 0;
    if (R.kol.length < B.length) { R.klucze = new Float64Array(B.length * 2); R.kol = new Int32Array(B.length * 2); }
    const T = czasyOdZrodel(S, R.zr, true);                                     // po pustych drogach: korek nie odcina prądu
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      if (!b || b.plac || mocSrednia(b, co) > 0) continue;
      b[pole] = czasOdZrodel(S, T, R.zr, kot[i], true);
      // budowle osobne przed wszystkimi, budynki bez połączenia na końcu
      R.klucze[R.n++] = Math.round((Math.min(b[pole], BEZ_DROGI) + (b.typ === 'usluga' ? 0 : BEZ_DROGI)) * SKALA) * NUMER + i;
    }
    R.klucze.subarray(0, R.n).sort();
    for (let n = 0; n < R.n; n++) R.kol[n] = R.klucze[n] % NUMER;
  }
  if (K.length) {
    for (let n = 0; n < R.n; n++) { const i = R.kol[n], b = B[i]; if (b[pole] < Infinity) C.get(kot[i].c).popyt += zuzycieBudynku(b, co, pora); }
    policzPrzeplywy(C, K);
  }
  for (const Q of C.values()) { Q.zostalo = Q.moc + Q.mag + Q.netto + (Q.netto > 0 ? 1e-3 : 0); Q.miejsce = 0; }      // okruch na zaokrąglenia sum
  let czesc = -1, Q = null;                                                    // część sieci, z której teraz schodzi
  for (let n = 0; n < R.n; n++) {
    const i = R.kol[n], b = B[i], szczyt = zuzycieSzczytowe(b, co), kl = klasaZuzycia(b), z = prad ? szczyt * pora[kl] : szczyt;
    out.zuzycie += z;
    if (b[pole] === Infinity) { b[co] = false; out.bez++; continue; }
    if (kot[i].c !== czesc) { czesc = kot[i].c; Q = C.get(czesc); }
    Q.zuzycie[kl] += szczyt;
    b[co] = !Q.brak && Q.zostalo >= z;
    if (b[co]) Q.zostalo -= z; else { out.bez++; Q.brak = true; }               // po pierwszym braku dalsze też są bez
  }
  if (R.mag.length) {
    out.zMagazynow = rozliczMagazyny(B, kot, R.mag, C, godzin);
    for (const i of R.mag) C.get(kot[i].c).energia += B[i].energia;
  }
  if (out.magazyn) for (const b of B) if (b && !b.zamkniety && !b.plac && magazynEnergii(b)) out.magazyn.energia += b.energia;
  return out;
}
