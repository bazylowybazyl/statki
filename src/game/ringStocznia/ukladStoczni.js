// ============================================================
// STOCZNIA ORBITALNA PRZY RINGU ZIEMI — UKŁAD Z PROSTYCH KLOCKÓW (próba układu, 2026-12-14). Moduł CZYSTY: bez three,
// DOM i okna — ta sama lista brył ma później posłużyć kolizjom 3D w rdzeniu (`src/okrety-szkielet/`), więc wejście to
// same liczby (środek ringu, promień krawędzi ścian, zajęte łuki, punkty do ominięcia), a wyjście — lista brył.
//
// CZTERY UKŁADY (przełącznik w grze F2, `src/gra/stocznia/stanStoczni.js`):
// A — „hale przy ringu” (pierwsza wersja). Wzór: koncept „trójwarstwowy” wybrany przez użytkownika
//   (`.tmp/ring-koncepty/out/01-nastroj-luk.png`; jego słowa: „ruch puszczony na dole, wyżej przemysł, od razu z przemysłem
//   hale/hangary za polem siłowym”). Przekrój od ringu na zewnątrz (v — oś promieniowa, v = 0 na krawędzi ścian ringu;
//   z — wysokość, z = 0 płaszczyzna gry):
//   1. RZĄD HAL (v 0 … `hala.glebokosc`): hangar na komórkę, wlot zwrócony na zewnątrz, środek wlotu na z = 0, pole siłowe
//      (emiter niebieski, ramka czerwona); płyta podejścia przed wlotem ze światłami (czyta się z góry).
//   2. TARAS PRZEMYSŁU: masywny blok z pokładem tuż pod płaszczyzną gry; w nim suche doki otwarte od góry — na zmianę
//      (a) POCHYLNIA „dziobem w kosmos” (okręt prostopadle do ringu w szczelinie między dwoma ramionami, bez dna) i
//      (b) DOK WZDŁUŻ RINGU (okręt równolegle do ściany w niecce); nad dokami portale skrzynkowe (grube belki);
//      przy zewnętrznej krawędzi wąska droga serwisowa.
//   3. WĄWÓZ RUCHU (głęboko pod płaszczyzną gry, otwarty od góry i na końcach): dno, kręgosłup z rurami, pasy ruchu ze
//      świecącymi znacznikami, mostki na poziomie tarasu co kilka komórek, klocki-zastępniki statków (ruch po łuku —
//      obraz liczy go w shaderze z czasu; tylko znacznik „tu będzie ruch”).
//   4. ŚCIANA ZEWNĘTRZNA: niski rząd zamykający wąwóz, kilka brył maszynowni. Wieża kontroli ruchu nad rzędem hal.
// A2 — jak A, ale PRZEMYSŁ OBNIŻONY (uwaga użytkownika po oblocie A, 2026-12-14: „chyba że obniżysz przemysł, żeby można
//   było nad nim przelecieć”): wszystko na tarasie kończy się ≥ ~150 j. pod spodem Atlasa na z = 0 (wierzchy ≤ −340 j.),
//   dno wąwozu niżej (ruch zostaje najniższą warstwą), ściana zewnętrzna i mostki pod płaszczyzną lotu; wloty hal bez
//   zmian (środek na z = 0), płyta podejścia podniesiona do progu. Do każdego wlotu leci się z kosmosu prosto na z = 0.
// B — „bastiony z polami na zewnątrz” (uwaga użytkownika: „te z polami siłowymi powinny być na zewnątrz jako gameplay.
//   Na pewno nie wszędzie pola siłowe — żeby w środku też trzeba było lecieć, np. zdać surowce. […] warstwa obronna —
//   raczej na tym budynku z polami siłowymi. Może on być trapezowy, szeroki, nie nieskończony”). Od ringu w kosmos:
//   1. PAS PRZEMYSŁU obniżony jak w A2: przy ścianie ringu zamknięte bryły zakładów (jedyne nad płaszczyzną lotu, do
//      +400 j.), doki i pochylnie pod niskimi portalami, BEZ pól siłowych; dwa NABRZEŻA DOSTAW bez pola (pirs z wierzchem
//      tuż pod płaszczyzną lotu, bursztynowe światła) — „skup surowców” przy hucie i „przeładunek” przy magazynie.
//   2. WĄWÓZ RUCHU na samym dole, mostki pod płaszczyzną lotu.
//   3. BASTIONY: skończone budowle o rzucie TRAPEZU (długa podstawa od wąwozu, krótka od kosmosu, boki skośne `bastion.kat`
//      od kierunku promieniowego), szersze niż głębokie; wloty hangarów z polem siłowym na ścianie zewnętrznej i po jednym na
//      każdym boku skośnym (środek na z = 0, płyta podejścia ze światłami); dach nad płaszczyzną lotu, na nim WARSTWA
//      OBRONNA — zastępniki wież (podstawa + dwie lufy) wzdłuż krawędzi zewnętrznej i na narożach boków (lufy w kosmos
//      i na bramy, nigdy nad wnętrze) i radar.
//   4. BRAMY między bastionami (i przy końcach łuku — między bastionem a głowicą): gardziel ≥ 4 × szerokość Atlasa na
//      z = 0, światła na krawędziach; z kosmosu do wnętrza nad wąwozem i przemysłem.
// Wszystko to zamknięte bryły wyrastające z pokładów i ścian — bez nóg i kratownic (uwaga użytkownika).
//
// C — jedna megastacja z trzema bramami i sześcioma dokami. Własny układ w megastacja.js.
//
// SKALA z okrętu gracza (Atlas — `ATLAS`, zmierzony z `assets/statki-szkielet/atlas/atlas-plyty.glb`). Łuk = N komórek
// (prostych, obróconych po łuku); komórka ma kąt Δθ = szerokość / promień czoła hal, bryły dalej od ringu są szersze (ten
// sam kąt), więc rzędy nie mają szpar. Bastiony B stoją wzdłuż łuku na promieniu wąwozu, każdy prosty.
//
// WSPÓŁRZĘDNE: wyjście w SCENIE Core3D (X wschód, Y północ, Z w górę — `src/gra/uklad.js`), liczby duże (double).
// Kąty `zajete` i `theta*` — w układzie LOKALNYM ringu (jak `haloPortSites`, przed obrotem grupy): kąt sceny = θ + obrot.
// Bryła: { x, y, z (środek), sx, sy, sz (POŁOWY wymiarów), yaw (obrót wokół Z: lokalna oś x bryły — w komórkach kierunek
// rosnącego kąta), rola, kolizja, komorka } + dla rzutu TRAPEZU: ksztalt 'trapez', zwezenie k, przesuniecie p — rzut
// w osiach bryły: krawędź lokalnego −y ma pół szerokości sx i środek −p/2, krawędź +y pół szerokości k·sx i środek +p/2
// (boki proste między nimi; k = 1, p ≠ 0 — równoległobok). Narożniki rzutu w scenie: `planBryly(b)`.
// Ruchome: { R (promień toru), theta0, span (łuk toru, scena), omega (rad/s, znak = kierunek), faza (rad), z, a (przesunięcie
// wzdłuż toru), sx, sy, sz, rola, komorka: -1 }; położenie: θ(t) = theta0 + mod(faza + omega·t, span).
// ============================================================

import { zbudujMegastacje, wymiaryMegastacji } from './megastacja.js';
import { rozwiniecie21 } from './dzielnice21.js';
import { lukBramy21, WLOT_21 } from './bramy21.js';
import { punktOrbity21, nocneDoki21 } from './orbita21.js';

/** Atlas (okręt gracza) — wymiary płyt z GLB [j.]: długość (oś dziobu), szerokość, wysokość. */
export const ATLAS = Object.freeze({ L: 1698, W: 594, H: 376 });

/** Układy stoczni (wartości przełącznika w grze → wariant układu). */
export const WARIANTY_STOCZNI = Object.freeze(['A', 'A2', 'B', 'C']);

/**
 * Wymiary stoczni wyprowadzone z Atlasa (wartości końcowe — raporty sesji 2026-12-14). Wszystko w j. świata.
 * Gdzie wzór z zadania: wlot ≥ 3 W × 3 H, hala ≥ 1,4 L, dok 1,3 L × 3 W, taras 2–2,5 L, wąwóz ≥ 2 600 i ≥ 1,5 L, dno 0,5–0,7 L.
 * `wariant` 'A2' / 'B' — przemysł obniżony (wierzchy na tarasie ≤ `limitPrzemyslu`), dno wąwozu niżej.
 */
export function wymiaryStoczni(A = ATLAS, wariant = 'A') {
  if (wariant === 'C') return wymiaryMegastacji(A);
  const r = (v, q = 50) => Math.ceil(v / q) * q;
  const niski = wariant === 'A2' || wariant === 'B';
  const wlotS = r(3.4 * A.W, 100);                     // 2 100 — szerokość wlotu hali
  const wlotH = r(3.2 * A.H, 100);                     // 1 300 — wysokość wlotu (środek na z = 0)
  const dokL = r(1.3 * A.L, 100);                      // 2 300 — długość doku
  const dokS = r(3 * A.W, 100);                        // 1 800 — szerokość doku
  const komorka = Math.max(wlotS + 2 * 250, dokL + 2 * 150, dokS + 2 * 400);   // 2 600 — szerokość komórki na czole hal
  // wierzch pokładu tarasu: A −440 (okręt na z = 0 ma zapas ~250); A2 / B −800 — portal nad dokiem kończy się ≤ −340
  const poklad = niski ? -800 : -(r(A.H / 2 + 250, 10));
  const hala = { glebokosc: r(1.45 * A.L, 100), wlotS, wlotH, dol: -wlotH / 2, gora: wlotH / 2, dach: wlotH / 2 + 300, spod: -wlotH / 2 - 250, sciana: 250, tyl: 220 };
  const plyta = 700;                                   // płyta podejścia (promieniowo) przed wlotem
  const strefaDoku = r(Math.max(dokL, dokS) + 2 * 160, 100);   // 2 700 — pas doków (z miejscem na stopy portali)
  const droga = 500;
  const taras = plyta + strefaDoku + droga;            // ≈ 2,3 L
  const wawozS = Math.max(2600, r(1.55 * A.L, 100));   // ≥ 2 600 i ≥ 1,5 L
  // wierzch dna wąwozu: A ≈ −1 100 (0,65 L); A2 / B — 700 j. pod pokładem przemysłu (ruch zostaje najniższą warstwą)
  const dno = niski ? poklad - 700 : -r(0.65 * A.L, 50);
  const spod = dno - 200;                              // spód bloku tarasu i dna wąwozu
  const kregoslup = 500;
  const sciana = 600;                                  // ściana zewnętrzna (promieniowo)
  const scianaGora = poklad + 120;                     // niski rząd (poniżej płaszczyzny gry)
  // okręt w doku: wierzch równo z pokładem, spód na klockach stępki nad dnem niecki
  const okretSpod = poklad - 20 - A.H;
  const dnoDoku = okretSpod - 60;
  // portal: belka nad okrętem w doku (nadbudowa sięga pokład + 70); A — belka nad Atlasem na z = 0
  const portal = { noga: 280, belka: 280, dolBelki: niski ? poklad + 150 : r(A.H / 2 + 330, 10), goraBelki: 0 };
  portal.goraBelki = portal.dolBelki + 280;
  // A2 / B: wierzchy przemysłu (portale, okręty, bryły na tarasie) — ≥ ~150 j. pod spodem Atlasa na z = 0
  const limitPrzemyslu = niski ? -340 : Infinity;
  const M = { A, wariant, niski, wlotS, wlotH, dokL, dokS, komorka, poklad, hala, plyta, strefaDoku, droga, taras, wawozS, dno, spod, kregoslup, sciana, scianaGora, okretSpod, dnoDoku, portal, limitPrzemyslu };
  if (wariant === 'B') {
    // pas przemysłu B: zakłady przy ringu, przedpole, doki / nabrzeża, droga; bastiony za wąwozem
    M.zaklady = { glebokosc: 1600, maxGora: 400 };
    M.przedpole = 300;
    M.nabrzeze = { dlugosc: 2600, szerokosc: 900, gora: -(r(A.H / 2 + 140, 10)) };   // wierzch ≈ −330: Atlas staje nad nim
    // bastion: rzut trapezu; wloty 1 900 (≥ 3 W) — bok skośny mieści wlot z ościeżami, ściana zewnętrzna jeden wlot
    const kat = 30 * Math.PI / 180;
    M.bastion = { glebokosc: 2600, kat, sciana: 300, wlotS: r(3.2 * A.W, 100), dol: hala.dol, gora: hala.gora, dach: 800, glowica: 600 };
    M.brama = { gardziel: Math.max(r(4.5 * A.W, 100), 2400) };       // 2 700 — najwęższe miejsce bramy (≥ 4 W)
  }
  return M;
}

/** Ziarno losowości detali (maszyny na dachach, ruch) — układ powtarzalny. */
const ZIARNO = 0x5f0c7a;
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const zawin = (a) => ((a % TAU) + TAU) % TAU;
// Lot wzdłuż kanału bez skręcania. Odległość prostej od środka dobieramy tak,
// by maksymalny błąd promienia na końcach i w środku był jednakowy.
export function przelotWCien(srodek, slonce, promienCiala, rKanalu, zwrot = 1) {
  const dx = srodek.x - slonce.x, dy = srodek.y - slonce.y;
  const d = Math.hypot(dx, dy);
  // Szerokość półcienia zależy od średnicy Słońca i odległości do
  // punktu styczności. Przy małej skali układu potrzeba dłuższego najazdu.
  const polcien = (slonce.R || 0) * rKanalu / Math.sqrt(d * d - promienCiala ** 2);
  const pol = Math.min(Math.max(10500, 1.16 * polcien), rKanalu * .22, Math.sqrt(3200 * rKanalu));
  const r = rKanalu - pol * pol / (4 * rKanalu);
  // W trójkącie Słońce–środek globu–Atlas oba kąty przy końcach
  // wspólnej stycznej sumują się do odchylenia od osi cienia.
  const alfa = Math.atan2(dy, dx) - zwrot * (Math.asin(promienCiala / r)
    + Math.asin(promienCiala / d));
  const c = Math.cos(alfa), s = Math.sin(alfa);
  return { x: srodek.x + r * c + zwrot * pol * s, y: srodek.y + r * s - zwrot * pol * c,
    z: 0, kurs: alfa + zwrot * Math.PI / 2, dlugosc: 2 * pol };
}

/** Różnica kątów b − a w (−π, π]. */
const roznica = (a, b) => { let d = zawin(b - a); if (d > Math.PI) d -= TAU; return d; };

/**
 * Wolne okno łuku: od kąta `thetaStart` (lokalny ringu) w kierunku `kierunek` (+1 / −1) do pierwszego zajętego łuku.
 * zajete — [{ theta, pol }] (środek i POŁOWA łuku, rad), margines — rad dokładany do każdego zajętego łuku.
 * Zwraca { od, do } (od — kąt początku, do — kąt końca, w kierunku `kierunek`; mogą wyjść poza [0, 2π)) albo null.
 */
export function wolneOkno(thetaStart, kierunek, zajete, margines) {
  const k = kierunek < 0 ? -1 : 1;
  // początek: jeśli thetaStart leży w zajętym łuku — wyjście z niego w kierunku k
  let od = thetaStart;
  for (let iter = 0; iter < 8; iter++) {
    let przesun = 0;
    for (const z of zajete) {
      const d = roznica(z.theta, od) * k;            // położenie `od` względem środka zajętego (w kierunku k)
      const pol = z.pol + margines;
      if (d > -pol && d < pol) przesun = Math.max(przesun, pol - d);
    }
    if (przesun <= 0) break;
    od += k * (przesun + 1e-9);
  }
  // koniec: najbliższy zajęty łuk przed nami
  let dal = Infinity;
  for (const z of zajete) {
    const d = roznica(od, z.theta) * k;              // jak daleko (w kierunku k) do środka zajętego
    const pol = z.pol + margines;
    const pocz = (d < 0 ? d + TAU : d) - pol;
    if (pocz >= 0 && pocz < dal) dal = pocz;
  }
  if (!Number.isFinite(dal) || dal <= 0) return null;
  return { od, do: od + k * dal };
}

/**
 * Układ stoczni. Wejście:
 *   srodek { x, y } — środek ringu w scenie; obrot — kąt sceny = kąt lokalny + obrot (Ziemia: 0); rim — promień krawędzi
 *   ścian ringu (v = 0); zajete [{ theta, pol, nazwa? }] — łuki lokalne nie do ruszenia (hale K-7, zatoki, tranzyty — połowa
 *   łuku w rad); omin [{ x, y, r }] — punkty sceny z promieniem (okręty na starcie), których żadna bryła nie może objąć;
 *   thetaStart — kąt lokalny, od którego szukamy okna (start gracza); kierunek — +1 / −1 (w stronę rosnącego / malejącego
 *   kąta); margines [j.] — odstęp od zajętych łuków i omijanych punktów; maxKomorek; A — wymiary okrętu gracza;
 *   wariant — 'A' | 'A2' | 'B' | 'C' (`WARIANTY_STOCZNI`).
 * Wyjście: { wariant, wymiary, komorki [{ i, theta (scena), typDoku 'pochylnia' | 'wzdluz' | 'huta' | 'magazyn', okret,
 *   wieza }], bryly [], ruchome [], luk { od, do, dTheta, srodek (kąty sceny), dlugosc [j. na czole hal] }, poczatek { x, y }
 *   (początek danych obrazu), punkty (miejsca dla narzędzi i testów: wloty z korytarzem dolotu, doki, wąwóz, B — bramy,
 *   nabrzeża, bastiony), okno (wolne okno, kąty lokalne), przekroj (promieniowe granice warstw) }.
 */
export function ukladStoczni({ srodek, obrot = 0, rim, zajete = [], porty = [], tranzyty = [], katAurelii, omin = [], thetaStart = Math.PI, kierunek = 1,
  margines = 600, maxKomorek = 12, A = ATLAS, wariant = 'A', slonce, promienCiala, orbita } = {}) {
  if (!srodek || !Number.isFinite(rim)) throw new Error('ukladStoczni: brak środka ringu albo promienia');
  if (!WARIANTY_STOCZNI.includes(wariant)) throw new Error(`ukladStoczni: nieznany wariant ${wariant}`);
  const M = wymiaryStoczni(A, wariant);
  const k = kierunek < 0 ? -1 : 1;
  const Rzew = wariant === 'C' ? rim + M.szerokosc + 1000 : wariant === 'B'
    ? rim + M.zaklady.glebokosc + M.przedpole + M.strefaDoku + M.droga + M.wawozS + M.bastion.glebokosc + M.plyta
    : rim + M.hala.glebokosc + M.taras + M.wawozS + M.sciana;
  const marg = margines / rim;
  // punkty do ominięcia (okręty na starcie) w pasie stoczni = dodatkowe zajęte łuki (okno zaczyna się za graczem,
  // kończy przed kolejnym okrętem albo zajętym łukiem ringu)
  const cx = srodek.x, cy = srodek.y;
  const wszystkie = zajete.map((z) => ({ theta: z.theta, pol: z.pol }));
  for (const p of omin) {
    const dx = p.x - cx, dy = p.y - cy, rp = Math.sqrt(dx * dx + dy * dy);
    if (rp + p.r < rim - 50 || rp - p.r > Rzew + 50) continue;      // poza pasem stoczni
    wszystkie.push({ theta: zawin(Math.atan2(dy, dx) - obrot), pol: p.r / Math.max(rim, rp - p.r) });
  }
  const okno0 = wolneOkno(thetaStart, k, wszystkie, marg);
  if (!okno0) return pusty(M);
  const od = okno0.od;
  const dl = (okno0.do - od) * k;
  if (wariant === 'C') {
    // Budynek jest prosty. Rezerwujemy łuk na całą bryłę, nie przycinamy hali do wolnego miejsca.
    const span = 2 * Math.atan2(M.polowaObrysu, rim);
    if (dl < span || maxKomorek < 6) return pusty(M);
    const th = obrot + od + k * span / 2;
    const luk = { od: od + obrot, do: od + obrot + k * span, dTheta: span / 6, srodek: th,
      dlugosc: span * rim, kierunek: k, Rczolo: rim, Rzew };
    const u = zbudujMegastacje(M, srodek, rim, luk, { od, do: okno0.do, odOkna: od }, porty, tranzyty, orbita);
    const { start, startWzdluz, srodek: centrum } = u.punkty;
    const podejscia = { C03: start, C01: startWzdluz,
      C02: { x: 2 * centrum.x - startWzdluz.x, y: 2 * centrum.y - startWzdluz.y, z: 0, kurs: startWzdluz.kurs + Math.PI } };
    // Widok na miasto od strony R01. Atlas nad osią kanału, kurs po cięciwie na środek C01.
    const rKanalu = rim + u.droga.przekroj.os;
    const katMiasta = startWzdluz.kurs + (orbita ? 14900 / rKanalu : .296);
    if (slonce && promienCiala > 0) podejscia.CIEN = przelotWCien(srodek, slonce, promienCiala, rKanalu, orbita ? -1 : 1);
    const x = srodek.x - rKanalu * Math.sin(katMiasta), y = srodek.y + rKanalu * Math.cos(katMiasta);
    const cel = u.punkty.bramy[0];
    podejscia.MIASTO = { x, y, z: 0, kurs: Math.atan2(cel.y - y, cel.x - x) };
    // Przy dzielnicy dziennej lecimy stycznie, między galeriami a brzegiem kanału.
    if (Number.isFinite(katAurelii)) {
      const r = rim + 2900;
      podejscia.AURELIA = { x: srodek.x + r * Math.cos(katAurelii), y: srodek.y + r * Math.sin(katAurelii),
        z: 920, kurs: katAurelii - Math.PI / 2 };
    }
    for (const p of u.punkty.porty) {
      // Po prawej stronie kadłuba R01 jest druga pochylnia. W pozostałych portach tor jest centralny.
      const x = p.id === 'R01' ? 3110 : 0, y = 14300, c = Math.cos(p.kurs), s = Math.sin(p.kurs);
      function lokalnie(a, b, kurs) {
        return { x: p.x + a * c - b * s, y: p.y + a * s + b * c, z: 0, kurs };
      }
      podejscia[p.id] = lokalnie(x, y, p.kurs - Math.PI / 2);
      if (p.id === 'R01') {
        podejscia.D01 = lokalnie(x, 8250, p.kurs - Math.PI / 2);
        // Cięciwa dobierana tak, by odchylenie w środku i na obu końcach było równe.
        const pol = Math.min(8500, .28 * rKanalu);
        const b = (Math.sqrt(rKanalu * rKanalu - pol * pol) - rKanalu) / 2 - 2060;
        podejscia.KANAL = lokalnie(-pol, b, p.kurs);
        // Widok z burty, bliżej miasta niż środkowy pas. Na stałym kursie
        // po 14 km jesteśmy znowu w tej samej odległości od nabrzeża.
        const bok = Math.min(7070, pol);
        const promien = rKanalu - 760;
        podejscia.NABRZEZE = lokalnie(-bok, Math.sqrt(promien * promien - bok * bok) - rKanalu - 2060, p.kurs);
        // Prosty lot nad łukiem od pochylni D01 do otwartego nabrzeża za tunelem.
        // Połowa strzałki do wewnątrz daje taki sam zapas przy krańcach i w środku.
        const kat = 9850 / rKanalu, odcinek = 7400;
        const tor = (rKanalu + Math.sqrt(rKanalu ** 2 - odcinek ** 2)) / 2;
        podejscia.TUNEL = lokalnie(tor * Math.sin(kat) - odcinek * Math.cos(kat),
          tor * Math.cos(kat) + odcinek * Math.sin(kat) - rKanalu - 2060, p.kurs - kat);
      }
    }
    if (orbita) {
      // Na kursie po cięciwie błąd poprzeczny maleje z ok. 250 m do 2 m na 10 km.
      const pkt = (s, bok, z) => punktOrbity21(srodek, orbita, s, bok, z);
      // Lokalne +Y prowadzi w kosmos. Środek przejścia pozostaje wolny.
      const promieniowo=(s,bok)=>{
        const p=pkt(s,bok,WLOT_21.osAtlasa);
        p.kurs-=Math.PI/2;
        return p;
      };
      const g1=lukBramy21(orbita,0);
      podejscia.BRAMA=promieniowo(g1,17820);
      podejscia.SLUZA=promieniowo(g1,8950);
      podejscia.TRANSFER=pkt(g1-4290,-61,-108);
      podejscia.DZIELNICA = pkt(-6100,-6630,1290);
      podejscia.OGRODY = pkt(24600,-510,18);
      podejscia.PANORAMA = pkt(23160,-1150,2040);
      podejscia.AUTOSTRADA = pkt(31830,-15307,678);
      podejscia.ULICE = pkt(32350,-7120,680);
      podejscia.KORONA = pkt(-2360,-14440,9230);
      podejscia.BULWAR = pkt(-3140,-10927,9410);
      podejscia.LOGGIA = pkt(-3100,-10823,9340);
      podejscia.DWORZEC = pkt(32610,-17403,678);
      podejscia.ALEJA = podejscia.DWORZEC;
      if (slonce && promienCiala>0) {
        const noc = Math.atan2(slonce.y-srodek.y,slonce.x-srodek.x)+Math.PI;
        const s = (orbita.kat-noc)*orbita.r;
        const pochylnia = nocneDoki21(orbita,s);
        podejscia.WLOTNOC=promieniowo(pochylnia+3*orbita.krok,16270);
        podejscia.REDA=promieniowo(pochylnia+3*orbita.krok,17140);
        podejscia.NOC = pkt(pochylnia-850,0,-410);
        podejscia.STANOWISKO = pkt(pochylnia,-824,-236);
        // Ten sam plan nabrzeża co w Ogrodach, w rzeczywistym cieniu planety.
        const { okres } = rozwiniecie21(orbita);
        const ogrodNoca = Math.round((s-24600)/okres)*okres+24600;
        podejscia.WIECZOR = pkt(ogrodNoca,-510,18);
        podejscia.DEPTAK = pkt(ogrodNoca+38,-510,18);
        podejscia.CENTRUM = pkt(ogrodNoca+7310,-15480,724);
      }
      podejscia.ORBITA = pkt(-14600, 21700, 15300);
      podejscia.AURELIA = pkt(-7400, -4250, 830);
      // z tunelem pod miastem A nad tym miejscem wisi szyna rampy portu: okręt czeka niżej, 77 m pod nią i ponad kilometr nad dnem kanału
      podejscia.PRZELADUNEK = pkt(orbita.przeladunek, 0, orbita.tunelA ? -1450 : -1140);
      podejscia.MAGISTRALA = pkt(-8200, 0, -350);
      podejscia.MAGISTRALA.kurs -= 32000 / orbita.r;
      u.punkty.zatoka = pkt(orbita.przeladunek, -1360, -1190);
    }
    u.punkty.podejscia = podejscia;
    return u;
  }
  const Rczolo = rim + M.hala.glebokosc;
  const dTheta = M.komorka / Rczolo;
  const n = Math.max(0, Math.min(maxKomorek, Math.floor(dl / dTheta + 1e-9)));
  if (n === 0) return pusty(M);
  const los = mulberry32(ZIARNO);
  const bryly = [], ruchome = [], komorki = [];
  const punkty = { wloty: [], doki: [], wawoz: [], mosty: [], bramy: [], nabrzeza: [], bastiony: [], przemysl: [] };

  // ------------------------------------------------------------------------------- pomocnicy komórki (prosta, obrócona)
  let c = null;                                     // bieżąca komórka: { th (scena), co, si }
  const ustawKomorke = (thScena) => { c = { th: thScena, co: Math.cos(thScena), si: Math.sin(thScena) }; };
  /** Punkt sceny z (a wzdłuż, v promieniowo od krawędzi ścian). */
  const punkt = (a, v) => {
    const r = rim + v;
    return { x: cx + r * c.co - a * c.si, y: cy + r * c.si + a * c.co };
  };
  /** Szerokość komórki (wzdłuż ringu) na promieniu krawędzi ścian + v (ten sam kąt Δθ). */
  const szer = (v) => dTheta * (rim + v);
  /**
   * Bryła w komórce: a0..a1 wzdłuż, v0..v1 promieniowo, z0..z1 w pionie.
   * `kolizja` — false dla emiterów i znaczników (bez kolizji 3D w przyszłości).
   */
  const box = (a0, a1, v0, v1, z0, z1, rola, kolizja = true, iKom = -1) => {
    const p = punkt((a0 + a1) / 2, (v0 + v1) / 2);
    bryly.push({ x: p.x, y: p.y, z: (z0 + z1) / 2, sx: Math.abs(a1 - a0) / 2, sy: Math.abs(v1 - v0) / 2, sz: Math.abs(z1 - z0) / 2,
      yaw: c.th + Math.PI / 2, rola, kolizja, komorka: iKom });
  };

  const H = M.hala, P = M.portal, zp = M.poklad, zs = M.spod;
  const thOd = od + obrot;                           // kąt sceny początku łuku
  const iWiezy = Math.floor(n / 2);

  /** Dok w komórce i (pas vDoku … vDokuK): pochylnia albo niecka wzdłuż ringu, okręt w budowie, portale. */
  const dok = (i, typDoku, okret, vDoku, vDokuK) => {
    const aL = -szer(vDokuK) / 2, aP = szer(vDokuK) / 2;
    const vSr = (vDoku + vDokuK) / 2;
    const zOk = M.okretSpod, A_ = A;
    if (typDoku === 'pochylnia') {
      // (a) okręt prostopadle do ringu, dziobem w kosmos, w szczelinie bez dna między dwoma ramionami
      const ps = M.dokS / 2, v0 = vSr - M.dokL / 2, v1 = vSr + M.dokL / 2;
      box(aL, -ps, vDoku, vDokuK, zs, zp, 'poklad', true, i);                                       // ramię lewe
      box(ps, aP, vDoku, vDokuK, zs, zp, 'poklad', true, i);                                        // ramię prawe
      box(-ps, ps, vDoku, v0, zs, zp, 'poklad', true, i);                                           // nasada (od hal)
      box(-ps, ps, v1, vDokuK, zs, zp, 'poklad', true, i);                                          // próg od drogi
      box(-ps - 30, -ps, v0, v1, zp, zp + 20, 'pasy', false, i);
      box(ps, ps + 30, v0, v1, zp, zp + 20, 'pasy', false, i);
      if (okret) {
        box(-A_.W / 2, A_.W / 2, vSr - A_.L / 2, vSr + A_.L / 2 - 260, zOk, zOk + A_.H, 'okret', true, i);
        box(-A_.W * 0.32, A_.W * 0.32, vSr + A_.L / 2 - 260, vSr + A_.L / 2, zOk + 40, zOk + A_.H * 0.7, 'okret', true, i);   // dziób
        box(-A_.W * 0.3, A_.W * 0.3, vSr - A_.L / 2 + 120, vSr - A_.L / 2 + 520, zOk + A_.H, zOk + A_.H + 90, 'okretNadbudowa', true, i);
      }
      // ramiona kołyski: masywne dźwigary od krawędzi szczeliny do burty (trzy z każdej strony)
      for (let q = 0; q < 3; q++) {
        const vq = vSr - A_.L * 0.3 + q * A_.L * 0.3;
        for (const s of [-1, 1]) box(s * ps, s * (A_.W / 2 + (okret ? 0 : 120)), vq - 90, vq + 90, zOk + 60, zOk + 260, 'ramie', true, i);
      }
      // dwa portale w poprzek szczeliny (belka wzdłuż ringu), nogi na ramionach
      for (const f of [0.27, 0.73]) {
        const vq = v0 + (v1 - v0) * f, x = ps + 30 + P.noga / 2;
        for (const s of [-1, 1]) box(s * x - P.noga / 2, s * x + P.noga / 2, vq - P.noga / 2, vq + P.noga / 2, zp, P.goraBelki, 'portal', true, i);
        box(-x - P.noga / 2, x + P.noga / 2, vq - P.belka / 2, vq + P.belka / 2, P.dolBelki, P.goraBelki, 'portal', true, i);
      }
    } else {
      // (b) okręt wzdłuż ringu w niecce z dnem
      const pa = M.dokL / 2, pv0 = vSr - M.dokS / 2, pv1 = vSr + M.dokS / 2;
      box(aL, -pa, vDoku, vDokuK, zs, zp, 'poklad', true, i);
      box(pa, aP, vDoku, vDokuK, zs, zp, 'poklad', true, i);
      box(-pa, pa, vDoku, pv0, zs, zp, 'poklad', true, i);
      box(-pa, pa, pv1, vDokuK, zs, zp, 'poklad', true, i);
      box(-pa, pa, pv0, pv1, zs, M.dnoDoku, 'dnoDoku', true, i);
      box(-pa, pa, pv0 - 30, pv0, zp, zp + 20, 'pasy', false, i);
      box(-pa, pa, pv1, pv1 + 30, zp, zp + 20, 'pasy', false, i);
      for (let q = 0; q < 4; q++) {                                                                 // klocki stępki
        const aq = -pa + 350 + q * (M.dokL - 700) / 3;
        box(aq - 70, aq + 70, vSr - 140, vSr + 140, M.dnoDoku, zOk, 'ramie', true, i);
      }
      if (okret) {
        box(-A_.L / 2, A_.L / 2 - 260, vSr - A_.W / 2, vSr + A_.W / 2, zOk, zOk + A_.H, 'okret', true, i);
        box(A_.L / 2 - 260, A_.L / 2, vSr - A_.W * 0.32, vSr + A_.W * 0.32, zOk + 40, zOk + A_.H * 0.7, 'okret', true, i);
        box(-A_.L / 2 + 120, -A_.L / 2 + 520, vSr - A_.W * 0.3, vSr + A_.W * 0.3, zOk + A_.H, zOk + A_.H + 90, 'okretNadbudowa', true, i);
      }
      // dwa portale w poprzek niecki (belka promieniowo), nogi na pokładzie przed i za niecką — przy KOŃCACH niecki:
      // belka promieniowa zasłania w kamerze zablokowanej (z południa, 40°) pas pod sobą i ~0,8 × wysokość belki dalej na
      // północ, a tu ring biegnie prawie północ–południe — portal w środku niecki chował Atlasa wiszącego nad dokiem
      // (zrzut `03c` przebiegu 2026-12-14)
      for (const f of [-1, 1]) {
        const aq = f * (M.dokL / 2 - P.belka / 2), n0 = pv0 - 20 - P.noga / 2, n1 = pv1 + 20 + P.noga / 2;
        for (const vq of [n0, n1]) box(aq - P.noga / 2, aq + P.noga / 2, vq - P.noga / 2, vq + P.noga / 2, zp, P.goraBelki, 'portal', true, i);
        box(aq - P.belka / 2, aq + P.belka / 2, n0 - P.noga / 2, n1 + P.noga / 2, P.dolBelki, P.goraBelki, 'portal', true, i);
      }
    }
    punkty.doki.push({ i, typ: typDoku, okret, ...punkt(0, vSr), z: 0 });
  };

  /** Droga serwisowa przy zewnętrznej krawędzi pasa przemysłu (vDrogi … vTarasu) — blok kończy się ścianą wąwozu. */
  const droga = (i, vDrogi, vTarasu) => {
    const Wt = szer(vTarasu) / 2;
    box(-Wt, Wt, vDrogi, vTarasu, zs, zp, 'poklad', true, i);
    box(-Wt, Wt, vDrogi + 80, vTarasu - 80, zp, zp + 10, 'droga', true, i);
    for (let q = 0; q < 5; q++) {
      const aq = -Wt + (q + 0.5) * (2 * Wt) / 5;
      box(aq - 110, aq + 110, (vDrogi + vTarasu) / 2 - 14, (vDrogi + vTarasu) / 2 + 14, zp + 10, zp + 16, 'znakDrogi', false, i);
    }
  };

  /** Wąwóz w komórce: dno, kręgosłup z rurami, znaczniki pasów, mostek (co druga komórka), punkt dla narzędzi. */
  const wawoz = (i, vTarasu, vWawozuK) => {
    const vKreg = vTarasu + M.wawozS / 2;
    box(-szer(vWawozuK) / 2, szer(vWawozuK) / 2, vTarasu, vWawozuK, zs, M.dno, 'dnoWawozu', true, i);
    const Wk = szer(vKreg) / 2, kp = M.kregoslup / 2;
    box(-Wk, Wk, vKreg - kp, vKreg + kp, M.dno, M.dno + 240, 'kregoslup', true, i);
    for (const [dv, h] of [[-150, 120], [0, 150], [150, 120]]) box(-Wk, Wk, vKreg + dv - h / 2, vKreg + dv + h / 2, M.dno + 240, M.dno + 240 + h, 'rura', true, i);
    // pasy: dwa po każdej stronie kręgosłupa — linie znaczników (kreski) na granicach pasów
    const pasS = (M.wawozS - M.kregoslup) / 2;
    const linie = [vTarasu + 120, vTarasu + pasS / 2, vKreg - kp - 60, vKreg + kp + 60, vWawozuK - pasS / 2, vWawozuK - 120];
    for (const vl of linie) {
      const Wl = szer(vl) / 2, nK = Math.max(4, Math.round(2 * Wl / 420));
      for (let q = 0; q < nK; q++) {
        const aq = -Wl + (q + 0.5) * 2 * Wl / nK;
        box(aq - 85, aq + 85, vl - 16, vl + 16, M.dno, M.dno + 14, 'znakPasa', false, i);
      }
    }
    if (i % 2 === 1 && i < n - 1) {
      // mostek na poziomie pokładu nad wąwozem — na granicy z następną komórką
      const am = k * szer(vKreg) / 2;
      box(am - 190, am + 190, vTarasu - 60, vWawozuK + 60, zp - 220, zp, 'most', true, i);
      punkty.mosty.push({ i, ...punkt(am, vKreg), z: zp });
    }
    punkty.wawoz.push({ i, ...punkt(0, vKreg - kp - pasS / 2), z: M.dno + 60 + A.H / 2, kreg: punkt(0, vKreg) });
  };

  /** Zastępniki statków w wąwozie (tylko obraz): tory po łuku na promieniach pasów, ruch z uniformu czasu w shaderze. */
  const ruch = (vTarasu, vWawozuK) => {
    const span = n * dTheta;
    const theta0 = k > 0 ? thOd : thOd - span;
    const pasS = (M.wawozS - M.kregoslup) / 2;
    const tory = [
      { v: vTarasu + pasS * 0.27, kier: 1 }, { v: vTarasu + pasS * 0.73, kier: 1 },
      { v: vWawozuK - pasS * 0.73, kier: -1 }, { v: vWawozuK - pasS * 0.27, kier: -1 }
    ];
    const nRuch = 14;
    for (let q = 0; q < nRuch; q++) {
      const t = tory[q % tory.length];
      const R = rim + t.v;
      const duzy = los() < 0.35;
      const dl = duzy ? 420 + los() * 160 : 220 + los() * 120, sz = duzy ? 170 : 110, wys = duzy ? 120 : 80;
      const v = (130 + los() * 150) * t.kier;        // j/s wzdłuż toru
      const faza = los() * span;
      const z = M.dno + 50 + wys / 2;
      ruchome.push({ R, theta0, span, omega: v / R, faza, z, a: 0, sx: dl / 2, sy: sz / 2, sz: wys / 2, rola: 'ruch', komorka: -1 });
      // światło napędu za rufą (ten sam tor i faza, przesunięte wstecz wzdłuż toru)
      const tyl = -Math.sign(v) * (dl / 2 + 22);
      ruchome.push({ R, theta0, span, omega: v / R, faza, z, a: tyl, sx: 22, sy: sz * 0.32, sz: wys * 0.3, rola: 'ruchSwiatlo', komorka: -1 });
    }
  };

  let przekroj = null;
  if (wariant === 'B') {
    przekroj = ukladB();
  } else {
    // ================================================================================ A i A2 — hale przy ringu
    const vHal = H.glebokosc, vPlyty = vHal + M.plyta, vDoku = vPlyty, vDokuK = vPlyty + M.strefaDoku, vDrogi = vDokuK;
    const vTarasu = vHal + M.taras, vWawozuK = vTarasu + M.wawozS, vZew = vWawozuK + M.sciana;
    const vKreg = vTarasu + M.wawozS / 2;
    // płyta podejścia: A — płyta na pokładzie; A2 — blok podniesiony do progu wlotu (pokład jest 150 j. niżej)
    const zPl = M.niski ? H.dol : zp + 18;
    for (let i = 0; i < n; i++) {
      const thScena = thOd + k * (i + 0.5) * dTheta;
      ustawKomorke(thScena);
      const typDoku = i % 2 === 0 ? 'pochylnia' : 'wzdluz';
      const okret = i % 3 !== 2;                     // co trzeci dok pusty
      komorki.push({ i, theta: thScena, typDoku, okret, wieza: i === iWiezy });
      const Wh = szer(vHal) / 2;                     // pół szerokości na czole hal
      const Wz = szer(vZew) / 2;

      // ---------------------------------------------------------------- 1. HALA (hangar): tył, boki, dach, podłoga, wlot
      const sb = (Wh * 2 - H.wlotS) / 2;             // grubość boku (pół filara między wlotami)
      box(-Wh, Wh, 0, H.tyl, H.spod, H.dach, 'hala', true, i);                                      // ściana tylna przy ringu
      box(-Wh, -Wh + sb, H.tyl, vHal, H.spod, H.dach, 'hala', true, i);                            // boki (filary)
      box(Wh - sb, Wh, H.tyl, vHal, H.spod, H.dach, 'hala', true, i);
      box(-Wh + sb, Wh - sb, H.tyl, vHal, H.gora, H.dach, 'dach', true, i);                        // dach nad wlotem
      box(-Wh + sb, Wh - sb, H.tyl, vHal, H.spod, H.dol, 'podloga', true, i);                      // podłoga hali (próg wlotu)
      // wlot: ramka czerwona (góra, boki), emiter niebieski nad wlotem, pole siłowe tuż za ramką
      const aw = H.wlotS / 2;
      box(-aw, aw, vHal - 70, vHal, H.gora - 45, H.gora, 'ramka', false, i);
      box(-aw, -aw + 45, vHal - 70, vHal, H.dol, H.gora, 'ramka', false, i);
      box(aw - 45, aw, vHal - 70, vHal, H.dol, H.gora, 'ramka', false, i);
      box(-aw + 120, aw - 120, vHal - 20, vHal + 40, H.gora + 40, H.gora + 110, 'emiter', false, i);
      box(-aw + 45, aw - 45, vHal - 190, vHal - 170, H.dol, H.gora - 45, 'pole', false, i);
      // światła stropu wewnątrz hali (widać przez pole) — dwa rzędy
      for (let q = 0; q < 4; q++) {
        const vq = H.tyl + 300 + q * (vHal - H.tyl - 700) / 3;
        for (const s of [-1, 1]) box(s * aw * 0.45 - 60, s * aw * 0.45 + 60, vq - 60, vq + 60, H.gora - 25, H.gora, 'swiatloHali', false, i);
      }
      // dach: maszynownie i wywietrzniki (powtarzalne losowanie)
      const nM = 2 + Math.floor(los() * 2);
      for (let q = 0; q < nM; q++) {
        const w = 350 + los() * 500, d = 350 + los() * 700, h = 120 + los() * 260;
        const a = (los() * 2 - 1) * (Wh - sb - w / 2 - 60), v = H.tyl + 150 + d / 2 + los() * Math.max(0, vHal - H.tyl - 450 - d);
        if (i === iWiezy && Math.abs(a) < 900) continue;   // miejsce na wieżę
        box(a - w / 2, a + w / 2, v - d / 2, v + d / 2, H.dach, H.dach + h, 'maszyny', true, i);
      }
      // korytarz dolotu (narzędzia i testy): z kosmosu prosto do wlotu na z = 0
      punkty.wloty.push({ i, ...punkt(0, vHal + 900), z: 0, kurs: thScena + Math.PI, wnetrze: punkt(0, vHal * 0.5),
        typ: 'hala', korytarz: { od: punkt(0, vHal + 60), do: punkt(0, vZew + 2500), szer: H.wlotS - 90 } });

      // ---------------------------------------------------------------- 2. TARAS: płyta podejścia, dok, droga
      box(-szer(vPlyty) / 2, szer(vPlyty) / 2, vHal, vPlyty, zs, zp, 'poklad', true, i);            // pokład przed wlotem
      box(-aw, aw, vHal, vPlyty - 40, M.niski ? zp : zp, zPl, 'plyta', true, i);                     // płyta podejścia
      box(-aw - 40, -aw, vHal, vPlyty - 40, zp, zPl + 4, 'pasy', false, i);                         // żółte krawędzie płyty
      box(aw, aw + 40, vHal, vPlyty - 40, zp, zPl + 4, 'pasy', false, i);
      for (let q = 0; q < 6; q++) {                                                                 // dwa rzędy świateł podejścia
        const vq = vHal + 70 + q * (M.plyta - 160) / 5;
        for (const s of [-1, 1]) box(s * (aw - 90) - 35, s * (aw - 90) + 35, vq - 35, vq + 35, zPl, zPl + 22, 'swiatlo', false, i);
      }
      for (let q = 0; q < 7; q++) {                                                                 // próg płyty (poprzecznie)
        const aq = -aw + 150 + q * (H.wlotS - 300) / 6;
        box(aq - 50, aq + 50, vPlyty - 120, vPlyty - 60, zPl, zPl + 22, 'swiatloProg', false, i);
      }
      dok(i, typDoku, okret, vDoku, vDokuK);
      droga(i, vDrogi, vTarasu);

      // ---------------------------------------------------------------- 3. WĄWÓZ
      wawoz(i, vTarasu, vWawozuK);

      // ---------------------------------------------------------------- 4. ŚCIANA ZEWNĘTRZNA i maszynownie
      box(-Wz, Wz, vWawozuK, vZew, zs, M.scianaGora, 'scianaZew', true, i);
      if (i % 3 === 1) {
        const w = 800 + los() * 500;
        // A2: maszynownia pod płaszczyzną lotu (wierzch ≤ limitu przemysłu)
        const h = M.niski ? 200 + los() * 130 : 500 + los() * 300;
        box(-w / 2, w / 2, vWawozuK + 40, vZew - 40, M.scianaGora, M.scianaGora + h, 'maszynownia', true, i);
      }

      // ---------------------------------------------------------------- wieża kontroli ruchu (schodkowa) nad rzędem hal
      if (i === iWiezy) {
        const vc = vHal * 0.5;
        const pieter = [[1500, 1300, 600], [1100, 950, 550], [760, 650, 450], [460, 400, 350]];
        let z0 = H.dach;
        for (const [w, d, h] of pieter) {
          box(-w / 2, w / 2, vc - d / 2, vc + d / 2, z0, z0 + h, 'wieza', true, i);
          box(-w / 2 - 12, w / 2 + 12, vc - d / 2 - 12, vc + d / 2 + 12, z0 + h * 0.55, z0 + h * 0.55 + 50, 'okna', false, i);
          z0 += h;
        }
        box(-50, 50, vc - 50, vc + 50, z0, z0 + 260, 'wieza', true, i);
        box(-70, 70, vc - 70, vc + 70, z0 + 260, z0 + 320, 'swiatlo', false, i);
      }
    }
    ruch(vTarasu, vWawozuK);
    przekroj = { vHal, vPlyty, vDoku, vDokuK, vTarasu, vWawozuK, vZew, vKreg };
  }

  // ================================================================================== B — bastiony z polami na zewnątrz
  function ukladB() {
    const Z = M.zaklady, NB = M.nabrzeze, Bs = M.bastion, G = M.brama.gardziel;
    const vFab = Z.glebokosc, vDoku = vFab + M.przedpole, vDokuK = vDoku + M.strefaDoku, vDrogi = vDokuK;
    const vTarasu = vDrogi + M.droga, vWawozuK = vTarasu + M.wawozS, vKreg = vTarasu + M.wawozS / 2;
    const vB0 = vWawozuK, vB1 = vB0 + Bs.glebokosc;
    // typy komórek pasa przemysłu: nabrzeże „skup surowców” przy hucie i „przeładunek” przy magazynie, reszta — doki
    const iHuta = Math.min(1, n - 1), iMag = Math.max(iHuta + 2, n - 3);
    for (let i = 0; i < n; i++) {
      const thScena = thOd + k * (i + 0.5) * dTheta;
      ustawKomorke(thScena);
      const typDoku = i === iHuta ? 'huta' : i === iMag ? 'magazyn' : (i % 2 === 0 ? 'pochylnia' : 'wzdluz');
      const okret = typDoku !== 'huta' && typDoku !== 'magazyn' && i % 3 !== 2;
      komorki.push({ i, theta: thScena, typDoku, okret, wieza: false });
      const Wf = szer(vFab) / 2;
      // ---------------------------------------------------------------- 1a. ZAKŁADY przy ścianie ringu (do +400 j.)
      if (typDoku === 'huta') {
        box(-Wf, Wf, 0, vFab, zs, 250, 'huta', true, i);
        for (const a of [-0.45, 0.2]) box(a * Wf - 160, a * Wf + 160, vFab * 0.3 - 160, vFab * 0.3 + 160, 250, Z.maxGora, 'huta', true, i);   // kominy (ucięte na +400)
        box(-Wf * 0.8, Wf * 0.8, vFab - 120, vFab, -500, -260, 'swiatloPirsu', false, i);                                                  // listwa nad nabrzeżem
      } else if (typDoku === 'magazyn') {
        box(-Wf, Wf, 0, vFab, zs, 150, 'magazyn', true, i);
        for (let q = 0; q < 4; q++) { const a = -Wf + (q + 0.5) * 2 * Wf / 4; box(a - 260, a + 260, 200, vFab - 200, 150, 230, 'maszyny', true, i); }
        box(-Wf * 0.8, Wf * 0.8, vFab - 120, vFab, -500, -260, 'swiatloPirsu', false, i);
      } else {
        // dwa zakłady obok siebie, różne głębokości i wysokości (losowanie powtarzalne), bez szpar między nimi
        const podz = (los() * 0.3 + 0.35) * 2 * Wf - Wf;
        for (const [a0, a1] of [[-Wf, podz], [podz, Wf]]) {
          const d = vFab - los() * 500, g = -100 + los() * 500;                     // wierzch od −100 do +400
          box(a0, a1, 0, d, zs, g, 'fabryka', true, i);
          if (g < Z.maxGora - 120) { const w = 300 + los() * 300; const a = (a0 + a1) / 2; box(a - w / 2, a + w / 2, d * 0.3, d * 0.3 + 400, g, Math.min(Z.maxGora, g + 80 + los() * 100), 'maszyny', true, i); }
          if (d < vFab) box(a0, a1, d, vFab, zs, zp, 'poklad', true, i);         // pokład przed płytszym zakładem
        }
      }
      // ---------------------------------------------------------------- 1b. przedpole i pas doków / nabrzeże
      box(-szer(vDoku) / 2, szer(vDoku) / 2, vFab, vDoku, zs, zp, 'poklad', true, i);
      if (typDoku === 'huta' || typDoku === 'magazyn') {
        // NABRZEŻE DOSTAW bez pola siłowego: pirs od zakładu w stronę wąwozu, wierzch tuż pod płaszczyzną lotu
        const pw = NB.szerokosc / 2, v0 = vFab, v1 = vFab + NB.dlugosc, aL = -szer(vDokuK) / 2, aP = szer(vDokuK) / 2;
        box(aL, -pw, vDoku, vDokuK, zs, zp, 'poklad', true, i);
        box(pw, aP, vDoku, vDokuK, zs, zp, 'poklad', true, i);
        box(-pw, pw, v1, vDokuK, zs, zp, 'poklad', true, i);
        box(-pw, pw, v0, v1, zs, NB.gora, 'pirs', true, i);
        // bursztynowe światła wzdłuż obu krawędzi i na czole pirsu; pachołki
        const nS = Math.round(NB.dlugosc / 300);
        for (let q = 0; q < nS; q++) {
          const vq = v0 + 150 + q * (NB.dlugosc - 300) / (nS - 1);
          for (const s of [-1, 1]) box(s * (pw - 45) - 35, s * (pw - 45) + 35, vq - 35, vq + 35, NB.gora, NB.gora + 25, 'swiatloPirsu', false, i);
        }
        for (let q = 0; q < 4; q++) { const aq = -pw + 150 + q * (NB.szerokosc - 300) / 3; box(aq - 40, aq + 40, v1 - 90, v1 - 20, NB.gora, NB.gora + 25, 'swiatloPirsu', false, i); }
        for (const s of [-1, 1]) for (const f of [0.3, 0.7]) { const vq = v0 + f * NB.dlugosc; box(s * (pw - 120) - 40, s * (pw - 120) + 40, vq - 40, vq + 40, NB.gora, NB.gora + 60, 'pacholek', true, i); }
        const pp = punkt(0, v0 + NB.dlugosc * 0.55);
        punkty.nabrzeza.push({ i, typ: typDoku === 'huta' ? 'skup surowców (huta)' : 'przeładunek (magazyn)', ...pp, z: 0, kurs: thScena + Math.PI,
          wierzch: NB.gora, korytarz: { od: punkt(0, v1 - 200), do: punkt(0, vB0 - 100), szer: A.W + 200 } });
      } else {
        dok(i, typDoku, okret, vDoku, vDokuK);
      }
      droga(i, vDrogi, vTarasu);
      punkty.przemysl.push({ i, ...punkt(0, (vDoku + vDokuK) / 2), z: 0 });
      // ---------------------------------------------------------------- 2. WĄWÓZ i niska ściana pod bramami / bastionami
      wawoz(i, vTarasu, vWawozuK);
      const Wz = szer(vB0 + 300) / 2;
      box(-Wz, Wz, vWawozuK, vB0 + 300, zs, M.scianaGora, 'scianaZew', true, i);
    }
    ruch(vTarasu, vWawozuK);

    // ---------------------------------------------------------------- 3. BASTIONY i BRAMY wzdłuż łuku (promień vB0)
    const Rb = rim + vB0, Ltot = n * dTheta * Rb, tanA = Math.tan(Bs.kat), cosA = Math.cos(Bs.kat);
    const Win = (Ltot - 2 * Bs.glowica - 3 * G) / 2;   // dolna (długa) podstawa
    const Wout = Win - 2 * Bs.glebokosc * tanA;          // górna (krótka) podstawa
    Bs.podstawaDluga = Win; Bs.podstawaKrotka = Wout;
    const t = Bs.sciana, tw = t / cosA, iw = Bs.wlotS, Db = Bs.glebokosc;
    const hw = (y) => Win / 2 - y * tanA;               // pół szerokości bastionu na wysokości y (0 — od wąwozu)
    // rama bastionu: o — środek długiej podstawy (scena), tx / rx — kierunek wzdłuż łuku i na zewnątrz
    let ram = null;
    const naRame = (th) => { ram = { th, tx: -Math.sin(th), ty: Math.cos(th), rx: Math.cos(th), ry: Math.sin(th), ox: cx + Rb * Math.cos(th), oy: cy + Rb * Math.sin(th) }; };
    const wR = (x, y) => ({ x: ram.ox + x * ram.tx + y * ram.rx, y: ram.oy + x * ram.ty + y * ram.ry });
    /** Czworobok w ramie: przy y0 x ∈ [x0a, x0b], przy y1 x ∈ [x1a, x1b] (boki proste) — bryła o rzucie trapezu. */
    const quad = (y0, y1, x0a, x0b, x1a, x1b, z0, z1, rola, kol = true) => {
      // lokalna oś +y bryły (yaw = th + π/2) = −r̂ ramy: krawędź −y bryły leży przy y1 (zewnętrznej)
      const hw1 = (x1b - x1a) / 2, hw0 = (x0b - x0a) / 2, c1 = (x1a + x1b) / 2, c0 = (x0a + x0b) / 2;
      const p = wR((c0 + c1) / 2, (y0 + y1) / 2);
      bryly.push({ x: p.x, y: p.y, z: (z0 + z1) / 2, sx: hw1, sy: (y1 - y0) / 2, sz: (z1 - z0) / 2, yaw: ram.th + Math.PI / 2,
        ksztalt: 'trapez', zwezenie: hw0 / hw1, przesuniecie: c0 - c1, rola, kolizja: kol, komorka: -1 });
    };
    /**
     * Bryła w ramie obróconej: F = { x, y (punkt ramy), psi (kierunek osi b w ramie: (cos ψ, sin ψ); oś a = (sin ψ, −cos ψ)) }.
     * Rama (x = styczna, y = na zewnątrz) jest lustrzana względem sceny (styczna = promień obrócony o +90°), więc oś a ma
     * w scenie kąt θ + π − ψ (= yaw bryły; lokalne +y bryły = −b — bryła symetryczna, rozmiary się nie zmieniają).
     */
    const boxF = (F, a0, a1, b0, b1, z0, z1, rola, kol = true) => {
      const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, s = Math.sin(F.psi), co = Math.cos(F.psi);
      const p = wR(F.x + am * s + bm * co, F.y - am * co + bm * s);
      bryly.push({ x: p.x, y: p.y, z: (z0 + z1) / 2, sx: Math.abs(a1 - a0) / 2, sy: Math.abs(b1 - b0) / 2, sz: Math.abs(z1 - z0) / 2,
        yaw: ram.th + Math.PI - F.psi, rola, kolizja: kol, komorka: -1 });
    };
    const pktF = (F, a, b) => wR(F.x + a * Math.sin(F.psi) + b * Math.cos(F.psi), F.y - a * Math.cos(F.psi) + b * Math.sin(F.psi));
    /** Wlot hangaru w ścianie (F na licu zewnętrznym ściany, b na zewnątrz): ramka, emiter, pole, światła, płyta podejścia. */
    const wlot = (F, typ) => {
      const aw = iw / 2;
      boxF(F, -aw, aw, -70, 0, Bs.gora - 45, Bs.gora, 'ramka', false);
      boxF(F, -aw, -aw + 45, -70, 0, Bs.dol, Bs.gora, 'ramka', false);
      boxF(F, aw - 45, aw, -70, 0, Bs.dol, Bs.gora, 'ramka', false);
      boxF(F, -aw + 120, aw - 120, -20, 40, Bs.gora + 40, Bs.gora + 110, 'emiter', false);
      boxF(F, -aw + 45, aw - 45, -t / 2 - 10, -t / 2 + 10, Bs.dol, Bs.gora - 45, 'pole', false);
      for (let q = 0; q < 3; q++) for (const s of [-1, 1]) { const bq = -t - 300 - q * 450; boxF(F, s * aw * 0.45 - 60, s * aw * 0.45 + 60, bq - 60, bq + 60, Bs.gora - 25, Bs.gora, 'swiatloHali', false); }
      // płyta podejścia (wysunięta przed wlot, wierzch na progu) ze światłami — czytelna z góry
      const pl = M.plyta;
      boxF(F, -aw, aw, 0, pl, Bs.dol - 250, Bs.dol, 'plyta');
      for (const s of [-1, 1]) boxF(F, s * aw - (s > 0 ? 40 : 0), s * aw + (s < 0 ? 40 : 0), 0, pl, Bs.dol - 250, Bs.dol + 4, 'pasy', false);
      for (let q = 0; q < 6; q++) { const bq = 70 + q * (pl - 160) / 5; for (const s of [-1, 1]) boxF(F, s * (aw - 90) - 35, s * (aw - 90) + 35, bq - 35, bq + 35, Bs.dol, Bs.dol + 22, 'swiatlo', false); }
      for (let q = 0; q < 7; q++) { const aq = -aw + 150 + q * (iw - 300) / 6; boxF(F, aq - 50, aq + 50, pl - 120, pl - 60, Bs.dol, Bs.dol + 22, 'swiatloProg', false); }
      const przed = pktF(F, 0, pl + A.L / 2 + 250), kursX = Math.cos(F.psi), kursY = Math.sin(F.psi);
      // kurs do wlotu (scena): kierunek −b
      const bx = kursX * ram.tx + kursY * ram.rx, by = kursX * ram.ty + kursY * ram.ry;
      punkty.wloty.push({ i: punkty.bastiony.length, typ, ...przed, z: 0, kurs: Math.atan2(-by, -bx), wnetrze: pktF(F, 0, -t - 700),
        korytarz: { od: pktF(F, 0, 60), do: pktF(F, 0, 4500), szer: iw - 90 } });
    };
    /** Wieża obronna (zastępnik): podstawa, głowica, dwie lufy wzdłuż b (kierunek psi w ramie). */
    const wiezaObrony = (x, y, psi) => {
      const F = { x, y, psi }, z = Bs.dach;
      boxF(F, -160, 160, -160, 160, z, z + 120, 'dzialo');
      boxF(F, -115, 115, -130, 150, z + 120, z + 215, 'dzialo');
      for (const s of [-1, 1]) boxF(F, s * 62 - 20, s * 62 + 20, 150, 620, z + 150, z + 190, 'lufa');
    };

    let s = 0;                                         // długość łuku od początku (na promieniu Rb)
    const thS = (sq) => thOd + k * sq / Rb;
    const glowica = (sq) => {
      naRame(thS(sq));
      const g = Bs.glowica / 2;
      quad(0, 1800, -g, g, -g, g, zs, 300, 'bastion');
      for (const zq of [-300, 0, 300]) for (const sgn of [-1, 1]) {
        // światła krawędzi bramy na obu licach głowicy (od strony bram)
        boxF({ x: sgn * (g + 1), y: 300, psi: sgn > 0 ? 0 : Math.PI }, -60, 60, 0, 40, zq - 60, zq + 60, 'swiatloBramy', false);
      }
    };
    const brama = (sq0) => {
      // brama: od sq0 do sq0 + G (najwęższe miejsce na promieniu Rb); światła progu na niskiej ścianie
      naRame(thS(sq0 + G / 2));
      const nS = 6;
      for (let q = 0; q < nS; q++) { const xq = -G / 2 + 200 + q * (G - 400) / (nS - 1); boxF({ x: xq, y: 150, psi: Math.PI / 2 }, -60, 60, -60, 60, M.scianaGora, M.scianaGora + 25, 'swiatloBramy', false); }
      punkty.bramy.push({ ...wR(0, Db / 2), z: 0, kurs: ram.th + Math.PI, gardziel: G,
        korytarz: { od: wR(0, Db + 1500), do: { x: cx + (rim + vFab + 150) * Math.cos(ram.th), y: cy + (rim + vFab + 150) * Math.sin(ram.th) }, szer: A.W + 200 } });
    };
    const bastion = (sq0) => {
      naRame(thS(sq0 + Win / 2));
      const nr = punkty.bastiony.length;
      // bryła: cokół i dach — pełne trapezy; między nimi ściany z wlotami, w środku jeden hangar
      quad(0, Db, -hw(0), hw(0), -hw(Db), hw(Db), zs, Bs.dol, 'bastion');
      quad(0, Db, -hw(0), hw(0), -hw(Db), hw(Db), Bs.gora, Bs.dach, 'dachBastionu');
      quad(0, t, -hw(0), hw(0), -hw(t), hw(t), Bs.dol, Bs.gora, 'bastion');                         // ściana od wąwozu
      quad(Db - t, Db, -hw(Db - t), -iw / 2 - 20, -hw(Db), -iw / 2 - 20, Bs.dol, Bs.gora, 'bastion');  // ściana zewnętrzna
      quad(Db - t, Db, iw / 2 + 20, hw(Db - t), iw / 2 + 20, hw(Db), Bs.dol, Bs.gora, 'bastion');
      // boki skośne: równoległoboki wzdłuż boku, z przerwą na wlot w połowie
      const ym = Db / 2, g = (iw / 2 + 40) * cosA;
      for (const sgn of [-1, 1]) {
        for (const [y0, y1] of [[t, ym - g], [ym + g, Db - t]]) {
          if (sgn > 0) quad(y0, y1, hw(y0) - tw, hw(y0), hw(y1) - tw, hw(y1), Bs.dol, Bs.gora, 'bastion');
          else quad(y0, y1, -hw(y0), -hw(y0) + tw, -hw(y1), -hw(y1) + tw, Bs.dol, Bs.gora, 'bastion');
        }
      }
      // wloty: ściana zewnętrzna (b = +y) i boki (b = normalna boku na zewnątrz)
      wlot({ x: 0, y: Db, psi: Math.PI / 2 }, 'zewnetrzny');
      wlot({ x: hw(ym), y: ym, psi: Bs.kat }, 'bok');
      wlot({ x: -hw(ym), y: ym, psi: Math.PI - Bs.kat }, 'bok');
      // warstwa obronna na dachu: krawędź zewnętrzna, naroża boków (lufy w kosmos i na bramy — nigdy ku ringowi), radar
      wiezaObrony(-Wout * 0.22, Db - 260, Math.PI / 2);
      wiezaObrony(Wout * 0.22, Db - 260, Math.PI / 2);
      wiezaObrony(hw(Db - 330) - 330, Db - 330, Math.PI / 4);
      wiezaObrony(-hw(Db - 330) + 330, Db - 330, 3 * Math.PI / 4);
      wiezaObrony(hw(360) - 520, 360, 0.15);
      wiezaObrony(-hw(360) + 520, 360, Math.PI - 0.15);
      { const F = { x: 0, y: Db * 0.38, psi: Math.PI / 2 };
        boxF(F, -230, 230, -230, 230, Bs.dach, Bs.dach + 260, 'radar');
        boxF(F, -70, 70, -70, 70, Bs.dach + 260, Bs.dach + 520, 'radar');
        boxF(F, -420, 420, -30, 30, Bs.dach + 460, Bs.dach + 760, 'radar');
        boxF(F, -45, 45, -45, 45, Bs.dach + 760, Bs.dach + 800, 'swiatlo', false); }
      // światła krawędzi bram na narożach od strony wąwozu (najwęższe miejsce gardzieli)
      for (const sgn of [-1, 1]) for (const zq of [-400, 0, 400]) {
        const F = { x: sgn * hw(t + 60), y: t + 60, psi: sgn > 0 ? Bs.kat : Math.PI - Bs.kat };
        boxF(F, -60, 60, 0, 40, zq - 60, zq + 60, 'swiatloBramy', false);
      }
      const nar = [wR(-hw(0), 0), wR(hw(0), 0), wR(hw(Db), Db), wR(-hw(Db), Db)];
      punkty.bastiony.push({ i: nr, srodek: wR(0, Db / 2), naroza: nar, dach: Bs.dach, th: ram.th });
    };
    glowica(Bs.glowica / 2); s = Bs.glowica;
    brama(s); s += G;
    bastion(s); s += Win;
    brama(s); s += G;
    bastion(s); s += Win;
    brama(s); s += G;
    glowica(s + Bs.glowica / 2);
    return { vFab, vDoku, vDokuK, vTarasu, vWawozuK, vKreg, vB0, vB1, vZew: vB1, vHal: vFab, vPlyty: vDoku };
  }

  const span = n * dTheta;
  const thSr = thOd + k * span / 2;
  ustawKomorke(thSr);
  const poczatek = punkt(0, przekroj.vHal);
  return {
    wariant, wymiary: M, komorki, bryly, ruchome, punkty, n,
    luk: { od: thOd, do: thOd + k * span, dTheta, srodek: thSr, dlugosc: span * Rczolo, kierunek: k, Rczolo, Rzew },
    okno: { od, do: okno0.do, odOkna: okno0.od },
    poczatek, srodekRingu: { x: cx, y: cy }, rim, przekroj
  };
}

function pusty(M) {
  return { wariant: M.wariant, wymiary: M, komorki: [], bryly: [], ruchome: [], punkty: { wloty: [], doki: [], wawoz: [], mosty: [], bramy: [], nabrzeza: [], bastiony: [], przemysl: [] }, n: 0, luk: null, okno: null, poczatek: null };
}

/** Narożniki rzutu bryły w scenie [{ x, y }] × 4 (prostopadłościan albo trapez `ksztalt: 'trapez'`) — testy i kolizje. */
export function planBryly(b) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  const k = b.ksztalt === 'trapez' ? b.zwezenie : 1, p = b.ksztalt === 'trapez' ? b.przesuniecie : 0;
  const lok = [[-b.sx - p / 2, -b.sy], [b.sx - p / 2, -b.sy], [k * b.sx + p / 2, b.sy], [-k * b.sx + p / 2, b.sy]];
  return lok.map(([x, y]) => ({ x: b.x + x * c - y * s, y: b.y + x * s + y * c }));
}

/** Łuk lokalny [θ0, θ1] (rad) zajęty przez bryłę (rzut na kąty wokół środka ringu) — testy i kolizje. */
export function lukBryly(b, srodek, obrot = 0) {
  let lo = Infinity, hi = -Infinity, ref = null, rMin = Infinity, rMax = 0;
  for (const q of planBryly(b)) {
    const x = q.x - srodek.x, y = q.y - srodek.y;
    const th = zawin(Math.atan2(y, x) - obrot);
    if (ref === null) ref = th;
    const d = roznica(ref, th);
    lo = Math.min(lo, d); hi = Math.max(hi, d);
    const r = Math.sqrt(x * x + y * y); rMin = Math.min(rMin, r); rMax = Math.max(rMax, r);
  }
  return { od: ref + lo, do: ref + hi, rMin, rMax };
}

/** Kąt lokalny `th` leży w łuku [od, do] (od ≤ do, mogą wychodzić poza [0, 2π)). */
export function katWLuku(th, od, dokad) {
  const d = zawin(th - od);
  return d <= dokad - od + 1e-12;
}
