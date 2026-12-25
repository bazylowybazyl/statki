// PROGI KADRU W RINGU: jedno miejsce z liczbami, według których przyrząd i test mówią „mieści się” albo „nie”.
// Umowa: docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md. Liczby bez dopisku „z umowy” to propozycje przyrządu.
export const PROGI = Object.freeze({
  // ── obrót ──
  obrotPonad: 12,          // [°/s] z umowy: tyle kamera może dołożyć ponad to, co wynika ze skrętu okrętu
  oknoSkretu: 1,           // [s] kamera dogania okręt z opóźnieniem, więc „skręt okrętu” to jego największe tempo z tej ostatniej chwili
  przyspObrotu: 36,        // [°/s²] pełne 12°/s najszybciej w trzecią część sekundy: poniżej tego nie widać szarpnięcia
  wychylenie: 25,          // [°] z umowy: najdalej od kierunku, w którym patrzyłaby kamera bez reżysera
  pochylenie: 25,          // [°/s] najszybsze pochylanie kamery i
  odleglosc: 60,           // [% na sekundę] zmiana odległości oka: zwykłe wjazdy pod strop mają dziś 13°/s i 25%
  zmianNaMinute: 6,        // ile razy na minutę kamera może zmienić kierunek obrotu, gdy okręt sam nie kręci sterem
  progZmiany: 1.2,         // [°/s] wolniejszego obrotu nie widać: nie liczy się jako zmiana kierunku
  // ── okręt w kadrze (ułamki szerokości i wysokości) ──
  pole: Object.freeze({ x0: .28, x1: .72, y0: .30, y1: .80 }),       // środek okrętu: od jednej trzeciej do dwóch trzecich, nad kopułą kokpitu
  margines: .02,           // cała sylwetka co najmniej tyle od krawędzi
  // ── droga przed dziobem ──
  droga: 3,                // [s] lotu przed dziobem, które zawsze mają być w kadrze…
  drogaDo: 6000,           // [m] …ale nie dalej niż tyle: na torze 3 s to ponad sto kilometrów
  drogaPx: 60,             // [px przy 1080 wierszach] i tyle najmniej mają zajmować na ekranie: krótsza kreska nie mówi, dokąd się leci
  zakryta: .6,             // największa część tej drogi, którą może zasłonić własny kadłub…
  zakrytaCzas: 10,         // [% czasu] …przez dłużej niż tyle
  zasloniety: 0,           // [% czasu] okręt za ścianą albo pod dachem, niewidoczny dla kamery
  // ── oko ──
  przeswit: 0,             // [m] z umowy: dodatni dla oka i czterech rogów bliskiej płaszczyzny rzutu
  przeswitZapas: 60,       // [m] mniej to już ostrzeżenie: tyle wynosi niedokładność prostego przekroju
  // ── płynność i niezależność od liczby klatek ──
  skokOkretuPx: 14,        // [px na klatkę 1/60 s przy 1080 wierszach] okręt po ekranie
  roznicaFps: Object.freeze({ kat: .6, px: 8, odl: .012 }),          // 60 wobec 240 kl./s w tej samej chwili: [°], [px], ułamek odległości oka
  // ── ważne miejsca ──
  miejsceWidac: .04,       // ułamek wysokości kadru: mniejsze miejsce nie liczy się jako pokazane
  miejsceCzesc: .3,        // i co najmniej tyle bryły musi być w kadrze…
  miejsceDuze: .12,        // …chyba że już ten kawałek jest wysoki na tyle: sama dolna krawędź ściany miasta to jeszcze nie widok
  miejsceObok: .10,        // miejsce jest „obok”, gdy z tej odległości zajęłoby co najmniej tyle wysokości kadru
  wrog: .75,               // w walce wróg w zasięgu ma być w kadrze przez taką część czasu
  pokazane: .5             // taka część czasu z ważnym miejscem obok (liczona osobno dla każdego miejsca i ważona) ma mieć je w kadrze
});
