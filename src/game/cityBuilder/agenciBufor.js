// City builder — AGENCI, BUFOR: to, co rysuje strona. Auta, roboty, piesi i latający w jednych tablicach, bez obiektów, więc da się je przekazać
// także z wątku. Czysty JS, bez three i DOM. Układ uzgodniony 2026-12-28 z sesją strony budowy i sesją pojazdów miasta.
//
//   const B = ruch.bufor;                       // pola czytaj co klatkę: tablice potrafią urosnąć
//   for (let i = 0; i < B.n; i++) if (B.klasa[i] && !B.ukryty[i]) …
//
// Agent zajmuje jedno miejsce od startu do końca podróży, także gdy przechodzi z drogi osiedla na ulicę. Na miejsce przypada 8 liczb (`F`) w dwóch
// stanach: `poprz` i `teraz`, odległych o `krok` sekund. Obraz miesza je wprost, także kurs, bo kolejny kurs nigdy nie przeskakuje o pełny obrót.
// Świeży agent ma oba stany równe, więc nic go nie przeciąga przez miasto.
import { AGENCI } from './agenciLiczby.js';

/** Liczb na miejsce i ich znaczenie. */
export const POLA = 8;
/**
 * x, y — metry miasta (wschód, północ), punkt na jezdni pod środkiem; z — NaN na zwykłej drodze (wysokość zna grunt), bezwzględna na moście,
 * w tunelu i w locie; kurs [rad] od wschodu, przeciwnie do zegara; droga — przebyte metry (obrót kół, krok pieszego); skret — skręt kół [rad],
 * u chodzących czynność (`CZYNNOSC`), u latających przechył [rad]; swiatla — bity `SW`; model — numer modelu.
 */
export const F = Object.freeze({ x: 0, y: 1, z: 2, kurs: 3, droga: 4, skret: 5, swiatla: 6, model: 7 });
/** Bity świateł: te same co `SW` w `dema/pojazdy-miasta/dane.js` (pilnuje test). Reflektory dokłada strona z nocy na niebie. */
export const SW = Object.freeze({ pozycyjne: 1, glowne: 2, stop: 4, kierL: 8, kierP: 16, sygnal: 32, wnetrze: 64, tablica: 128 });
/** Co robi człowiek albo robot. Od 5 to ruchy mechów: `widly` — idzie z widłami przy ziemi (tylko Ładowacz), `zAuta` — bierze ładunek z ciężarówki. Dźwigowy ma od 7 własne
 * numery (minus — ten sam ruch od końca): 9 rozstawia nogi, 7 idzie rozstawiony, 8 bierze z wozu, 10 stawia na ziemi z rozstawionych nóg, 11 idzie bokiem (`droga` rośnie w lewo). */
export const CZYNNOSC = Object.freeze({ stoi: 0, idzie: 1, niesie: 2, pracuje: 3, siedzi: 4, stawia: 5, bierze: 6, widly: 7, zAuta: 8 });
/**
 * Obok ośmiu liczb każdy agent ma pola stałe przez całą podróż: `rodzaj` — numer robota albo ładunku od 14 (`ROBOTY` w `agenciLiczby.js`), u pojazdu 25 (kontenerowiec), 0 u wszystkich innych; `model` jest u chodzących
 * bezpieczny (15), więc obraz bierze `rodzaj`, gdy ma taki model, a inaczej `model`; mech bez własnego modelu się nie rysuje. `ladunek` — 1, gdy mech coś niesie (zmienia się na postoju).
 * `pracaOd` i `pracaDo` — sekundy gry, w których mech bierze albo stawia ładunek (czynność 5 i 6): obraz liczy z nich fazę ruchu.
 */
/** Gdzie jest agent. */
export const GDZIE_JEST = Object.freeze({ ulica: 0, osiedle: 1, chodnik: 2, powietrze: 3 });

const TABLICE = { klasa: Uint8Array, grupa: Uint8Array, cel: Uint8Array, gdzie: Uint8Array, ukryty: Uint8Array, swiezy: Uint8Array, model: Uint8Array, rodzaj: Uint8Array, ladunek: Uint8Array, pracaOd: Float64Array, pracaDo: Float64Array, pokolenie: Uint16Array, ziarno: Uint32Array, numer: Uint32Array };

/** Pusty bufor na `pojemnosc` agentów; sam rośnie. */
export function utworzBufor(pojemnosc = 2048) {
  const B = { pojemnosc, n: 0, krok: AGENCI.krok, czas: 0, wolne: [], poprz: new Float32Array(pojemnosc * POLA), teraz: new Float32Array(pojemnosc * POLA) };
  for (const [k, T] of Object.entries(TABLICE)) B[k] = new T(pojemnosc);
  return B;
}
function powieksz(B) {
  const m = B.pojemnosc * 2;
  for (const k of ['poprz', 'teraz']) { const t = new Float32Array(m * POLA); t.set(B[k]); B[k] = t; }
  for (const [k, T] of Object.entries(TABLICE)) { const t = new T(m); t.set(B[k]); B[k] = t; }
  B.pojemnosc = m;
}
/** Miejsce dla nowego agenta. `pokolenie` rośnie, więc strona wie, że to ktoś inny niż poprzednio. */
export function zajmij(B, { klasa, grupa, cel, model, ziarno, numer, rodzaj = 0, ladunek = 0 }) {
  const i = B.wolne.length ? B.wolne.pop() : B.n;
  while (i >= B.pojemnosc) powieksz(B);
  if (i >= B.n) B.n = i + 1;
  B.klasa[i] = klasa; B.grupa[i] = grupa; B.cel[i] = cel; B.model[i] = model; B.rodzaj[i] = rodzaj; B.ladunek[i] = ladunek; B.pracaOd[i] = B.pracaDo[i] = 0; B.ziarno[i] = ziarno; B.numer[i] = numer; B.pokolenie[i]++; B.swiezy[i] = 1; B.ukryty[i] = 1; B.gdzie[i] = 0;
  return i;
}
/** Zwalnia miejsce `i` (koniec podróży). */
export function zwolnij(B, i) {
  if (!B.klasa[i]) return;
  B.klasa[i] = 0; B.numer[i] = 0; B.ukryty[i] = 1; B.wolne.push(i);
  while (B.n > 0 && !B.klasa[B.n - 1]) B.n--;
}
/** Początek nowego stanu w chwili `czas`: dotychczasowy staje się poprzednim. */
export function nowyStan(B, czas) { const t = B.poprz; B.poprz = B.teraz; B.teraz = t; B.czas = czas; }
/** Wpisuje pozę agenta na miejscu `i`. */
export function wpisz(B, i, gdzie, x, y, z, kurs, droga, skret, swiatla) {
  const o = i * POLA, N = B.teraz, O = B.poprz, nowy = B.swiezy[i] || B.ukryty[i];
  if (!nowy) { const d = kurs - O[o + 3]; kurs = O[o + 3] + Math.atan2(Math.sin(d), Math.cos(d)); }
  N[o] = x; N[o + 1] = y; N[o + 2] = z; N[o + 3] = kurs; N[o + 4] = droga; N[o + 5] = skret; N[o + 6] = swiatla; N[o + 7] = B.model[i];
  if (nowy) for (let q = 0; q < POLA; q++) O[o + q] = N[o + q];
  B.swiezy[i] = 0; B.ukryty[i] = 0; B.gdzie[i] = gdzie;
}
/** Agent schowany (port cytadeli, garaż): strona go nie rysuje. */
export function schowaj(B, i) { B.ukryty[i] = 1; }
