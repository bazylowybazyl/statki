// Demo „okręt na szkielecie z płytami” — REJESTR MODELI (moduł czysty).
//
// Okręt na szkielecie potrzebuje trzech plików z sesji Blendera — w repo: `assets/statki-szkielet/<katalog>/` (tam je
// odkłada narzędzie eksportu `.tmp/blender/fizyka-wspolne/`, funkcja `opublikuj` w `modele.py`):
// `szkielet-fizyka.json` (węzły, belki, stężenia), `plyty.json` (obiekty z mocowaniami), `<glb>` (płyty i części jako
// osobne obiekty). Strona pokazuje okręt, gdy wszystkie trzy istnieją. `uklad` — skala i przesunięcie modelu do skali
// gry (jak `uklad` w `scripts/statki-glb-gry.mjs`: x' = s·x + dx, y' = s·y + dy, z' = s·z).
// `naped` — klasa kadłuba w tabeli lotu gry (`createDriveTransmission({ hullClass })`), także dla pilota AI.
// `klasaWiez` — skala uzbrojenia na gniazdach z Blendera (domyślnie L).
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
  'supercapital-mars': Object.freeze({ nazwa: 'Mars', kat: `${B}/supercapital-mars`, glb: 'supercapital-mars-plyty.glb', uklad: null, naped: 'atlas', klasa: 'superkapitał', klasaWiez: 'Capital', twardosc: 4 }),
  bellator: Object.freeze({ nazwa: 'Bellator', kat: `${B}/pancernik-tn`, glb: 'pancernik-tn-plyty.glb', uklad: null, naped: 'battleship', klasa: 'pancernik', twardosc: 0.6, stabilizator: 2 }),
  hasta: Object.freeze({ nazwa: 'Hasta', kat: `${B}/niszczyciel-tn`, glb: 'niszczyciel-tn-plyty.glb', uklad: null, naped: 'destroyer', klasa: 'niszczyciel', klasaWiez: 'M', twardosc: 0.5, stabilizator: 2 }),
  custos: Object.freeze({ nazwa: 'Custos', kat: `${B}/fregata-tn`, glb: 'fregata-tn-plyty.glb', uklad: null, naped: 'frigate', klasa: 'fregata', klasaWiez: 'S', twardosc: 0.4, stabilizator: 2 }),
  frachtowiec: Object.freeze({ nazwa: 'Frachtowiec TN M', kat: `${B}/frachtowiec-tn`, glb: 'frachtowiec-tn-plyty.glb',
    uklad: Object.freeze({ s: 0.556632, dx: 2.186, dy: 0 }), naped: 'battleship', klasa: 'frachtowiec', twardosc: 0.3, stabilizator: 2 }),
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
export function plikiModelu(klucz) {
  const m = MODELE_SZKIELETU[klucz];
  return { szkielet: `${m.kat}/szkielet-fizyka.json`, plyty: `${m.kat}/plyty.json`, glb: `${m.kat}/${m.glb}`,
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
export const MASY_GRY = Object.freeze({ atlas: 800000, 'supercapital-mars': 650000, bellator: 50000, hasta: 25000, custos: 10000, frachtowiec: 50000, 'iron-skull': 50000 });
export function masaGryModelu(klucz) {
  const m = MASY_GRY[klucz];
  return Number.isFinite(m) && m > 0 ? m : null;
}

/** Twardość okrętu z rejestru (nieznany klucz — 1, dawne strojenie). */
export function twardoscModelu(klucz) {
  const t = MODELE_SZKIELETU[klucz]?.twardosc;
  return Number.isFinite(t) && t > 0 ? t : 1;
}

/**
 * DYSZE PIONOWE I BOCZNE (lot 3D, 12-09) — miejsca w układzie MODELU, wynik `rozstawDysz` (obraz/rozstawDysz.js:
 * płaskie miejsca pokładu i dna, pary symetryczne na dziobie, śródokręciu i rufie; boczne na burtach dziobu i rufy).
 * nz / ny — kierunek WYDECHU (+1 / −1): górne (nz +1) pchają w dół, dolne (nz −1) w górę. r — promień wylotu [j.].
 * Okręt bez wpisu dostaje rozstaw z automatu w chwili wczytania. Obudowy dysz w modelu — późniejsza praca w Blenderze.
 */
export const DYSZE_MODELI = Object.freeze({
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
  ]) })
});
