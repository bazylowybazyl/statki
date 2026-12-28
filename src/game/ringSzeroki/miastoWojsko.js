// MIASTO WOJSKOWE NA LĄDZIE RINGU: układ z ziarna (czysty, bez three i DOM). Wzór: rysunek przyjęty przez użytkownika 2026-12-27
// i docs/nowa-gra/KONTRAKT-miasta-ringu-2026-12-27.md. Metry od środka miasta: x wzdłuż obwodu ku portowi R01 (w prawo na planie), z w poprzek
// ringu (0 — górna krawędź, −150000 — dolna). Miasto stoi na lądzie, górą ku Ziemi. Pojedynczych domów tu nie ma: kwartał niesie obrys, rodzaj,
// wysokość i ziarno, a domy układa z niego `miastoKwartal.js`.
import { czysty, ilePrzeciec, krzywaPrzez, losy, poleWielokata, prostokatWielokata, skrot, srodekWielokata, utnij } from './miastoGeometria.js';

export const ZIARNO_WOJSKA = 20261227;
/** Światło między ścianami [m]. */
export const ALEJA = 3080, ULICA = 1000, ZAULEK = 300, PLAC_R = 2000;
export const TOR_Z = -75000, GORA_Z = -4500, DOL_Z = -146200;
/** Szybka kolej idzie tunelem pod całym miastem, portale stoją za brzegiem zabudowy. AGENT: profil toru w grze ma dziś portale miejskie przy ±25 km i czeka na wydłużenie
 *  (`scripts/ring-teren/profil-toru.mjs`); zjazd rozsunięty o 38 km mieści się w terenie bez zmiany nachylenia. */
export const PORTAL_X = 63000;
/** Granice pasów z rysunku [m]: kolumny (x) i rzędy (z) w osiach ulic. */
export const PASY = Object.freeze({ towar: -23250, ludzie: 23000, skraj: 57500, alejaDokow: 20000, ulica: 43250 });
/** Piętro tarasu: 5 warstw po 14 m, i jego głębokość [m]. */
export const TARAS_H = 70, TARAS_G = 150;

const km = (p) => krzywaPrzez(p.map(([a, b]) => [a * 1000, b * 1000]));
// Aleja główna idzie łagodnym S. Na górze wychodzi na kanał obok bramy stoczni, na dole w kosmos.
// W kole centrum idzie dokładnie przez środek placu.
const ALEJA_S = km([[-146.4, -9.6], [-132, -8.2], [-118, -5.4], [-104, -2.6], [-92, -.9], [-75, 0], [-58, 1], [-46, 3], [-33, 6.2], [-20, 9.6], [-4.4, 12.6]]), gladko = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const ALEJA_X = (z) => ALEJA_S(z) * gladko((Math.abs(z + 75000) - 10700) / 9500);
const TOWAR_X = km([[-146.4, -24.1], [-128, -22.4], [-107, -23.9], [-90, -23.3], [-75, -23.2], [-60, -23.4], [-43, -22.5], [-22, -24.2], [-4.4, -23]]);
const LUDZIE_X = km([[-146.4, 22.2], [-128, 23.9], [-107, 22.4], [-90, 23.1], [-75, 23.2], [-60, 22.9], [-43, 24.1], [-22, 22.6], [-4.4, 23.6]]);
const SKRAJ_L = km([[-146.4, -58.5], [-135, -60.5], [-122, -57], [-108, -54.6], [-95, -58.6], [-83, -61], [-75, -57], [-66, -60], [-54, -56], [-42, -54.2], [-30, -58.4], [-18, -60.6], [-4.4, -57.5]]);
const SKRAJ_P = km([[-146.4, 57], [-134, 60.4], [-121, 58.6], [-109, 54.4], [-97, 57.6], [-86, 60.8], [-75, 58], [-64, 61], [-53, 57], [-41, 54.8], [-29, 57.6], [-18, 60.8], [-4.4, 58.4]]);
const DOKI_G = km([[-62, -20.6], [-40, -19.4], [-20, -20.4], [0, -19.6], [20, -20.5], [42, -19.3], [62, -20.5]]);
const DOKI_D = km([[-62, -129.6], [-42, -130.6], [-20, -129.5], [0, -130.5], [22, -129.5], [42, -130.7], [62, -129.6]]);
const ULICA_G = km([[-62, -41.6], [-44, -44.2], [-23, -42.6], [0, -44.4], [23, -42.4], [43, -44.6], [62, -42.4]]);
const ULICA_D = km([[-62, -108.2], [-42, -105.8], [-23, -107.6], [0, -105.6], [23, -107.4], [44, -105.4], [62, -107.6]]);
export const OSIE = Object.freeze({ aleja: ALEJA_X, towar: TOWAR_X, ludzie: LUDZIE_X, skrajL: SKRAJ_L, skrajP: SKRAJ_P, dokiG: DOKI_G, dokiD: DOKI_D, ulicaG: ULICA_G, ulicaD: ULICA_D });

/** Koło centrum: pierścień kwartałów wokół placu, za nim ulica obwodowa. */
export const KOLO = Object.freeze({ wewnatrz: 2150, aleja1: 5450, zewnatrz: 9600, ulica: 10100 });

export const RODZAJE = Object.freeze({
  centrum: { nazwa: 'Centrum', grupa: 'os' }, dowodztwo: { nazwa: 'Dowództwo', grupa: 'os' }, biura: { nazwa: 'Biura', grupa: 'os' }, sklepy: { nazwa: 'Sklepy', grupa: 'os' },
  magazyny: { nazwa: 'Magazyny', grupa: 'towar' }, rozrzad: { nazwa: 'Stacja towarowa', grupa: 'towar' }, koszary: { nazwa: 'Koszary', grupa: 'towar' }, cwiczenia: { nazwa: 'Plac ćwiczeń', grupa: 'towar' },
  stocznia: { nazwa: 'Stocznia: części okrętów', grupa: 'towar' }, zaklady: { nazwa: 'Fabryki broni', grupa: 'towar' }, amunicja: { nazwa: 'Składy amunicji', grupa: 'towar' }, energia: { nazwa: 'Elektrownia', grupa: 'towar' },
  mieszkania: { nazwa: 'Mieszkania', grupa: 'ludzie' }, szkoly: { nazwa: 'Szkoły', grupa: 'ludzie' }, szpital: { nazwa: 'Szpital', grupa: 'ludzie' }, park: { nazwa: 'Park', grupa: 'zielen' }, jezioro: { nazwa: 'Park z jeziorem', grupa: 'zielen' },
  uslugi: { nazwa: 'Usługi portu', grupa: 'doki' }, sortownia: { nazwa: 'Sortownia', grupa: 'doki' }, terminal: { nazwa: 'Dworzec portowy', grupa: 'doki' }, pola: { nazwa: 'Pola i sady', grupa: 'zielen' }
});

/** Obrys komórki między czterema krzywymi: lewa i prawa x(z), górna i dolna z(x). Liczby po krzywych to połówki ulic. */
function komorka(L, wl, P, wp, G, wg, D, wd, krok = 1500) {
  // Ulica biegnąca skosem zajmuje w poprzek osi więcej niż jej szerokość.
  const od = (f, t, w) => { const k = (f(t + 50) - f(t - 50)) / 100; return f(t) + w * Math.sqrt(1 + k * k); };
  const p = [], naroze = (X, w, Z, h) => { let x = X((G(0) + D(0)) / 2), z = 0; for (let i = 0; i < 12; i++) { z = od(Z, x, h); x = od(X, z, w); } return [x, z]; };
  const lg = naroze(L, wl, G, -wg), ld = naroze(L, wl, D, wd), pd = naroze(P, -wp, D, wd), pg = naroze(P, -wp, G, -wg);
  const bok = (a, b, f) => { const n = Math.max(1, Math.round(Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) / krok)); for (let i = 0; i < n; i++) p.push(f(a, b, i / n)); };
  const pion = (X, w) => (a, b, t) => { const z = a[1] + (b[1] - a[1]) * t; return [od(X, z, w), z]; }, poziom = (Z, h) => (a, b, t) => { const x = a[0] + (b[0] - a[0]) * t; return [x, od(Z, x, h)]; };
  bok(lg, ld, pion(L, wl)); bok(ld, pd, poziom(D, wd)); bok(pd, pg, pion(P, -wp)); bok(pg, lg, poziom(G, -wg));
  return czysty(p, 5, .4);
}

/** Dzieli obrys na kwartały o polu ok. `cel` m², między nimi zaułki. Cięcie idzie w poprzek dłuższego boku i lekko skręca, żeby nie wyszła krata. */
function podziel(p, cel, los, out, skos = .07, poziom = 0, caly = null) {
  const o = prostokatWielokata(p), pole = poleWielokata(p); if (caly?.(p, pole)) { out.push(p); return; } if (pole < cel * 1.5 || poziom > 14 || !o) { if (pole > cel * .12) out.push(p); return; }
  for (let proba = 0; proba < 9; proba++) {
    const kat = o.kat + (los() - .5) * 2 * skos * (proba < 6 ? 1 : .2), nx = Math.cos(kat), nz = Math.sin(kat), t = (los() - .5) * .22 * o.dl * (proba < 6 ? 1 : 0) ;
    const ox = o.c[0] + nx * t, oz = o.c[1] + nz * t; if (ilePrzeciec(p, ox, oz, nx, nz) !== 2) continue;
    const a = utnij(p, ox, oz, nx, nz, ZAULEK / 2), b = utnij(p, ox, oz, -nx, -nz, ZAULEK / 2); if (a.length < 3 || b.length < 3) continue;
    podziel(a, cel, los, out, skos, poziom + 1, caly); podziel(b, cel, los, out, skos, poziom + 1, caly); return;
  }
  out.push(p);
}

/** Wycinek pierścienia centrum od kąta a do b (radiany, wzdłuż alei i ulic z odstępem w metrach). */
function wycinek(r0, r1, a, da, b, db, kat0 = 0) {
  const p = [], kr = .11, od = (r, f, d) => f + Math.asin(Math.min(.9, d / r));
  const a1 = od(r1, a, da), b1 = od(r1, b, -db), a0 = od(r0, a, da), b0 = od(r0, b, -db), n1 = Math.max(2, Math.ceil((b1 - a1) / kr)), n0 = Math.max(2, Math.ceil((b0 - a0) / kr));
  for (let i = 0; i <= n1; i++) { const f = a1 + (b1 - a1) * i / n1 + kat0; p.push([Math.cos(f) * r1, TOR_Z + Math.sin(f) * r1]); }
  for (let i = n0; i >= 0; i--) { const f = a0 + (b0 - a0) * i / n0 + kat0; p.push([Math.cos(f) * r0, TOR_Z + Math.sin(f) * r0]); }
  return p;
}

const fala = (x, z, a, b, c) => Math.sin(x / a + c) * Math.cos(z / b - c * 1.7) * .6 + Math.sin((x + z * .7) / (a * .53) + c * 2.3) * .4;
/** Najwyższa liczba tarasów w miejscu (x, z): rośnie od doków ku środkowi, przy alejach wyżej niż w głębi. */
export function wysokoscMiasta(x, z) {
  const r = Math.sqrt(x * x + (z - TOR_Z) ** 2) / 1000, al = Math.abs(x - ALEJA_X(z)) / 1000, dok = Math.min(Math.abs(z - DOKI_G(x)), Math.abs(z - DOKI_D(x))) / 1000;
  return 1.4 + 8.4 * Math.exp(-((r / 14.5) ** 2)) + 4.8 * Math.exp(-((al / 3.6) ** 2)) * (.6 + .4 * Math.exp(-((r / 40) ** 2))) + 1 * Math.exp(-((dok / 2.8) ** 2)) + .5 * fala(x, z, 5200, 6100, 1.3);
}

/** Gdzie po stronie ludzi rosną parki: > PROG — park, > PROG_J — park z jeziorem. Taki park nie dzieli się na kwartały, więc ma jedno duże jezioro. */
const poleParku = (blok, x, z) => blok === 'szkoly' ? fala(x, z, 6100, 4300, 3.1) + .20 : blok === 'mieszkania' ? fala(x, z, 7300, 5600, .9) - .24 : -1, PROG = .22, PROG_J = .36;

/** Rodzaj kwartału z jego miejsca. Brzegi dzielnic faluje `fala`, a decyzja zapada dla całego kwartału, więc osiedla nikt nie tnie w połowie. */
function rodzaj(blok, c, los) {
  const [x, z] = c, gora = z > TOR_Z, t = Math.abs(z - TOR_Z) / 1000 + 2.4 * fala(x, z, 4300, 5200, .4), bok = Math.abs(x) / 1000 + 2.2 * fala(x, z, 3900, 6100, 2.1), l = los();
  if (blok === 'magazyny') return Math.abs(x - TOWAR_X(z)) < 4200 && fala(x, z, 9000, 3100, .2) > -.15 ? 'rozrzad' : 'magazyny';
  if (blok === 'praca') {
    if (bok > 53.4) return t > 16 ? 'amunicja' : 'energia';
    if (t > (gora ? 14 : 13)) return gora ? 'stocznia' : 'zaklady';
    return t < 7.5 && bok > 35.5 && bok < 45.5 ? 'cwiczenia' : 'koszary';
  }
  const przyAlei = Math.abs(x - ALEJA_X(z)) < 4600;      // pierwszy rząd przy alei to zawsze ściana domów
  if (blok === 'biura') return l < .1 && !przyAlei ? 'park' : l < .26 ? 'sklepy' : 'biura';
  if (blok === 'sklepy') return l < .1 && !przyAlei ? 'park' : l < .3 ? 'biura' : 'sklepy';
  if (blok === 'centrum') return l < .07 && !przyAlei ? 'park' : l < .19 ? 'sklepy' : 'centrum';
  if (blok === 'szkoly' || blok === 'mieszkania') { const g = poleParku(blok, x, z); if (g > PROG) return g > PROG_J ? 'jezioro' : 'park'; if (blok === 'szkoly') return l < .1 ? 'szpital' : l < .74 ? 'szkoly' : 'mieszkania'; return l < .05 ? 'szkoly' : l < .065 ? 'szpital' : 'mieszkania'; }
  return blok;
}
const PIETER = { centrum: [3, 12, 0], dowodztwo: [8, 12, 1], biura: [2, 6, 0], sklepy: [1, 5, -.6], mieszkania: [1, 3, -.6], szkoly: [0, 1, -2], szpital: [1, 2, -1], koszary: [0, 1, -1.2], magazyny: [0, 1, -1.4], rozrzad: [0, 0, 0], stocznia: [0, 0, 0], zaklady: [0, 1, -1.4], uslugi: [1, 2, -.6], sortownia: [0, 1, -1], terminal: [1, 2, -.5] };
const CEL = { magazyny: 8.4e6, praca: 8.6e6, biura: 6.2e6, sklepy: 6.2e6, centrum: 6.0e6, szkoly: 7.2e6, mieszkania: 6.4e6 };

/** Pirsy jednego rzędu doków: prostokąty [x, z] środka, długość wzdłuż z i szerokość; `ku` = +1, gdy wylot jest u góry. Dolne wychodzą 4,6 km za krawędź,
 * tam stoją w Słońcu. Górne kończą się przed kadłubem portu. */
function doki(gora, ziarno) {
  const A = gora ? DOKI_G : DOKI_D, brzeg = gora ? GORA_Z : DOL_Z, zn = gora ? 1 : -1, wy = [], usta = ALEJA_X(gora ? -10000 : -140000);
  const rzad = (x0, x1, rodzajP, skok, szer, odsuniecie) => {
    const n = Math.max(1, Math.round((x1 - x0) / skok)), k = (x1 - x0) / n;
    for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * k, z0 = A(x) + zn * (ALEJA / 2 + odsuniecie), z1 = brzeg - (gora ? 400 : 4600) - (rodzajP === 'dworzec' ? zn * 1800 : 0); wy.push({ rodzaj: rodzajP, x, z: (z0 + z1) / 2, dl: Math.abs(z1 - z0), sz: szer, ku: zn, gora, ziarno: skrot(ziarno, i, rodzajP.length) }); }
  };
  const xT = TOWAR_X(brzeg), xL = LUDZIE_X(brzeg), u = ALEJA / 2 + 350;
  rzad(SKRAJ_L(brzeg) + 1200, xT - 700, 'przeladunek', 2650, 950, 3300);
  rzad(xT + 700, usta - u, 'okrety', 4650, 1100, 3900); rzad(usta + u, xL - 700, 'okrety', 4650, 1100, 3900);
  rzad(xL + 700, SKRAJ_P(brzeg) - 1200, 'dworzec', 3700, 1500, 5600);
  return wy;
}

/**
 * Całe miasto z ziarna. `grunt(x, z)` → wysokość terenu [m]; bez niej podstawy kwartałów leżą na zerze.
 * kwartaly: { id, blok, rodzaj, p — obrys na ziemi, c, tarasy, baza, ziarno }.
 */
export function miastoWojsko({ ziarno = ZIARNO_WOJSKA, grunt = null } = {}) {
  const kwartaly = [], bloki = [], A = ALEJA / 2, U = ULICA / 2, P = 150;
  const wstaw = (blok, p, staly = null) => {
    const c = srodekWielokata(p), id = kwartaly.length, z = skrot(ziarno, Math.round(c[0]), Math.round(c[1])), los = losy(z), r = staly ?? rodzaj(blok, c, los), q = PIETER[r];
    kwartaly.push({ id, blok, rodzaj: r, p, c, tarasy: q ? Math.max(q[0], Math.min(q[1], Math.round(wysokoscMiasta(c[0], c[1]) + q[2] + (los() - .5) * 1.1))) : 0, baza: 0, ziarno: z });
  };
  const blok = (id, p, cel, nazwa = null) => { bloki.push({ id, nazwa, p }); const los = losy(skrot(ziarno, bloki.length, 77)), out = [], c = cel ?? CEL[id], caly = (q, pole) => { if (pole > c * 5.5) return false; const [x, z] = srodekWielokata(q); return poleParku(id, x, z) > PROG_J && q.every((v) => poleParku(id, x + (v[0] - x) * .6, z + (v[1] - z) * .6) > PROG - .12); }; podziel(p, c, los, out, .07, 0, caly); for (const q of out) wstaw(id, q); };
  // Lewa kolumna ma jedną wielką dzielnicę pracy. Mieszkania po prawej dzieli ulica nad tunelem.
  const tor = () => TOR_Z;
  blok('magazyny', komorka(SKRAJ_L, 0, TOWAR_X, U, DOKI_G, A, ULICA_G, U)); blok('praca', komorka(SKRAJ_L, 0, TOWAR_X, U, ULICA_G, U, ULICA_D, U)); blok('magazyny', komorka(SKRAJ_L, 0, TOWAR_X, U, ULICA_D, U, DOKI_D, A));
  blok('szkoly', komorka(LUDZIE_X, U, SKRAJ_P, 0, DOKI_G, A, ULICA_G, U)); blok('mieszkania', komorka(LUDZIE_X, U, SKRAJ_P, 0, ULICA_G, U, tor, U)); blok('mieszkania', komorka(LUDZIE_X, U, SKRAJ_P, 0, tor, U, ULICA_D, U)); blok('szkoly', komorka(LUDZIE_X, U, SKRAJ_P, 0, ULICA_D, U, DOKI_D, A));
  // Kolumna środkowa: po obu stronach alei biura i sklepy, na dole zamienione stronami jak na rysunku.
  blok('biura', komorka(TOWAR_X, U, ALEJA_X, A, DOKI_G, A, ULICA_G, U)); blok('sklepy', komorka(ALEJA_X, A, LUDZIE_X, U, DOKI_G, A, ULICA_G, U));
  blok('sklepy', komorka(TOWAR_X, U, ALEJA_X, A, ULICA_D, U, DOKI_D, A)); blok('biura', komorka(ALEJA_X, A, LUDZIE_X, U, ULICA_D, U, DOKI_D, A));
  // Centrum: koło wokół placu i cztery ćwiartki. Górne i dolne sięgają od ulicy do koła, boczne zamykają się na ulicach kolejowych.
  const R = KOLO.ulica + U + 10, luk = (z) => { const d = R * R - (z - TOR_Z) ** 2; return d > 0 ? Math.sqrt(d) : 0; }, pas = 12800;
  for (const g of [1, -1]) {
    const ul = g > 0 ? ULICA_G : ULICA_D, gr = () => TOR_Z + g * pas, od = () => TOR_Z + g * U, K = (a, b, c, d, e, f, h, i) => g > 0 ? komorka(a, b, c, d, e, f, h, i, 160) : komorka(a, b, c, d, h, i, e, f, 160);
    blok('centrum', K(TOWAR_X, U, ALEJA_X, A, ul, U, gr, P)); blok('centrum', K(ALEJA_X, A, LUDZIE_X, U, ul, U, gr, P));
    blok('centrum', K(TOWAR_X, U, (z) => Math.min(ALEJA_X(z) - A, -luk(z)), 0, gr, P, od, 0)); blok('centrum', K((z) => Math.max(ALEJA_X(z) + A, luk(z)), 0, LUDZIE_X, U, gr, P, od, 0));
  }
  const pol = Math.PI / 2;
  for (let c = 0; c < 4; c++) {
    // Ćwiartka zaczyna się przy ulicy albo alei i kończy przy drugiej z nich.
    const a = c * pol, da = c % 2 ? A : U, db = c % 2 ? U : A, w0 = KOLO.wewnatrz, w1 = KOLO.aleja1 - P, z0 = KOLO.aleja1 + P, z1 = KOLO.zewnatrz, sr = a + pol * (.5 + (da - db) / 9000);
    wstaw('centrum', wycinek(w0, w1, a, da, sr, P), c === 0 || c === 3 ? 'dowodztwo' : 'centrum'); wstaw('centrum', wycinek(w0, w1, sr, P, a + pol, db), c === 0 ? 'dowodztwo' : 'centrum');
    const g = [a, a + pol * .27, a + pol * .5, a + pol * .73, a + pol]; for (let k = 0; k < 4; k++) wstaw('centrum', wycinek(z0, z1, g[k], k ? P : da, g[k + 1], k === 3 ? db : P), 'centrum');
  }
  // Zaplecze doków: między aleją przydokową a pirsami.
  const zaplecze = (gora) => {
    const zn = gora ? 1 : -1, D = gora ? DOKI_G : DOKI_D, usta = ALEJA_X, rz = (L, wl, Pr, wp, ile, rod) => { const Z = (x) => D(x) + zn * (A + ile), p = gora ? komorka(L, wl, Pr, wp, Z, 0, D, A) : komorka(L, wl, Pr, wp, D, A, Z, 0), los = losy(skrot(ziarno, ile, zn)), out = []; podziel(p, 5.6e6, los, out, .02); for (const q of out) wstaw('doki', q, rod); };
    rz(SKRAJ_L, 0, TOWAR_X, U, 3000, 'sortownia'); rz(TOWAR_X, U, usta, A, 3500, 'uslugi'); rz(usta, A, LUDZIE_X, U, 3500, 'uslugi'); rz(LUDZIE_X, U, SKRAJ_P, 0, 5200, 'terminal');
  };
  zaplecze(true); zaplecze(false);
  // Przedmieścia: za skrajem zostają pojedyncze kwartały, im dalej, tym rzadziej, między nimi pola i las.
  for (const [S, zn] of [[SKRAJ_L, -1], [SKRAJ_P, 1]]) for (const [G, D] of [[DOKI_G, tor], [tor, DOKI_D]]) {
    const K = (d) => (z) => S(z) + zn * d, p = zn > 0 ? komorka(K(ZAULEK), 0, K(9000), 0, G, 400, D, 400) : komorka(K(9000), 0, K(ZAULEK), 0, G, 400, D, 400), los = losy(skrot(ziarno, zn, G(0) | 0)), out = []; podziel(p, 5.2e6, los, out, .16);
    for (const q of out) { const c = srodekWielokata(q); if (Math.abs(c[1] - TOR_Z) < 5200 && q.some((v) => Math.abs(v[0]) > PORTAL_X - 1800)) continue; const dal = Math.abs(c[0] - S(c[1])) / 9000; if (los() < .92 - dal * 1.25) wstaw('skraj', q, los() < .3 ? 'park' : zn < 0 ? (los() < .5 ? 'magazyny' : 'mieszkania') : 'mieszkania'); else if (los() < .5) wstaw('skraj', q, 'pola'); }
  }
  for (const k of kwartaly) if (k.blok === 'skraj') k.tarasy = 0;
  // Podstawa zakrywa cały grunt pod kwartałem. Niski kwartał (park, tory) ma tylko 14 m cokołu, więc stoi wyżej niż najwyższy garb pod nim.
  if (grunt) for (const k of kwartaly) { let s = 0, m = -Infinity, n = 0; for (let i = 0; i < k.p.length; i += 2) for (const t of [1, .62, .25]) { const q = k.p[i], h = grunt(k.c[0] + (q[0] - k.c[0]) * t, k.c[1] + (q[1] - k.c[1]) * t); s += h; n++; m = Math.max(m, h); } k.baza = k.tarasy ? Math.max(s / n, m - 45) : m - 6; }
  return { ziarno, bloki, kwartaly, pirsy: [...doki(true, skrot(ziarno, 1)), ...doki(false, skrot(ziarno, 2))], wieze: wiezeMiasta(kwartaly, ziarno), drogi: drogiMiasta(), kolej: kolejMiasta() };
}

/** Wielkie wieże: przy placu najwyższe, dalej niższe. Każda stoi w środku swojego kwartału. rodzaj: korona, wiazka, soczewka, petla, brama, taras. */
function wiezeMiasta(kwartaly, ziarno) {
  const W = [], los = losy(skrot(ziarno, 901)), rodz = ['soczewka', 'wiazka', 'petla', 'taras', 'soczewka', 'wiazka'];
  // Osiem wież przy placu, po kątach od wschodu: dwie takie same nigdy nie stoją obok siebie.
  const przyPlacu = ['korona', 'soczewka', 'petla', 'wiazka', 'soczewka', 'wiazka', 'petla', 'soczewka'];
  // Dwie bramy nad aleją obejmują plac: okręt kapitalny wlatuje pod nimi do środka miasta.
  for (const g of [1, -1]) W.push({ rodzaj: 'brama', x: 0, z: TOR_Z + g * 3150, h: 2250, r: 1960, kat: 0, kwartal: -1 });
  const k = kwartaly.filter((q) => q.blok === 'centrum' && ['centrum', 'dowodztwo'].includes(q.rodzaj)).map((q) => ({ q, r: Math.sqrt(q.c[0] ** 2 + (q.c[1] - TOR_Z) ** 2) })).sort((a, b) => a.r - b.r);
  let n = 0; for (const { q, r } of k) {
    // Za kołem wieże szybko rzedną i nie ma ich dalej niż 17 km od placu.
    if (r > 17000 || (r > 9700 && los() > .62 * (1 - (r - 9700) / 8200))) continue;
    const kr = r < 5400, kat = Math.atan2(q.c[1] - TOR_Z, q.c[0]), rodzaj = kr ? przyPlacu[Math.floor((kat / Math.PI * 4 + 8) % 8)] : rodz[(n++ + (los() < .3 ? 1 : 0)) % rodz.length];
    const h = rodzaj === 'korona' ? 5000 : (620 + 2950 * Math.exp(-((r / 8200) ** 2))) * (.94 + .12 * los()) * (rodzaj === 'taras' ? .74 : 1);
    q.wieza = W.length; W.push({ rodzaj, x: q.c[0], z: q.c[1], h, r: Math.min(rodzaj === 'korona' ? 820 : 520, h * (rodzaj === 'taras' ? .32 : .17)), kat: kat + (los() - .5) * .5, kwartal: q.id });
  }
  return W;
}

const probki = (f, a, b, n, odwroc) => { const p = []; for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; p.push(odwroc ? [t, f(t)] : [f(t), t]); } return p; };
/** Osie alei i ulic: [{ klasa, sz — światło między ścianami, p }]. */
export function drogiMiasta() {
  const o = KOLO.ulica, kolo = []; for (let i = 0; i <= 96; i++) { const f = i / 96 * Math.PI * 2; kolo.push([Math.cos(f) * o, TOR_Z + Math.sin(f) * o]); }
  const D = (id, klasa, p) => ({ id, klasa, sz: klasa === 'aleja' ? ALEJA : ULICA, p });
  return [D('glowna', 'aleja', probki(ALEJA_X, GORA_Z, DOL_Z, 140)), D('dokiGorne', 'aleja', probki(DOKI_G, -60000, 60000, 90, true)), D('dokiDolne', 'aleja', probki(DOKI_D, -60000, 60000, 90, true)), D('gorna', 'ulica', probki(ULICA_G, -57000, 57000, 80, true)), D('dolna', 'ulica', probki(ULICA_D, -57000, 57000, 80, true)),
    D('towarowa', 'ulica', probki(TOWAR_X, GORA_Z - 1000, DOL_Z + 1000, 120)), D('cywilna', 'ulica', probki(LUDZIE_X, GORA_Z - 1000, DOL_Z + 1000, 120)), D('nadTunelem', 'ulica', [[-23000, TOR_Z], [-PLAC_R, TOR_Z]]), D('nadTunelem2', 'ulica', [[PLAC_R, TOR_Z], [57000, TOR_Z]]), D('obwodowa', 'ulica', kolo)];
}
/** Linie kolei na wiaduktach w osiach ulic i szybka kolej: tunel pod centrum, dalej otwarty wykop. */
export function kolejMiasta() {
  return [{ id: 'towarowa', p: probki(TOWAR_X, -9000, -141500, 120) }, { id: 'cywilna', p: probki(LUDZIE_X, -9000, -141500, 120) }, { id: 'szybka', p: [[-80000, TOR_Z], [80000, TOR_Z]], tunel: [-PORTAL_X, PORTAL_X] }];
}

/** Co jest w miejscu (x, z): 'plac', 'aleja', 'ulica', 'kwartał' (z numerem) albo null. Do planu, mapy gruntu i zapytań gry. */
export function miejsceMiasta(M, x, z) {
  if (x * x + (z - TOR_Z) ** 2 < KOLO.wewnatrz ** 2) return { co: 'plac' };
  const k = kratka(M).szukaj(x, z); if (k) return { co: 'kwartal', k };
  if (x < SKRAJ_L(z) - 500 || x > SKRAJ_P(z) + 500 || z > GORA_Z || z < DOL_Z) return null;
  if (Math.abs(x - ALEJA_X(z)) < ALEJA / 2 || Math.abs(z - DOKI_G(x)) < ALEJA / 2 || Math.abs(z - DOKI_D(x)) < ALEJA / 2) return { co: 'aleja' };
  if (z > DOKI_G(x) || z < DOKI_D(x)) return { co: 'doki' };
  return { co: Math.min(Math.abs(z - ULICA_G(x)), Math.abs(z - ULICA_D(x)), Math.abs(x - TOWAR_X(z)), Math.abs(x - LUDZIE_X(z)), x > -23000 ? Math.abs(z - TOR_Z) : 1e9) < ULICA / 2 ? 'ulica' : 'zaulek' };
}
const KRATKI = new WeakMap(), BOK = 2000;
function kratka(M) {
  if (KRATKI.has(M)) return KRATKI.get(M); const m = new Map();
  for (const k of M.kwartaly) { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, z] of k.p) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } for (let i = Math.floor(a / BOK); i <= Math.floor(b / BOK); i++) for (let j = Math.floor(c / BOK); j <= Math.floor(d / BOK); j++) { const q = i * 4096 + j; if (!m.has(q)) m.set(q, []); m.get(q).push(k); } }
  const o = { szukaj(x, z) { for (const k of m.get(Math.floor(x / BOK) * 4096 + Math.floor(z / BOK)) ?? []) { let w = false; const p = k.p; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) w = !w; if (w) return k; } return null; } };
  KRATKI.set(M, o); return o;
}
