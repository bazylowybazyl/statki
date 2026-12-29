// Demo „okręt na szkielecie z płytami” — REJESTR MODELI (moduł czysty).
//
// Okręt na szkielecie potrzebuje trzech plików z sesji Blendera — w repo: `assets/statki-szkielet/<katalog>/` (tam je
// odkłada narzędzie eksportu `.tmp/blender/fizyka-wspolne/`, funkcja `opublikuj` w `modele.py`):
// `szkielet-fizyka.json` (węzły, belki, stężenia), `plyty.json` (obiekty z mocowaniami), `<glb>` (płyty i części jako
// osobne obiekty). Strona pokazuje okręt, gdy wszystkie trzy istnieją. `uklad` — skala i przesunięcie modelu do skali
// gry (jak `uklad` w `scripts/statki-glb-gry.mjs`: x' = s·x + dx, y' = s·y + dy, z' = s·z).
// `naped` — klasa kadłuba w tabeli lotu gry (`createDriveTransmission({ hullClass })`), także dla pilota AI.
// `klasaWiez` — skala uzbrojenia na gniazdach z Blendera (domyślnie L). `mars` — okręt Marsa (podstawy wież zostają w obrazie,
// dysze MAIN w barwie ARES); `wiezeZPodstawy` — skala wieży z promienia jej podstawy (`gniazda.js`).
// `farbaWiez: 'kadlub'` — wieżyczki w farbie kadłuba, nie w ciemnej stali broni (`WIEZYCZKI_W_FARBIE_KADLUBA`, `wiezeMarsa.js`).
// `oczko` — ile razy rzadsza jest mapa wysokości i siatki styku okrętu dużo większego od reszty (`oczkoModelu`).
// `kursOgnia: 'sila'` — pilot NPC ustawia okręt tak, żeby strzelała największa SIŁA ognia, nie najwięcej luf (`burtyModelu`, `ai/mozg.js`):
// okręt z dwiema wielkimi kulami i dziesięcioma małymi walczy dziobem, bo obie wielkie sięgają tylko na wprost.
// `lotGracza` — wiersz tabeli lotu okrętu gracza, gdy ma latać inaczej niż Atlas. `naZyczenie` — duży model, który gra wczytuje
// tylko temu, kto nim leci albo włączył go w bitwie testowej (`wczytajModele`, `src/gra/okrety.js`).
//
// TWARDOŚĆ (12-09, użytkownik: „Atlas ma zniszczony przód, chciałbym, żeby ledwo to poczuł — był wytrzymalszy —
// a Bellator łatwiej się poddawał niszczeniu. Coś jak twardość jest potrzebne”): JEDNA liczba na okręt, `twardosc`
// (pancernik gry = 1 → dawne strojenie). Mnoży:
// - granicę zgniotu w styku (pancerz zderzeń prawa = 3 × twardość; para liczy granicę z MNIEJSZEJ twardości),
// - podział zgniotu w styku okręt ↔ okręt jak w grze: waga strony ∝ (masa drugiej / suma)^0,65 / twardość² —
//   twardsza strona prawie się nie odkształca, miększa bierze zgniot,
// - wytrzymałość belek na uplastycznienie i zerwanie,
// - wytrzymałość mocowań płyt (próg rozciągnięcia i wygięcia) i HP płyt — ten sam pocisk zrywa w twardszy mniej płyt.
// Wartości startowe (relacja jak w tabeli pancerza zderzeń gry `HULL_COLLISION_ARMOR`: Atlas 16 > pancernik 3 >
// frachtowiec 1, ściśnięta): Atlas 4, pancerniki 0,6, niszczyciel 0,5, fregata 0,4, frachtowiec 0,3.
// MASA z OBJĘTOŚCI modelu (pole rzutu × wysokość z mapy wysokości) × gęstość dobrana tak, że Bellator ma dawną masę
// z pola (1,19 × pole) — Atlas wychodzi ~7 × Bellatora (z samego pola: 3,6 ×).

/** Katalog danych okrętów na szkielecie w repo (adres strony; w Node — z kropką na początku). */
export const DANE_SZKIELETU = '/assets/statki-szkielet';
const B = DANE_SZKIELETU;

export const MODELE_SZKIELETU = Object.freeze({
  atlas: Object.freeze({ nazwa: 'Atlas', kat: `${B}/atlas`, glb: 'atlas-plyty.glb', uklad: null, naped: 'atlas', klasa: 'superkapitał', klasaWiez: 'Capital', twardosc: 4 }),
  'supercapital-mars': Object.freeze({ nazwa: 'Mars', kat: `${B}/supercapital-mars`, glb: 'supercapital-mars-plyty.glb', uklad: null, naped: 'atlas', klasa: 'kapitał', klasaWiez: 'Capital', twardosc: 4, mars: true }),
  // Supercapital Terra Novy z `scripts/blender/supercapital_tn/eksport_gry.py`: własne wieże w jednostkach okrętu (`RODZINA_Z_NAZWY`, gniazda.js).
  // Aquila i Mars to klasa kapitałowa, nie superkapitał (użytkownik 2026-12-25: „coś pomiędzy pancernikiem a supercapitalem - Capital”,
  // „obecny Capital jak aquilla”). Superkapitał jest trzy razy dłuższy.
  'supercapital-tn': Object.freeze({ nazwa: 'Aquila', kat: `${B}/supercapital-tn`, glb: 'supercapital-tn-plyty.glb', uklad: null, naped: 'atlas', klasa: 'kapitał', klasaWiez: 'Capital', twardosc: 4, kursOgnia: 'sila' }),
  // Superkapitał Terra Novy, 5,3 km (użytkownik 2026-12-25: „X3 aquilla i to będzie supercapital”), z `scripts/blender/augusta_tn/eksport_gry.py`.
  // Model w pliku ma skalę 1:3 i tyle węzłów co Aquila, więc siatki styku też są trzy razy rzadsze (`oczko`).
  'augusta-tn': Object.freeze({ nazwa: 'Augusta', kat: `${B}/augusta-tn`, glb: 'augusta-tn-plyty.glb', uklad: Object.freeze({ s: 3, dx: 0, dy: 0 }), oczko: 3, naZyczenie: true,
    naped: 'augusta', lotGracza: 'augusta', klasa: 'superkapitał', klasaWiez: 'Capital', twardosc: 5, wiezeZPodstawy: true, kursOgnia: 'sila' }),
  // Superkapitał Marsa, 5,3 km (użytkownik 2026-12-25: „Trzeba też wymodelować supercapital Marsa”, potem „wpinaj”), z
  // `scripts/blender/olimp_mars/eksport_gry.py`. Nazwa robocza. Superlaser w osi kadłuba: `walka/superlaser.js`.
  'olimp-mars': Object.freeze({ nazwa: 'Olimp', kat: `${B}/olimp-mars`, glb: 'olimp-mars-plyty.glb', uklad: Object.freeze({ s: 3, dx: 0, dy: 0 }), oczko: 3, naZyczenie: true,
    naped: 'olimp', lotGracza: 'olimp', klasa: 'superkapitał', klasaWiez: 'Capital', twardosc: 5, mars: true, wiezeZPodstawy: true, farbaWiez: 'kadlub', kursOgnia: 'sila' }),
  // Okręty Marsa z `scripts/blender/mars/eksport_gry.py <model>`: wieże Marsa w skali z promienia podstawy (`wiezeZPodstawy`).
  'pancernik-mars': Object.freeze({ nazwa: 'Pancernik Marsa', kat: `${B}/pancernik-mars`, glb: 'pancernik-mars-plyty.glb', uklad: null, naped: 'battleship', klasa: 'pancernik', twardosc: 0.7, stabilizator: 2, mars: true, wiezeZPodstawy: true }),
  'niszczyciel-mars': Object.freeze({ nazwa: 'Niszczyciel M-07', kat: `${B}/niszczyciel-mars`, glb: 'niszczyciel-mars-plyty.glb', uklad: null, naped: 'destroyer', klasa: 'niszczyciel', twardosc: 0.55, stabilizator: 2, mars: true, wiezeZPodstawy: true }),
  'fregata-mars': Object.freeze({ nazwa: 'Fregata M-14', kat: `${B}/fregata-mars`, glb: 'fregata-mars-plyty.glb', uklad: null, naped: 'frigate', klasa: 'fregata', twardosc: 0.45, stabilizator: 2, mars: true, wiezeZPodstawy: true }),
  // Eskorta Aquili z `scripts/blender/eskorta_tn.py`. Wieńce wyznaczają skalę kul i działek na każdej klasie.
  'pancernik-tn': Object.freeze({ nazwa: 'Pancernik TN', kat: `${B}/pancernik-tn-aquila`, glb: 'pancernik-tn-aquila-plyty.glb', uklad: null, naped: 'battleship', lotGracza: 'battleship', klasa: 'pancernik', twardosc: 0.6, stabilizator: 2, wiezeZPodstawy: true, kursOgnia: 'sila' }),
  'niszczyciel-tn': Object.freeze({ nazwa: 'Niszczyciel TN', kat: `${B}/niszczyciel-tn-aquila`, glb: 'niszczyciel-tn-aquila-plyty.glb', uklad: null, naped: 'destroyer', lotGracza: 'destroyer', klasa: 'niszczyciel', klasaWiez: 'M', twardosc: 0.5, stabilizator: 2, wiezeZPodstawy: true, kursOgnia: 'sila' }),
  'fregata-tn': Object.freeze({ nazwa: 'Velox', kat: `${B}/fregata-tn-aquila`, glb: 'fregata-tn-aquila-plyty.glb', uklad: null, naped: 'frigate', lotGracza: 'frigate', klasa: 'fregata', klasaWiez: 'S', twardosc: 0.4, stabilizator: 2, wiezeZPodstawy: true, kursOgnia: 'sila' }),
  // Złomiarze zachowują klucze i ścieżki starych kadłubów, z których korzystają również dema.
  bellator: Object.freeze({ nazwa: 'Bellator', kat: `${B}/pancernik-tn`, glb: 'pancernik-tn-plyty.glb', uklad: null, naped: 'battleship', klasa: 'pancernik', twardosc: 0.6, stabilizator: 2, zlomiarze: true }),
  hasta: Object.freeze({ nazwa: 'Hasta', kat: `${B}/niszczyciel-tn`, glb: 'niszczyciel-tn-plyty.glb', uklad: null, naped: 'destroyer', klasa: 'niszczyciel', klasaWiez: 'M', twardosc: 0.5, stabilizator: 2, zlomiarze: true }),
  custos: Object.freeze({ nazwa: 'Custos', kat: `${B}/fregata-tn`, glb: 'fregata-tn-plyty.glb', uklad: null, naped: 'frigate', klasa: 'fregata', klasaWiez: 'S', twardosc: 0.4, stabilizator: 2, zlomiarze: true }),
  frachtowiec: Object.freeze({ nazwa: 'Frachtowiec TN M', kat: `${B}/frachtowiec-tn`, glb: 'frachtowiec-tn-plyty.glb',
    uklad: Object.freeze({ s: 0.556632, dx: 2.186, dy: 0 }), naped: 'battleship', klasa: 'frachtowiec', twardosc: 0.3, stabilizator: 2 }),
  // Jacht turystyczny Terra Novy z `scripts/blender/supercapital_tn_sport/jacht/eksport_j.py`: szklane dachy i galerie, przedziały
  // z powietrzem w `plyty.json`, sześć działek obrony punktowej w skali podstawy (`wiezeZPodstawy`), pasażerowie (`ludzie`).
  'jacht-tn': Object.freeze({ nazwa: 'Stella Nova', kat: `${B}/jacht-tn`, glb: 'jacht-tn-plyty.glb', uklad: null, naped: 'destroyer', klasa: 'jacht', klasaWiez: 'S', twardosc: 0.35, stabilizator: 2, wiezeZPodstawy: true, ludzie: true }),
  // OBIEKT PRÓBNY SZKŁA (reguła `szklo`): wycinek promenady jachtu, ×4. `probny` — gra go wczytuje tylko z przełącznikiem F2.
  'proba-szkla': Object.freeze({ nazwa: 'Próba szkła', kat: `${B}/proba-szkla`, glb: 'proba-szkla-plyty.glb', probny: true, masaGry: 30000,
    uklad: Object.freeze({ s: 4, dx: 0, dy: 0 }), naped: 'frigate', klasa: 'próba', klasaWiez: 'S', twardosc: 0.35, stabilizator: 2 }),
  'iron-skull': Object.freeze({ nazwa: 'Iron Skull', kat: `${B}/pancernik-piraci`, glb: 'pancernik-piraci-plyty.glb',
    uklad: Object.freeze({ s: 0.5195, dx: 0, dy: 0 }), naped: 'battleship', klasa: 'pancernik', twardosc: 0.6, stabilizator: 2 })
});

/** Gracz i kukły (kolejność rzędu kukieł). Podmiana gracza = zmiana klucza (wpis w rejestrze). */
export const GRACZ = 'atlas';
export const KUKLY = Object.freeze(['bellator', 'frachtowiec', 'iron-skull']);
/** Zastępstwo gracza, gdy plików jego modelu nie ma. */
export const GRACZ_ZAPASOWY = 'bellator';

/**
 * Adresy trzech plików modelu. `rzadki` — szkielet i płyty profilu „rzadki” z Blendera (podkatalog `rzadki/`, 12-10;
 * GLB ten sam, lista obiektów płyt w tej samej kolejności); okręt bez tych plików zostaje przy pełnym szkielecie.
 */
export function plikiModelu(klucz, grodzieBellatora = false) {
  const m = klucz === 'bellator' && grodzieBellatora
    ? { kat: `${B}/pancernik-tn-grodzie`, glb: 'pancernik-tn-grodzie-plyty.glb' } : MODELE_SZKIELETU[klucz];
  return { ...(klucz === 'bellator' && { taran: `${m.kat}/${m.glb.replace('-plyty.glb', '-lod1.glb')}` }),
    szkielet: `${m.kat}/szkielet-fizyka.json`, plyty: `${m.kat}/plyty.json`, glb: `${m.kat}/${m.glb}`,
    rzadki: { szkielet: `${m.kat}/rzadki/szkielet-fizyka.json`, plyty: `${m.kat}/rzadki/plyty.json` } };
}

/**
 * Rząd kukieł i start gracza (rama świata, Z w górę, kurs od +X przeciwnie do zegara): kukły dziobem na wschód
 * (+X), jedna nad drugą (+Y) z odstępem `odstep` między burtami; gracz na południe od pierwszej, dziobem na północ.
 * promienie — połowy szerokości (Y) kukieł; dlugoscGracza — połowa długości gracza.
 */
export function ukladSceny(polowySzerokosci, polowaDlugosciGracza, { odstep = 260, zapasGracza = 380 } = {}) {
  const kukly = [];
  let y = 0;
  for (let i = 0; i < polowySzerokosci.length; i++) {
    if (i > 0) y += polowySzerokosci[i - 1] + odstep + polowySzerokosci[i];
    kukly.push({ x: 0, y, kurs: 0 });
  }
  const gracz = { x: 0, y: -(polowySzerokosci[0] || 0) - zapasGracza - polowaDlugosciGracza, kurs: Math.PI / 2 };
  return { kukly, gracz };
}

/**
 * MOCNE STABILIZATORY (12-10, „działający okręt musi stawiać opór — co ułatwi taranowanie”): mnożnik tłumika
 * bezwładności okrętu w rejestrze (`stabilizator`, obok twardości): w czasie styku i `STABILIZATOR.oknoMocnych` s po nim
 * hamowanie przyspieszeniem głównej osi tabeli lotu (`decel`) × mnożnik we WSZYSTKICH kierunkach, obrót odpowiednio mocniej
 * (`turnAccel` × decel / strafeAccel × mnożnik). Poza zderzeniem — jak z tabeli lotu.
 */
// Wartość 2 (12-10, pomiar `.tmp/szkielet-opt/stabil2.mjs`): Atlas 500 j/s z ciągiem w burtę działającego Bellatora —
// Atlas traci 5% po 1 s (×3 — 10%, ×8 — 33%), Bellator 388 zerwanych belek (wrak 260), wgniecenie 77 j. (wrak 45).
// Prędkości celu stabilizator nie obniża względem Atlasa: dzisiejsze prawo styku wyrównuje prędkości (pchanie).
export function stabilizatorModelu(klucz) {
  const s = MODELE_SZKIELETU[klucz]?.stabilizator;
  return Number.isFinite(s) && s > 0 ? s : 1;
}

/**
 * MASY Z GRY (12-10, decyzja sesji prowadzącej „Masy: z gry / z objętości”): masa okrętu w styku z tabel gry
 * (`src/data/ships.js`): Atlas — `rammingMass` 800 tys. (masa taranowania), pancernik — `mass` 50 tys.; frachtowiec TN M
 * nie ma wpisu w tabeli okrętów — masa klasy pancernika (50 tys.), do zmiany, gdy dostanie swój. Bez wpisu — masa z objętości.
 */
// Okręty Marsa: klasa TN × ~1,2 (dłuższe kadłuby: pancernik 700 j., M-07 320 j., M-14 160 j.).
export const MASY_GRY = Object.freeze({ atlas: 800000, 'supercapital-mars': 650000, 'supercapital-tn': 700000, 'augusta-tn': 4200000, 'olimp-mars': 5000000, 'pancernik-mars': 60000, 'niszczyciel-mars': 30000,
  'fregata-mars': 12000, 'pancernik-tn': 50000, 'niszczyciel-tn': 25000, 'fregata-tn': 10000,
  bellator: 50000, hasta: 25000, custos: 10000, frachtowiec: 50000, 'iron-skull': 50000, 'jacht-tn': 36000 });
export function masaGryModelu(klucz) {
  const m = MASY_GRY[klucz] ?? MODELE_SZKIELETU[klucz]?.masaGry;   // obiekt próbny niesie masę we własnym wpisie
  return Number.isFinite(m) && m > 0 ? m : null;
}

/** Ile razy rzadsza jest mapa wysokości, próbki powierzchni i siatki styku modelu (1 — jak u wszystkich okrętów do ~1,8 km). */
export const oczkoModelu = (klucz) => MODELE_SZKIELETU[klucz]?.oczko || 1;

/** Twardość okrętu z rejestru (nieznany klucz — 1, dawne strojenie). */
export function twardoscModelu(klucz) {
  const t = MODELE_SZKIELETU[klucz]?.twardosc;
  return Number.isFinite(t) && t > 0 ? t : 1;
}

/**
 * DYSZE PIONOWE I BOCZNE (lot 3D, 12-09) — miejsca w układzie MODELU, wynik `rozstawDysz` (obraz/rozstawDysz.js:
 * płaskie miejsca pokładu i dna, pary symetryczne na dziobie, śródokręciu i rufie; boczne na burtach dziobu i rufy).
 * nz / ny — kierunek WYDECHU (+1 / −1): górne (nz +1) pchają w dół, dolne (nz −1) w górę. r — promień wylotu [j.].
 * DYSZA SKOŚNA (prośba użytkownika 2026-12-22): pełny kierunek `nx`, `ny`, `nz` (normalna poszycia; długość dowolna) —
 * struga, obudowa i siła w fizyce obrotu idą wzdłuż niego (`kierunekDyszy`, `momentDysz.js`). Grupa zostaje ze znaku głównej
 * składowej: `pion` — `nz`, `bok` — `ny`. Miejsca i osie podaje `scripts/blender/miejsca_dysz.py <model> …`.
 * Okręt bez wpisu dostaje rozstaw z automatu w chwili wczytania. Obudowy dysz w modelu — późniejsza praca w Blenderze.
 */
export const DYSZE_MODELI = Object.freeze({
  // Eskorta Aquili. Pary na jednolitych blachach poza obrotem wież, kołnierze i strugi sprawdza okretTn.
  'pancernik-tn': Object.freeze({ pion: Object.freeze([
    { x: 247.16, y: 83.41, z: 36.47, nx: 0.2651, ny: -0.0329, nz: 0.9637, r: 5.1 },
    { x: 247.16, y: -83.41, z: 36.47, nx: 0.2651, ny: 0.0329, nz: 0.9637, r: 5.1 },
    { x: 248.76, y: 81.78, z: -19.46, nx: -0.0253, ny: -0.0285, nz: -0.9993, r: 5.1 },
    { x: 248.76, y: -81.78, z: -19.46, nx: -0.0253, ny: 0.0285, nz: -0.9993, r: 5.1 },
    { x: 12.39, y: 50.67, z: 38.94, nx: -0.1427, ny: 0.1087, nz: 0.9838, r: 5.1 },
    { x: 12.39, y: -50.67, z: 38.94, nx: -0.1427, ny: -0.1087, nz: 0.9838, r: 5.1 },
    { x: 64.78, y: 63.31, z: -64.9, nx: 0.0496, ny: 0.2054, nz: -0.9774, r: 5.1 },
    { x: 64.78, y: -63.31, z: -64.9, nx: 0.0496, ny: -0.2054, nz: -0.9774, r: 5.1 },
    { x: -230.33, y: 40.08, z: 37.4, nx: -0.1245, ny: 0.0568, nz: 0.9906, r: 5.1 },
    { x: -230.33, y: -40.08, z: 37.4, nx: -0.1245, ny: -0.0568, nz: 0.9906, r: 5.1 },
    { x: -233.39, y: 85.34, z: -51.57, nx: -0.1718, ny: 0.1643, nz: -0.9713, r: 5.1 },
    { x: -233.39, y: -85.34, z: -51.57, nx: -0.1718, ny: -0.1643, nz: -0.9713, r: 5.1 }
  ]), bok: Object.freeze([
    { x: 205.64, y: 136.46, z: 12.01, nx: 0.3552, ny: 0.812, nz: 0.4631, r: 5.1 },
    { x: 205.64, y: -136.46, z: 12.01, nx: 0.3552, ny: -0.812, nz: 0.4631, r: 5.1 },
    { x: -216.2, y: 138.07, z: -1.81, nx: 0.155, ny: 0.9839, nz: -0.089, r: 5.1 },
    { x: -216.2, y: -138.07, z: -1.81, nx: 0.155, ny: -0.9839, nz: -0.089, r: 5.1 }
  ]) }),
  'niszczyciel-tn': Object.freeze({ pion: Object.freeze([
    { x: 112.96, y: 19.91, z: -0.23, nx: 0.2406, ny: 0.5871, nz: 0.773, r: 2.45 },
    { x: 112.96, y: -19.91, z: -0.23, nx: 0.2406, ny: -0.5871, nz: 0.773, r: 2.45 },
    { x: 99.52, y: 19.31, z: -13.02, nx: 0.1448, ny: 0.5013, nz: -0.8531, r: 2.45 },
    { x: 99.52, y: -19.31, z: -13.02, nx: 0.1448, ny: -0.5013, nz: -0.8531, r: 2.45 },
    { x: 5.36, y: 35.74, z: 9.17, nx: -0.1685, ny: 0.6778, nz: 0.7157, r: 2.45 },
    { x: 5.36, y: -35.74, z: 9.17, nx: -0.1685, ny: -0.6778, nz: 0.7157, r: 2.45 },
    { x: -0.57, y: 7.64, z: -28.17, nx: 0.0186, ny: 0.1898, nz: -0.9816, r: 2.45 },
    { x: -0.57, y: -7.64, z: -28.17, nx: 0.0186, ny: -0.1898, nz: -0.9816, r: 2.45 },
    { x: -105.71, y: 48.11, z: 26.29, nx: -0.1304, ny: 0.2777, nz: 0.9518, r: 2.45 },
    { x: -105.71, y: -48.11, z: 26.29, nx: -0.1304, ny: -0.2777, nz: 0.9518, r: 2.45 },
    { x: -113.09, y: 34.65, z: -25.19, nx: -0.143, ny: -0.0281, nz: -0.9893, r: 2.45 },
    { x: -113.09, y: -34.65, z: -25.19, nx: -0.143, ny: 0.0281, nz: -0.9893, r: 2.45 }
  ]), bok: Object.freeze([
    { x: 64.11, y: 38.62, z: -2.57, nx: 0.2958, ny: 0.9492, nz: -0.1071, r: 1.8 },
    { x: 64.11, y: -38.62, z: -2.57, nx: 0.2958, ny: -0.9492, nz: -0.1071, r: 1.8 },
    { x: -114.78, y: 62.14, z: -11.77, nx: -0.0646, ny: 0.8206, nz: -0.5678, r: 2.45 },
    { x: -114.78, y: -62.14, z: -11.77, nx: -0.0646, ny: -0.8206, nz: -0.5678, r: 2.45 }
  ]) }),
  'fregata-tn': Object.freeze({ pion: Object.freeze([
    { x: 46.76, y: 9.02, z: 9.9, nx: 0.1831, ny: 0.0005, nz: 0.9831, r: 1 },
    { x: 46.76, y: -9.02, z: 9.9, nx: 0.1831, ny: -0.0005, nz: 0.9831, r: 1 },
    { x: 47.93, y: 8.03, z: -10.06, nx: 0.1098, ny: 0.4899, nz: -0.8649, r: 1.25 },
    { x: 47.93, y: -8.03, z: -10.06, nx: 0.1098, ny: -0.4899, nz: -0.8649, r: 1.25 },
    { x: -11.56, y: 14.96, z: 13.8, nx: 0.0823, ny: 0.087, nz: 0.9928, r: 1.25 },
    { x: -11.56, y: -14.96, z: 13.8, nx: 0.0823, ny: -0.087, nz: 0.9928, r: 1.25 },
    { x: -1.28, y: 8.43, z: -12.46, nx: 0.0447, ny: 0.5832, nz: -0.8111, r: 1.25 },
    { x: -1.28, y: -8.43, z: -12.46, nx: 0.0447, ny: -0.5832, nz: -0.8111, r: 1.25 },
    { x: -31.92, y: 14.18, z: 16.66, nx: 0.099, ny: -0.0759, nz: 0.9922, r: 1.25 },
    { x: -31.92, y: -14.18, z: 16.66, nx: 0.099, ny: 0.0759, nz: 0.9922, r: 1.25 },
    { x: -47.48, y: 13.44, z: -14.55, nx: -0.0255, ny: 0.3411, nz: -0.9397, r: 1.25 },
    { x: -47.48, y: -13.44, z: -14.55, nx: -0.0255, ny: -0.3411, nz: -0.9397, r: 1.25 }
  ]), bok: Object.freeze([
    { x: 51.15, y: 16.19, z: -0.43, nx: 0.2058, ny: 0.9746, nz: -0.0886, r: 1.25 },
    { x: 51.15, y: -16.19, z: -0.43, nx: 0.2058, ny: -0.9746, nz: -0.0886, r: 1.25 },
    { x: -29.49, y: 24.61, z: 1.23, nx: 0.0815, ny: 0.9953, nz: -0.053, r: 1.25 },
    { x: -29.49, y: -24.61, z: 1.23, nx: 0.0815, ny: -0.9953, nz: -0.053, r: 1.25 }
  ]) }),
  // jacht: rozstaw z automatu stawiałby dysze na szklanym dachu, więc miejsca na blachach są wpisane
  'jacht-tn': Object.freeze({ pion: Object.freeze([
    { x: 174.4, y: 12, z: 1.4, nx: 0.109, ny: -0.089, nz: 0.99, r: 2.6 },
    { x: 174.4, y: -12, z: 1.4, nx: 0.109, ny: 0.089, nz: 0.99, r: 2.6 },
    { x: 168.2, y: 9.2, z: -15.1, nx: 0.152, ny: 0.109, nz: -0.982, r: 3.4 },
    { x: 168.2, y: -9.2, z: -15.1, nx: 0.152, ny: -0.109, nz: -0.982, r: 3.4 },
    { x: -22.8, y: 46, z: 16.1, nx: 0.287, ny: -0.154, nz: 0.945, r: 2.6 },
    { x: -22.8, y: -46, z: 16.1, nx: 0.287, ny: 0.154, nz: 0.945, r: 2.6 },
    { x: 9.6, y: 30.4, z: -26.9, nx: 0.024, ny: 0.333, nz: -0.942, r: 3.4 },
    { x: 9.6, y: -30.4, z: -26.9, nx: 0.024, ny: -0.333, nz: -0.942, r: 3.4 },
    { x: -142.2, y: 66.6, z: 23.6, nx: -0.093, ny: 0.462, nz: 0.882, r: 3.4 },
    { x: -142.2, y: -66.6, z: 23.6, nx: -0.093, ny: -0.462, nz: 0.882, r: 3.4 },
    { x: -155.8, y: 44, z: -24.2, nx: -0.105, ny: 0.093, nz: -0.99, r: 3.4 },
    { x: -155.8, y: -44, z: -24.2, nx: -0.105, ny: -0.093, nz: -0.99, r: 3.4 }
  ]), bok: Object.freeze([
    { x: 118.4, y: 35.2, z: 5.6, nx: 0.272, ny: 0.841, nz: 0.467, r: 2.6 },
    { x: 118.4, y: -35.2, z: 5.6, nx: 0.272, ny: -0.841, nz: 0.467, r: 2.6 },
    { x: -158.8, y: 80.6, z: -12.8, nx: -0.183, ny: 0.772, nz: -0.609, r: 2.6 },
    { x: -158.8, y: -80.6, z: -12.8, nx: -0.183, ny: -0.772, nz: -0.609, r: 2.6 }
  ]) }),
  'proba-szkla': Object.freeze({ pion: Object.freeze([]), bok: Object.freeze([]) }),   // obiekt próbny lata bez dysz w obrazie
  atlas: Object.freeze({ pion: Object.freeze([
    { x: 629, y: 89, z: 49.4, nz: 1, r: 12 },
    { x: 629, y: -91, z: 49.2, nz: 1, r: 12 },
    { x: 541, y: 81, z: -54.8, nz: -1, r: 12 },
    { x: 541, y: -83, z: -54.5, nz: -1, r: 12 },
    { x: 9, y: 129, z: 69, nz: 1, r: 12 },
    { x: 9, y: -131, z: 67.8, nz: 1, r: 12 },
    { x: 9, y: 121, z: -68.2, nz: -1, r: 12 },
    { x: 9, y: -123, z: -68.3, nz: -1, r: 12 },
    { x: -519, y: 177, z: 54.4, nz: 1, r: 12 },
    { x: -519, y: -179, z: 53.2, nz: 1, r: 12 },
    { x: -519, y: 173, z: -54.1, nz: -1, r: 12 },
    { x: -519, y: -175, z: -52.9, nz: -1, r: 12 }
  ]), bok: Object.freeze([
    { x: 481, y: 151, z: 0, ny: 1, r: 12 },
    { x: 481, y: -149, z: 0, ny: -1, r: 12 },
    { x: -459, y: 299, z: 0, ny: 1, r: 12 },
    { x: -459, y: -297, z: 0, ny: -1, r: 12 }
  ]) }),
  // Supercapital TN: dysze SKOŚNE, prostopadłe do opływowego poszycia (miejsca i osie: `scripts/blender/miejsca_dysz.py`).
  // Boczna dziobowa stoi na tylnej ściance nasady skrzydła — pcha niemal prostopadle do ramienia, więc mocniej skręca okręt.
  'supercapital-tn': Object.freeze({ pion: Object.freeze([
    { x: 445, y: 187.9, z: 41.2, nx: -0.029, ny: 0.303, nz: 0.953, r: 12 },
    { x: 445, y: -187.9, z: 41.2, nx: -0.029, ny: -0.303, nz: 0.953, r: 12 },
    { x: 349, y: 206, z: -59.8, nx: 0.079, ny: 0.2, nz: -0.977, r: 12 },
    { x: 349, y: -206, z: -59.8, nx: 0.079, ny: -0.2, nz: -0.977, r: 12 },
    { x: 30, y: 221.9, z: 35, nx: 0.113, ny: 0.654, nz: 0.748, r: 12 },
    { x: 30, y: -221.9, z: 35, nx: 0.113, ny: -0.654, nz: 0.748, r: 12 },
    { x: 30, y: 202, z: -77, nx: 0.01, ny: 0.158, nz: -0.987, r: 12 },
    { x: 30, y: -202, z: -77, nx: 0.01, ny: -0.158, nz: -0.987, r: 12 },
    { x: -734, y: 141.1, z: 71.1, nx: -0.087, ny: 0.249, nz: 0.965, r: 12 },
    { x: -734, y: -141.1, z: 71.1, nx: -0.087, ny: -0.249, nz: 0.965, r: 12 },
    { x: -706, y: 144, z: -72.3, nx: -0.136, ny: 0.041, nz: -0.99, r: 12 },
    { x: -706, y: -144, z: -72.3, nx: -0.136, ny: -0.041, nz: -0.99, r: 12 }
  ]), bok: Object.freeze([
    { x: 9, y: 302.6, z: -48, nx: -0.552, ny: 0.834, r: 11 },
    { x: 9, y: -302.6, z: -48, nx: -0.552, ny: -0.834, r: 11 },
    { x: -702, y: 231.7, z: 5, nx: -0.099, ny: 0.88, nz: 0.465, r: 12 },
    { x: -702, y: -231.7, z: 5, nx: -0.099, ny: -0.88, nz: 0.465, r: 12 }
  ]) }),
  // Augusta: wyloty trzy razy większe niż u Aquili, wszystkie na gładkich blachach kadłubów burtowych, z wolną drogą strugi i z dala
  // od kul laserowych razem z ich owiewkami.
  'augusta-tn': Object.freeze({ pion: Object.freeze([
    { x: 1649.9, y: 619.7, z: 150.2, nx: 0.069, ny: 0.334, nz: 0.94, r: 36 },
    { x: 1649.9, y: -619.7, z: 150.2, nx: 0.069, ny: -0.334, nz: 0.94, r: 36 },
    { x: 1600, y: 740, z: 13.8, nx: -0.056, ny: 0.058, nz: -0.997, r: 36 },
    { x: 1600, y: -740, z: 13.8, nx: -0.056, ny: -0.058, nz: -0.997, r: 36 },
    { x: 200.1, y: 759.5, z: 146.6, nx: -0.113, ny: 0.522, nz: 0.845, r: 36 },
    { x: 200.1, y: -759.5, z: 146.6, nx: -0.113, ny: -0.522, nz: 0.845, r: 36 },
    { x: 275, y: 690, z: -221.9, nx: -0.081, ny: 0.168, nz: -0.982, r: 36 },
    { x: 275, y: -690, z: -221.9, nx: -0.081, ny: -0.168, nz: -0.982, r: 36 },
    { x: -1250, y: 799.9, z: 123, nx: 0.126, ny: 0.581, nz: 0.804, r: 36 },
    { x: -1250, y: -799.9, z: 123, nx: 0.126, ny: -0.581, nz: 0.804, r: 36 },
    { x: -1600, y: 610, z: -233.8, nx: -0.05, ny: 0.01, nz: -0.999, r: 36 },
    { x: -1600, y: -610, z: -233.8, nx: -0.05, ny: -0.01, nz: -0.999, r: 36 }
  ]), bok: Object.freeze([
    { x: 549.9, y: 841.2, z: 78.8, nx: 0.094, ny: 0.538, nz: 0.838, r: 36 },
    { x: 549.9, y: -841.2, z: 78.8, nx: 0.094, ny: -0.538, nz: 0.838, r: 36 },
    { x: -1600, y: 941.6, z: 0, nx: -0.045, ny: 0.846, nz: 0.532, r: 36 },
    { x: -1600, y: -941.6, z: 0, nx: -0.045, ny: -0.846, nz: 0.532, r: 36 }
  ]) }),
  // Olimp: przednie dysze na rampie przed blokiem barkowym i pod blokiem dziobowym, z dala od luf grotu dział.
  'olimp-mars': Object.freeze({ pion: Object.freeze([
    { x: 1480, y: 592, z: 244.5, nx: 0.226, ny: 0.023, nz: 0.974, r: 36 },
    { x: 1480, y: -592, z: 244.5, nx: 0.226, ny: -0.023, nz: 0.974, r: 36 },
    { x: 2130, y: 300, z: -168.9, nx: 0.063, ny: 0.023, nz: -0.998, r: 36 },
    { x: 2130, y: -300, z: -168.9, nx: 0.063, ny: -0.023, nz: -0.998, r: 36 },
    { x: 504, y: 240, z: 327, nx: 0.005, ny: 0.021, nz: 1, r: 36 },
    { x: 504, y: -240, z: 327, nx: 0.005, ny: -0.021, nz: 1, r: 36 },
    { x: 200, y: 478, z: -299.3, nx: 0.042, ny: 0.076, nz: -0.996, r: 36 },
    { x: 200, y: -478, z: -299.3, nx: 0.042, ny: -0.076, nz: -0.996, r: 36 },
    { x: -1850, y: 620, z: 220.2, nx: -0.072, ny: -0.156, nz: 0.985, r: 36 },
    { x: -1850, y: -620, z: 220.2, nx: -0.072, ny: 0.156, nz: 0.985, r: 36 },
    { x: -1620, y: 750, z: -208.9, nx: -0.005, ny: 0.133, nz: -0.991, r: 36 },
    { x: -1620, y: -750, z: -208.9, nx: -0.005, ny: -0.133, nz: -0.991, r: 36 }
  ]), bok: Object.freeze([
    { x: 2040, y: 539.6, z: 144, nx: 0.093, ny: 0.707, nz: 0.701, r: 36 },
    { x: 2040, y: -539.6, z: 144, nx: 0.093, ny: -0.707, nz: 0.701, r: 36 },
    { x: -2075, y: 945.5, z: 138, nx: -0.167, ny: 0.618, nz: 0.768, r: 36 },
    { x: -2075, y: -945.5, z: 138, nx: -0.167, ny: -0.618, nz: 0.768, r: 36 }
  ]) }),
  // M-14: rozstaw z automatu, środkowa dolna para przesunięta z x 2 na x −26 — pod dnem w x 2,9 stoi Flak („Obrona dolna”).
  'fregata-mars': Object.freeze({ pion: Object.freeze([
    { x: 58, y: 6.4, z: 9.3, nz: 1, r: 12 },
    { x: 58, y: -5.6, z: 9.2, nz: 1, r: 12 },
    { x: 58, y: 6.4, z: -7.8, nz: -1, r: 12 },
    { x: 58, y: -5.6, z: -6, nz: -1, r: 12 },
    { x: 2, y: 22.4, z: 7.9, nz: 1, r: 12 },
    { x: 2, y: -21.6, z: 7.5, nz: 1, r: 12 },
    { x: -26, y: 21.5, z: -7.6, nz: -1, r: 12 },
    { x: -26, y: -21.5, z: -7.6, nz: -1, r: 12 },
    { x: -50, y: 18.4, z: 9.4, nz: 1, r: 12 },
    { x: -50, y: -17.6, z: 7.9, nz: 1, r: 12 },
    { x: -46, y: 18.4, z: -8.2, nz: -1, r: 12 },
    { x: -46, y: -17.6, z: -8.9, nz: -1, r: 12 }
  ]), bok: Object.freeze([
    { x: 50, y: 16.4, z: 0.6, ny: 1, r: 12 },
    { x: 50, y: -15.6, z: 0.5, ny: -1, r: 12 },
    { x: -42, y: 32.4, z: -0.5, ny: 1, r: 12 },
    { x: -42, y: -27.6, z: -0.4, ny: -1, r: 12 }
  ]) })
});
