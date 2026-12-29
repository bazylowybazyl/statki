// City builder — MIASTO GRACZA: stan jako dane (zapis i wczytanie), polecenia (droga prosta / łuk / krzywa, usunięcie,
// zmiana klasy, rondo, wylanie i prostokąt komórek stref, cofnij), komórki zabudowy, strefy i budynki z dróg oraz lista
// zmian po każdym poleceniu (kawałki gruntu dróg, strefy dodane i usunięte, strony komórek do przerysowania) — obraz
// przebudowuje tylko to. Czysty JS (przeglądarka i Node), bez three, DOM i Math.random: te same polecenia dają ten sam
// stan.
//
// Stan (`miasto.stan`, JSON): { wersja, ziarno, cytadela, siatka, wezly, krawedzie, ronda, licznikRond, strefy, budynki }.
//  - siatka budowy (`siatkaBudowy.js`): { typ, x, y, kat, oczko } — przyciąganie dróg, oczko = komórka zabudowy;
//  - drogi: `grafBudowy.js` (węzły, krawędzie z klasą i MALOWANIEM KOMÓREK stron — `komorkiBudowy.js`); ronda — wyspy;
//  - strefy: { klucz, typ, poziom, ksztalt, front, os, pole } — składowe malowanych komórek, klucz = skrót wejścia
//    (`strefyBudowy.js`); komórki są pochodną dróg (`miasto.komorki`, poza zapisem);
//  - budynki: { id, strefa, klocek, rodzaj, x, y, obrot, dl, gl, rola, rzad, luk?, poziom, postep, stan } — `postep`
//    0…1 (etap 1: od razu 1 — miejsce na wzrost i animację budowy), `stan` 0 cały (1 uszkodzony, 2 zniszczony);
//  - budowle osobne (usługi, media — `budowleBudowy.js`): `budowle` [{ id, rodzaj, x, y, obrot }] i `licznikBudowli`,
//    pola opcjonalne (brak — brak budowli).
// Strefa o niezmienionym kluczu zachowuje swoje obiekty budynków (postęp przeżywa przebudowę obok).
import { nowePolaczenie, zmianyPolaczen } from './polaczeniaBudowy.js';
import { geometriaTrasy, zajetoscTrasy } from './trasaPolaczen.js';
import { KLASY_DROG } from '../cityPlan/grafDrog.js';
import { STREFY, UZYCIA } from '../cityPlan/planMiasta.js';
import { naTrojkaty, naWielokaty, odlKsztaltu } from '../cityPlan/ksztalty.js';
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { WYS, R as RODZ } from '../cityPlan/grunt/przekroje.js';
import { KAWALEK } from '../cityPlan/grunt/gruntMiasta.js';
import { WYPELNIENIA, wypelnieniaMiasta } from '../cityPlan/wypelnienia.js';
import { CYTADELA, STREFY_BUDOWY, TYPY_STREF, KLASY_BUDOWY, KATALOG_BUDOWY, PRZYCIAGANIE, STYLE_ZABUDOWY } from './katalogBudowy.js';
import { drogiCytadeli, polozDroge, usunDroge, zmienKlase, wstawRondo, ramkaPunktow, problemySkrzyzowan } from './grafBudowy.js';
import { wejsciaStref, ksztaltStrefy } from './strefyBudowy.js';
import { liczKomorki, komorkaPod, zasiegWylania, komorkiProstokata, malujKomorki, typKomorki } from './komorkiBudowy.js';
import { zabudujStrefeBudowy } from './zabudowaBudowy.js';
import { dopisekDrog, sasiedztwoOsiedli, siecOsiedla, wersjaDrog, zPelnych } from './drogiOsiedli.js';
import { maDrogi } from './osiedleUklad.js';
import { WYPELNIENIA_OSIEDLA, WYS_WYPELNIEN, przeszkodyDrog } from './osiedleGrunt.js';
import { siatkaStrefy } from './osiedleSiatka.js';
import { plytaBezDrog } from './osiedlePlyta.js';
import { prostokat4 } from './osiedleGeometria.js';
import { przejsciaStanu } from './przejsciaDrog.js';
import { rondaStanu, przycinanieRond, problemyRond } from './rondaDrog.js';
import { nowaSiatka } from './siatkaBudowy.js';
import { POZIOMY, nachylenieKlasy, zPoziomu, problemyPoziomow, widokGruntu } from './poziomyDrog.js';
import { budowlaPod, nowaBudowla, problemyBudowli, zmianyBudowli } from './budowleBudowy.js';
import { mostyNadWoda, problemyTerenu } from './terenBudowy.js';
import { tunelPrzezWzgorze, wymiaryTunelu } from './tunelePlanety.js';

/**
 * Wersja zapisu: 6 — STOPNIOWY WZROST ZABUDOWY (`stan.wzrost`, opcjonalny — `wzrostBudowy.js`: zegar, strefy z postępem
 * działek, drukarki; brak pola = wszystko zbudowane). Zapis wersji 5 (POZIOMY DRÓG: `z` węzła [m], brak = grunt;
 * `poziomyDrog.js`) i 4 (malowanie komórek, bez poziomów — miasto w całości w gruncie) wczytuje się bez zmian jako miasto
 * w całości zbudowane; wcześniejsze odpadają, bez migracji.
 */
export const WERSJA_MIASTA = 6;
/** Historia cofania (najwięcej kroków). */
export const HISTORIA = 100;
/** Zapas ramki zmian dróg [m]: łaty skrzyżowań i kawałki dróg (≤ 100 m) zaczęte obok. */
const ZAPAS_DROG = 160;
/** Zapas okna planu gruntu [m] (`planGruntu(…, { okno })`): łata skrzyżowania sięga ~60 m od węzła, kawałek drogi ≤ 100 m. */
export const ZAPAS_OKNA_GRUNTU = 300;

const r2 = (v) => Math.round(v * 100) / 100;
const kopia = (o) => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------------------------------------ geometria poleceń

/**
 * Łuk okręgu przez trzy punkty (A, M, B) próbkowany co ≤ `krok` m i ≤ `PRZYCIAGANIE.katLuku`° (gładki z bliska);
 * punkty współliniowe → odcinek.
 */
export function lukPrzezPunkty(A, M, B, krok = PRZYCIAGANIE.krokLuku) {
  const ax = A[0], ay = A[1], mx = M[0], my = M[1], bx = B[0], by = B[1];
  const d = 2 * (ax * (my - by) + mx * (by - ay) + bx * (ay - my));
  const Lab = Math.hypot(bx - ax, by - ay);
  if (Math.abs(d) < 1e-6 * Math.max(1, Lab * Lab)) return [[ax, ay], [bx, by]];
  const a2 = ax * ax + ay * ay, m2 = mx * mx + my * my, b2 = bx * bx + by * by;
  const cx = (a2 * (my - by) + m2 * (by - ay) + b2 * (ay - my)) / d, cy = (a2 * (bx - mx) + m2 * (ax - bx) + b2 * (mx - ax)) / d;
  const R = Math.hypot(ax - cx, ay - cy);
  if (!(R < 1e6)) return [[ax, ay], [bx, by]];
  const kA = Math.atan2(ay - cy, ax - cx), kM = Math.atan2(my - cy, mx - cx), kB = Math.atan2(by - cy, bx - cx);
  // kierunek: przeciwnie do zegara, gdy M leży na łuku A → B przeciwnie do zegara
  const norm = (k) => ((k % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = norm(kM - kA) < norm(kB - kA);
  const kat = ccw ? norm(kB - kA) : -norm(kA - kB);
  const n = Math.max(2, Math.ceil((Math.abs(kat) * R) / krok), Math.ceil(Math.abs(kat) / ((PRZYCIAGANIE.katLuku * Math.PI) / 180)));
  const out = [];
  for (let i = 0; i <= n; i++) { const k = kA + (kat * i) / n; out.push([cx + R * Math.cos(k), cy + R * Math.sin(k)]); }
  out[0] = [ax, ay]; out[n] = [bx, by];
  return out;
}

/**
 * Krzywa swobodna ze śladu kursora: wygładzenie (Chaikin ×3), próbki co `krok` m, zagęszczone tam, gdzie skręt
 * w wierzchołku przekracza `PRZYCIAGANIE.katLuku`° (odcinki do 2 m) — z bliska gładka jak łuk; końce bez zmian.
 */
export function krzywaGladka(pts0, krok = PRZYCIAGANIE.krokKrzywej) {
  let p = pts0.filter((q, i) => i === 0 || Math.hypot(q[0] - pts0[i - 1][0], q[1] - pts0[i - 1][1]) > 1);
  if (p.length < 3) return p.map((q) => [q[0], q[1]]);
  for (let it = 0; it < 3; it++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      if (i > 0) q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      if (i < p.length - 2) q.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  // próbki co krok wzdłuż łamanej
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = cum[cum.length - 1];
  const n = Math.max(1, Math.round(L / krok));
  const punkt = (s) => {
    let j = 1;
    while (j < p.length - 1 && cum[j] < s) j++;
    const l = cum[j] - cum[j - 1], t = l > 0 ? Math.max(0, Math.min(1, (s - cum[j - 1]) / l)) : 0;
    return [p[j - 1][0] + (p[j][0] - p[j - 1][0]) * t, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t];
  };
  let S = [];
  for (let k = 0; k <= n; k++) S.push((L * k) / n);
  // zagęszczenie: wierzchołek ze skrętem > katLuku → połowy obu sąsiednich odcinków (do 2 m)
  const maksKat = (PRZYCIAGANIE.katLuku * Math.PI) / 180;
  for (let it = 0; it < 6; it++) {
    const P = S.map(punkt);
    const dziel = new Set();
    for (let i = 1; i < P.length - 1; i++) {
      const ax = P[i][0] - P[i - 1][0], ay = P[i][1] - P[i - 1][1], bx = P[i + 1][0] - P[i][0], by = P[i + 1][1] - P[i][1];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la < 1e-6 || lb < 1e-6) continue;
      const kat = Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb))));
      if (kat <= maksKat) continue;
      if (S[i] - S[i - 1] > 4) dziel.add(i - 1);
      if (S[i + 1] - S[i] > 4) dziel.add(i);
    }
    if (!dziel.size) break;
    const N = [];
    for (let i = 0; i < S.length; i++) { N.push(S[i]); if (dziel.has(i)) N.push((S[i] + S[i + 1]) / 2); }
    S = N;
  }
  const out = S.map(punkt);
  out[0] = [pts0[0][0], pts0[0][1]]; out[out.length - 1] = [pts0[pts0.length - 1][0], pts0[pts0.length - 1][1]];
  return out;
}

/** Łamana polecenia drogi: 'prosta' [A, B], 'luk' [A, M, B] (M — punkt na łuku), 'krzywa' — ślad kursora. */
export function lamanaDrogi(ksztalt, punkty) {
  if (ksztalt === 'luk' && punkty.length >= 3) return lukPrzezPunkty(punkty[0], punkty[1], punkty[2]);
  if (ksztalt === 'krzywa') return krzywaGladka(punkty);
  return [punkty[0], punkty[punkty.length - 1]];
}

// ------------------------------------------------------------------------------------------------ miasto

/**
 * Nowe miasto: cytadela zastępcza w (x, y) — cokół z czterema bramami i wolnymi początkami dróg, bez stref. Opcje:
 * `ziarno`, `katalog` (bryły), `x`, `y`, `teren` (`TerenPlanety` — woda i zbocza odmawiają budowy; bez niego grunt płaski),
 * `osiedla` — strefy z drogami wewnętrznymi.
 */
export function utworzMiasto({ ziarno = 417, katalog = KATALOG_BUDOWY, x = 0, y = 0, zabudowa = null, teren = null, osiedla = false } = {}) {
  const cytadela = {
    id: 'cytadela', x, y, bok: CYTADELA.bok, sciecie: CYTADELA.sciecie, glebokoscBramy: CYTADELA.glebokoscBramy,
    dlPoczatku: CYTADELA.dlPoczatku, klasa: CYTADELA.klasa, bramy: CYTADELA.bramy.slice()
  };
  const drogi = drogiCytadeli(cytadela);
  const stan = {
    wersja: WERSJA_MIASTA, ziarno, cytadela, siatka: nowaSiatka(x, y),
    wezly: drogi.wezly, krawedzie: drogi.krawedzie, ronda: [], licznikRond: 0, strefy: [], budynki: []
  };
  // styl zabudowy od startu (strona: z domyślnego zestawu — `ZABUDOWA_DOMYSLNA`); bez — dawny układ (jak dotąd)
  if (zabudowa && Object.keys(zabudowa).length) stan.zabudowa = { ...zabudowa };
  if (osiedla) stan.osiedla = true;
  const miasto = nowyObiekt(stan, katalog, teren);
  przelicz(miasto);
  return miasto;
}

function nowyObiekt(stan, katalog, teren) {
  return { stan, katalog, teren, pamiec: new Map(), historia: [], liczby: { polecenia: 0, strefyLiczone: 0, strefyZPamieci: 0, ostatnieMs: 0 } };
}

/** Zapis miasta: kopia stanu (JSON). */
export function zapiszMiasto(miasto) { return kopia(miasto.stan); }

/**
 * Wczytanie miasta z zapisu: stan bez zmian, pamięć stref z zapisanych stref i budynków (bez liczenia od nowa), komórki
 * zabudowy liczone ze stanu dróg.
 */
export function wczytajMiasto(dane, { katalog = KATALOG_BUDOWY, teren = null, osiedla = null } = {}) {
  const stan = typeof dane === 'string' ? JSON.parse(dane) : kopia(dane);
  // `osiedla` (true | false) nadpisuje zapis: stare miasto przechodzi na układ z drogami przebudową (`uzgodnijStrefy`)
  if (osiedla !== null) { if (osiedla) stan.osiedla = true; else delete stan.osiedla; }
  if (stan?.wersja === 4 || stan?.wersja === 5) stan.wersja = WERSJA_MIASTA;   // 4 — drogi w gruncie; 4–5 — bez `wzrost` (wszystko zbudowane)
  if (stan?.wersja !== WERSJA_MIASTA) throw new Error(`zapis miasta: wersja ${stan?.wersja} (oczekiwana ${WERSJA_MIASTA})`);
  for (const k of ['wezly', 'krawedzie', 'ronda', 'strefy', 'budynki']) if (!Array.isArray(stan[k])) throw new Error(`zapis miasta: brak tablicy ${k}`);
  const miasto = nowyObiekt(stan, katalog, teren);
  const wgStrefy = new Map();
  for (const b of stan.budynki) { if (!wgStrefy.has(b.strefa)) wgStrefy.set(b.strefa, []); wgStrefy.get(b.strefa).push(b); }
  for (const s of stan.strefy) miasto.pamiec.set(s.klucz, { strefa: s, budynki: wgStrefy.get(s.klucz) || [] });
  przelicz(miasto);
  return miasto;
}

/**
 * Przelicza komórki zabudowy (`miasto.komorki`), strefy i budynki ze stanu dróg (pamięć po kluczu). Zwraca { dodane,
 * usuniete } kluczy stref.
 */
export function przelicz(miasto) {
  const st = miasto.stan;
  const K = liczKomorki(miasto);
  const wejscia = wejsciaStref(st, K);
  const stare = new Set(st.strefy.map((s) => s.klucz));
  const strefy = [], budynki = [];
  const widziane = new Set();
  // drogi osiedli: układ strefy zależy też od stref, przez które prowadzi jej wjazd, więc to sąsiedztwo należy do klucza
  const obok = st.osiedla ? sasiedztwoWejsc(miasto, wejscia, K) : null;
  for (const we of wejscia) {
    // STYL ZABUDOWY typu strefy (`stan.zabudowa`, polecenie 'zabudowa'): klucz strefy z dopiskiem stylu — zmiana stylu to
    // inne strefy (obraz przelewa je jak każdą zmianę), pamięć trzyma oba układy; bez stylu klucz jak dotąd
    const styl = st.zabudowa?.[we.typ] || null;
    const pola = obok && maDrogi(we.typ, styl) ? obok.get(we.klucz) || {} : null, klucz = `${styl ? `${we.klucz}#${styl}` : we.klucz}${pola ? dopisekDrog(pola) : ''}`;
    if (widziane.has(klucz)) continue;
    widziane.add(klucz);
    let wpis = miasto.pamiec.get(klucz);
    if (wpis === undefined) {
      miasto.liczby.strefyLiczone++;
      const ks = obok ? miasto.ksztalty.get(we.klucz) : ksztaltStrefy(we);
      if (!ks) wpis = null;
      else {
        const strefa = { klucz, typ: we.typ, poziom: we.poziom, ksztalt: ks.ksztalt, front: ks.front, os: ks.os, pole: ks.pole };
        if (pola) for (const k of ['ksztalt', 'odsun', 'przedStrefa', 'bramyPrzed', 'skrzyzowania', 'przejazdy', 'pelna', 'dzialki', 'dzielona']) if (pola[k]) strefa[k] = pola[k];
        const lista = zabudujStrefeBudowy(strefa, { ziarno: st.ziarno, katalog: miasto.katalog, styl, osiedla: !!pola });
        wpis = { strefa, budynki: lista.map((b, i) => ({ id: `${klucz}/${i}`, strefa: klucz, ...b, poziom: we.poziom, postep: 1, stan: 0 })) };
      }
      miasto.pamiec.set(klucz, wpis);
    } else miasto.liczby.strefyZPamieci++;
    if (!wpis) continue;
    strefy.push(wpis.strefa);
    for (const b of wpis.budynki) budynki.push(b);
  }
  // kolejność stała (klucz) — ten sam stan niezależnie od drogi do niego
  const kol = strefy.map((s, i) => [s.klucz, i]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  st.strefy = kol.map(([, i]) => strefy[i]);
  const rank = new Map(st.strefy.map((s, i) => [s.klucz, i]));
  st.budynki = budynki.sort((a, b) => rank.get(a.strefa) - rank.get(b.strefa) || (Number(a.id.split('/')[1]) - Number(b.id.split('/')[1])));
  const nowe = new Set(st.strefy.map((s) => s.klucz));
  // pamięć: nie rośnie bez końca — zostają strefy obecne i ostatnio usunięte (cofnij)
  if (miasto.pamiec.size > 4 * nowe.size + 400) {
    for (const k of miasto.pamiec.keys()) { if (miasto.pamiec.size <= 2 * nowe.size + 200) break; if (!nowe.has(k)) miasto.pamiec.delete(k); }
  }
  return { dodane: [...nowe].filter((k) => !stare.has(k)), usuniete: [...stare].filter((k) => !nowe.has(k)) };
}

/** Kształty wszystkich stref (pamięć po kluczu wejścia w `miasto.ksztalty`) i ich sąsiedztwo (`sasiedztwoOsiedli`): klucz wejścia → pola strefy. */
function sasiedztwoWejsc(miasto, wejscia, K) {
  const P = miasto.ksztalty || (miasto.ksztalty = new Map()), st = miasto.stan, komorkaW = (Q) => ({ komorka: (x, y) => komorkaPod(Q, x, y) !== null });
  const rekordy = (lista) => {
    const out = [];
    for (const we of lista) {
      let ks = P.get(we.klucz);
      if (ks === undefined) ks = ksztaltStrefy(we);
      P.delete(we.klucz); P.set(we.klucz, ks);          // używane na koniec: pamięć gubi najdawniejsze
      if (ks) out.push({ klucz: we.klucz, typ: we.typ, poziom: we.poziom, ksztalt: ks.ksztalt, front: ks.front, os: ks.os, pole: ks.pole });
    }
    return out;
  };
  let strefy = rekordy(wejscia);
  if (st.budowle?.length) {
    // to samo miasto bez budowli: strefa, w którą weszła budowla, bierze stamtąd drogi i domy (`zPelnych`)
    let B = miasto.bezBudowli;
    if (!B || B.krawedzie !== st.krawedzie || B.ronda !== st.ronda || B.zabudowa !== st.zabudowa) {
      const bez = { stan: { ...st, budowle: [] }, teren: miasto.teren, pamiecKomorek: miasto.pamiecKomorek }, K0 = liczKomorki(bez);
      B = miasto.bezBudowli = { krawedzie: st.krawedzie, ronda: st.ronda, zabudowa: st.zabudowa, stan: bez.stan, K0, strefy: rekordy(wejsciaStref(bez.stan, K0)), pelne: null };
    }
    if (strefy.some((s) => maDrogi(s.typ, st.zabudowa?.[s.typ] || null))) {
      if (!B.pelne) { const pola = sasiedztwoOsiedli(B.stan, B.strefy, komorkaW(B.K0)); B.pelne = B.strefy.map((s) => { const p = pola.get(s.klucz) || {}, styl = st.zabudowa?.[s.typ] || null; return { ...s, ...p, baza: s.klucz, klucz: `${s.klucz}${styl ? `#${styl}` : ''}${dopisekDrog(p)}` }; }); }
      strefy = zPelnych(st, strefy, B.pelne);
    }
  }
  for (const k of P.keys()) { if (P.size <= 4 * wejscia.length + 400) break; P.delete(k); }
  return sasiedztwoOsiedli(st, strefy, komorkaW(K));
}

/** Tunel przez wzgórze na trasie drogi klasy `klasa` albo null, gdy nie ma wzgórza (`tunelPrzezWzgorze`). */
export const trasaPrzezWzgorze = (teren, pts, klasa) => tunelPrzezWzgorze(teren, pts, { ...wymiaryTunelu(klasa), nachylenie: nachylenieKlasy(klasa) });

/** Kawałki gruntu (klucze 'ix,iy' kawałków `KAWALEK` m) pokryte ramką. */
export function kawalkiRamki(r, zapas = 0) {
  const out = [];
  for (let ix = Math.floor((r.x0 - zapas) / KAWALEK); ix <= Math.floor((r.x1 + zapas) / KAWALEK); ix++) {
    for (let iy = Math.floor((r.y0 - zapas) / KAWALEK); iy <= Math.floor((r.y1 + zapas) / KAWALEK); iy++) out.push(`${ix},${iy}`);
  }
  return out;
}

/** Podpisy dróg (krawędzie i ronda) do porównania stanów: podpis → ramka. */
function podpisyDrog(st) {
  const m = new Map();
  for (const k of st.krawedzie) {
    const A = st.wezly[k.a], B = st.wezly[k.b];
    // wysokość węzła (poziomy dróg) w podpisie tylko, gdy jest — miasto w gruncie ma podpisy jak przed poziomami
    const a = `${Math.round(A.x * 100)},${Math.round(A.y * 100)}${A.z ? `,${A.z}` : ''}`, b = `${Math.round(B.x * 100)},${Math.round(B.y * 100)}${B.z ? `,${B.z}` : ''}`;
    m.set(`${a < b ? a : b}|${a < b ? b : a}|${k.klasa}`, { x0: Math.min(A.x, B.x), y0: Math.min(A.y, B.y), x1: Math.max(A.x, B.x), y1: Math.max(A.y, B.y) });
  }
  for (const r of st.ronda || []) m.set(`rondo|${r.id}|${r.x},${r.y}`, { x0: r.x - r.a - 20, y0: r.y - r.a - 20, x1: r.x + r.a + 20, y1: r.y + r.a + 20 });
  return m;
}

/** Kawałki gruntu dróg do przebudowy po zmianie stanu `przed` → `po` (różnica podpisów dróg + zapas). */
function kawalkiZmianDrog(przed, po) {
  const a = podpisyDrog(przed), b = podpisyDrog(po);
  const zb = new Set();
  for (const [k, r] of a) if (!b.has(k)) for (const c of kawalkiRamki(r, ZAPAS_DROG)) zb.add(c);
  for (const [k, r] of b) if (!a.has(k)) for (const c of kawalkiRamki(r, ZAPAS_DROG)) zb.add(c);
  return [...zb].sort();
}

/**
 * KOMÓRKI DO PODGLĄDU narzędzia stref (strona i hak narzędzi): komórka pod punktem i lista komórek, które obejmie
 * wylanie z niej (`x1` nie podane) albo prostokąt do (x1, y1) — [{ si, c, j, wiel, typ }] z wielokątem i obecnym typem.
 * Bez komórki pod punktem — null.
 */
export function komorkiPolecenia(miasto, x, y, x1 = null, y1 = null) {
  const K = miasto.komorki || liczKomorki(miasto);
  const kom = komorkaPod(K, x, y);
  if (!kom) return null;
  const lista = x1 === null ? zasiegWylania(K, kom) : komorkiProstokata(K, kom, x1, y1);
  return lista.map((q) => { const S = K.strony[q.si]; return { ...q, wiel: S.geo.kol[q.c].wiel[q.j], typ: typKomorki(S, q.c, q.j) }; });
}

/**
 * MALOWANIE KOMÓREK poleceniem `wylej` (x, y) albo `prostokat` (x0, y0 → x1, y1) typem `typ` (null — czyści).
 * Zwraca { krawedzie, ile } albo { blad }.
 */
function malujPolecenie(miasto, p, typ) {
  if (typ !== null && !TYPY_STREF.includes(typ)) return { blad: `nieznany typ strefy „${typ}”` };
  const K = miasto.komorki || liczKomorki(miasto);
  const wylanie = p.typ === 'wylej';
  const x = wylanie ? p.x : p.x0, y = wylanie ? p.y : p.y0;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { blad: 'brak punktu komórki' };
  const kom = komorkaPod(K, x, y);
  if (!kom) return { blad: 'tu nie ma komórki zabudowy — kliknij przy drodze' };
  const lista = wylanie ? zasiegWylania(K, kom) : komorkiProstokata(K, kom, p.x1 ?? x, p.y1 ?? y);
  if (lista.every((q) => typKomorki(K.strony[q.si], q.c, q.j) === typ)) return { blad: typ ? 'te komórki mają już ten typ' : 'nic do wyczyszczenia' };
  return { krawedzie: malujKomorki(miasto.stan, K, lista, typ), ile: lista.length };
}

/**
 * Wykonuje polecenie. Polecenia:
 *  { typ: 'droga', ksztalt: 'prosta' | 'luk' | 'krzywa', punkty, klasa, dokladnie? } (`dokladnie` — końce już
 *  przyciągnięte przez narzędzie, np. do siatki: przyciąganie modułu tylko do 1,5 m) · { typ: 'usun', x, y } ·
 *  { typ: 'klasa', x, y, klasa } · { typ: 'rondo', x, y, ksztalt: 'kolo' | 'elipsa', obrot? } ·
 *  { typ: 'wylej', x, y, strefa } (WYLANIE z komórki pod punktem: stykające się komórki tej strony drogi w tym samym
 *  stanie, do skrzyżowań; `strefa` null — czyści) · { typ: 'prostokat', x0, y0, x1, y1, strefa } (PROSTOKĄT komórek
 *  strony komórki pod (x0, y0): kolumny i rzędy od–do) · { typ: 'zabudowa', strefa, styl } (styl zabudowy typu strefy,
 *  `STYLE_ZABUDOWY`; null — dawny układ) · { typ: 'budowla', rodzaj, x, y, obrot } (budowla osobna, `budowleBudowy.js`;
 *  'usun' w jej działce ją zdejmuje) · { typ: 'cofnij' }.
 * Zwraca { ok, blad?, zmiany: { kawalkiDrog: ['ix,iy'], strefy: { dodane, usuniete }, komorki: { dodane, usuniete }
 * (podpisy stron komórek z malowaniem — siatki obrazu), budowle: { dodane, usuniete } (obiekty budowli), drogi, ms } }.
 */
export function wykonaj(miasto, polecenie) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const st = miasto.stan;
  const przed = { wezly: st.wezly, krawedzie: st.krawedzie, ronda: st.ronda, licznikRond: st.licznikRond, zabudowa: st.zabudowa ?? null, osiedla: !!st.osiedla, budowle: st.budowle || [], licznikBudowli: st.licznikBudowli || 0, polaczenia: st.polaczenia || [], licznikPolaczen: st.licznikPolaczen || 0 };
  let po = null, blad = null;
  switch (polecenie?.typ) {
    case 'droga': {
      // poziomy dróg: `poziomy` [początek, koniec] (liczby całkowite POZIOMY.min…max; brak — grunt)
      const pz = polecenie.poziomy;
      if (pz && !(Array.isArray(pz) && pz.length === 2 && pz.every((v) => Number.isInteger(v) && v >= POZIOMY.min && v <= POZIOMY.max))) { blad = `poziomy drogi poza zakresem ${POZIOMY.min}…+${POZIOMY.max}`; break; }
      const lamana = lamanaDrogi(polecenie.ksztalt || 'prosta', polecenie.punkty || []), teren = miasto.teren;
      // PRAWDZIWY TEREN: poziom pod gruntem i wzgórze na trasie to przejazd przez wzgórze, z końcami na ziemi; nad wodą most
      const wTunelu = !!teren && !!pz && Math.min(...pz) < 0 && !!trasaPrzezWzgorze(teren, lamana, polecenie.klasa);
      const r = polozDroge(st, lamana, polecenie.klasa, { dokladnie: !!polecenie.dokladnie, z: pz && !wTunelu ? pz.map(zPoziomu) : null,
        mosty: teren ? (pts, zs) => (wTunelu && trasaPrzezWzgorze(teren, pts, polecenie.klasa)) || mostyNadWoda(teren, pts, zs, polecenie.klasa) : null });
      if (r.blad) blad = r.blad; else po = { ...przed, wezly: r.stan.wezly, krawedzie: r.stan.krawedzie };
      break;
    }
    case 'usun': {
      // buldożer w działce budowli osobnej (`budowleBudowy.js`) zdejmuje budowlę, nie drogę obok
      const bp = Number.isFinite(polecenie.x) && Number.isFinite(polecenie.y) ? budowlaPod(st, polecenie.x, polecenie.y) : null;
      if (bp) { po = { ...przed, budowle: przed.budowle.filter((q) => q !== bp) }; break; }
      const r = usunDroge(st, polecenie.x, polecenie.y, 40, { z: polecenie.z });
      if (r.blad) blad = r.blad; else po = { ...przed, wezly: r.stan.wezly, krawedzie: r.stan.krawedzie, ronda: r.ronda };
      break;
    }
    case 'klasa': {
      const r = zmienKlase(st, polecenie.x, polecenie.y, polecenie.klasa, 40, { z: polecenie.z });
      if (r.blad) blad = r.blad; else po = { ...przed, wezly: r.stan.wezly, krawedzie: r.stan.krawedzie };
      break;
    }
    case 'rondo': {
      const r = wstawRondo(st, polecenie.x, polecenie.y, polecenie.ksztalt || 'kolo', polecenie.obrot || 0);
      if (r.blad) blad = r.blad; else po = { ...przed, wezly: r.stan.wezly, krawedzie: r.stan.krawedzie, ronda: [...st.ronda, r.rondo], licznikRond: (st.licznikRond || 0) + 1 };
      break;
    }
    case 'wylej':
    case 'prostokat': {
      const r = malujPolecenie(miasto, polecenie, polecenie.strefa ?? null);
      if (r.blad) blad = r.blad; else po = { ...przed, krawedzie: r.krawedzie };
      break;
    }
    case 'zabudowa': {
      // styl zabudowy typu strefy (`STYLE_ZABUDOWY`): { typ: 'zabudowa', strefa: 'mieszkaniowa', styl: 'terranova-nowe' | null }
      const t = polecenie.strefa, s = polecenie.styl ?? null;
      if (!TYPY_STREF.includes(t)) { blad = `nieznany typ strefy „${t}”`; break; }
      if (s !== null && !(STYLE_ZABUDOWY[t] || []).includes(s)) { blad = `nieznany styl zabudowy „${s}” strefy ${t}`; break; }
      if ((st.zabudowa?.[t] ?? null) === s) { blad = 'ten styl zabudowy jest już ustawiony'; break; }
      const z = { ...(st.zabudowa || {}) };
      if (s === null) delete z[t]; else z[t] = s;
      po = { ...przed, zabudowa: Object.keys(z).length ? z : null };
      break;
    }
    case 'osiedla': {
      // drogi wewnętrzne stref: { typ: 'osiedla', wlacz: true | false }
      if (!!st.osiedla === !!polecenie.wlacz) { blad = polecenie.wlacz ? 'drogi osiedli są już włączone' : 'drogi osiedli są już wyłączone'; break; }
      po = { ...przed, osiedla: !!polecenie.wlacz };
      break;
    }
    case 'budowla': {
      // BUDOWLA OSOBNA (usługi i media): { typ: 'budowla', rodzaj, x, y, obrot } — miejsce z `dopasujBudowle` narzędzia
      const r = nowaBudowla(st, polecenie);
      if (r.blad) blad = r.blad; else po = { ...przed, budowle: [...przed.budowle, r.budowla], licznikBudowli: r.licznik };
      break;
    }
    case 'polaczenie': {
      // LINIA ENERGETYCZNA albo RURY: { typ: 'polaczenie', rodzaj: 'linia' | 'rury', p: [[x, y], …] } (`polaczeniaBudowy.js`)
      const r = nowePolaczenie(st, polecenie);
      // trasa, której nie da się postawić (za szeroka rzeka, słup w wodzie), odpada od razu
      const zla = r.blad || (miasto.teren ? geometriaTrasy(r.polaczenie, terenTrasy(miasto)).blad : null);
      if (zla) blad = zla; else po = { ...przed, polaczenia: [...przed.polaczenia, r.polaczenie], licznikPolaczen: r.licznik };
      break;
    }
    case 'usunPolaczenie': {
      if (!przed.polaczenia.some((q) => q.id === polecenie.id)) blad = 'nie ma takiego połączenia'; else po = { ...przed, polaczenia: przed.polaczenia.filter((q) => q.id !== polecenie.id) };
      break;
    }
    case 'cofnij': {
      const h = miasto.historia.pop();
      if (!h) blad = 'nie ma czego cofnąć'; else po = h;
      break;
    }
    default:
      blad = `nieznane polecenie „${polecenie?.typ}”`;
  }
  // skrzyżowania, których łata gruntu wyszłaby zepsuta (kąt ostry, za blisko) — polecenie odrzucone z opisem
  if (!blad && po && ['droga', 'usun', 'klasa', 'rondo', 'budowla'].includes(polecenie.typ)) {
    const problemy = (s) => [...problemySkrzyzowan(s), ...problemyRond(s), ...problemyPoziomow(s, miasto.teren?.baza), ...problemyBudowli({ ...s, cytadela: st.cytadela }), ...problemyTerenu(miasto.teren, s)];
    const stare = new Set(problemy(przed).map((p) => p.klucz));
    const nowe = problemy(po).filter((p) => !stare.has(p.klucz));
    if (nowe.length) blad = nowe[0].opis;
  }
  if (blad) return { ok: false, blad, zmiany: { kawalkiDrog: [], strefy: { dodane: [], usuniete: [] }, komorki: { dodane: [], usuniete: [] }, budowle: { dodane: [], usuniete: [] }, polaczenia: { dodane: [], usuniete: [] }, drogi: false, ms: 0 } };
  if (polecenie.typ !== 'cofnij') {
    miasto.historia.push(przed);
    if (miasto.historia.length > HISTORIA) miasto.historia.shift();
  }
  const kawalkiDrog = kawalkiZmianDrog(przed, po);
  const obrazPrzed = new Set(miasto.komorki ? miasto.komorki.strony.map((S) => S.obraz) : []);
  st.wezly = po.wezly; st.krawedzie = po.krawedzie; st.ronda = po.ronda; st.licznikRond = po.licznikRond;
  if (po.osiedla) st.osiedla = true; else delete st.osiedla;
  if (po.zabudowa) st.zabudowa = po.zabudowa; else delete st.zabudowa;          // bez stylu — stan bez pola (zapis jak dotąd)
  // budowle osobne: pola tylko, gdy są (miasto bez budowli — zapis jak dotąd)
  const budowle = zmianyBudowli(przed.budowle, po.budowle || []);
  if (po.budowle && po.budowle.length) st.budowle = po.budowle; else delete st.budowle;
  if (po.licznikBudowli) st.licznikBudowli = po.licznikBudowli; else delete st.licznikBudowli;
  const polaczenia = zmianyPolaczen(przed.polaczenia, po.polaczenia || []);
  if (po.polaczenia && po.polaczenia.length) st.polaczenia = po.polaczenia; else delete st.polaczenia;
  if (po.licznikPolaczen) st.licznikPolaczen = po.licznikPolaczen; else delete st.licznikPolaczen;
  const strefy = przelicz(miasto);
  const obrazPo = new Set(miasto.komorki.strony.map((S) => S.obraz));
  const komorki = { dodane: [...obrazPo].filter((k) => !obrazPrzed.has(k)), usuniete: [...obrazPrzed].filter((k) => !obrazPo.has(k)) };
  miasto.liczby.polecenia++;
  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  miasto.liczby.ostatnieMs = Math.round(ms * 10) / 10;
  return { ok: true, zmiany: { kawalkiDrog, strefy, komorki, budowle, polaczenia, drogi: kawalkiDrog.length > 0, ms: miasto.liczby.ostatnieMs } };
}

/** Teren dla `geometriaTrasy`: grunt (`wys` — po robotach, z obrazu; bez niego gładki teren), metry do wody i to, co stoi na trasie. */
export function terenTrasy(miasto, wys = null) {
  const T = miasto.teren;
  return { wys: wys || (T ? T.baza : () => 0), woda: T ? (x, y) => T.punkt(x, y).woda : () => Infinity, zajete: zajetoscTrasy(miasto.stan, miasto.stan.strefy.map((s) => strefaMiasta(miasto, s.klucz)?.strefa).filter(Boolean)) };
}

/** Strona komórek po podpisie obrazu (`zmiany.komorki`) albo null. */
export function stronaKomorek(miasto, obraz) {
  const K = miasto.komorki;
  const i = K ? K.wgObrazu.get(obraz) : undefined;
  return i === undefined ? null : K.strony[i];
}

/** Strefa i budynki stanu po kluczu: { strefa, budynki } albo null. */
export function strefaMiasta(miasto, klucz) {
  const w = miasto.pamiec.get(klucz);
  return w || null;
}

// ------------------------------------------------------------------------------------------------ grunt

/**
 * PLAN RĘCZNY dla `gruntMiasta` (`src/game/cityPlan/grunt/gruntMiasta.js`): te same pola co plan generowany, z drogami
 * i rondami gracza; plac planu ściśnięty do 2 m pod wieżą cytadeli (cokół to bryła 3D), raster oczek bez zabudowy
 * (strefa „osiedla” — latarnie ulic jak w osiedlach), bez morza, rzeki, celów, kolei i węzłów. `R` — zasięg terenu [m].
 * `okno` { x0, y0, x1, y1 } — tylko
 * drogi, których ramka sięga okna powiększonego o `ZAPAS_OKNA_GRUNTU` (z wszystkimi ramionami ich węzłów): siatki
 * kawałków w oknie wychodzą takie same jak z całego grafu (łata skrzyżowania zależy od ramion węzła, podział drogi na
 * kawałki — od całej krawędzi), a koszt `gruntMiasta` nie rośnie z wielkością miasta. PRZEJŚCIA KLAS (`przejsciaStanu`,
 * można podać gotowe w `przejscia`): krawędzie zwężenia wypadają z planu, krawędź cięcia zostaje od punktu cięcia
 * (węzeł `koniec` — płaskie ucięcie, zwężenie rysuje `dodatkiDrog`).
 */
export function planGruntu(miasto, { R = 8000, okno = null, przejscia = null, ronda = null, stan = null } = {}) {
  // poziomy dróg: tylko drogi w gruncie (`widokGruntu` — bez poziomów to ten sam stan); `stan` — inny widok (obraz poziomów)
  const st = stan || widokGruntu(miasto.stan);
  const N = Math.ceil(R / 180) + 2, W = 2 * N + 1;
  const uzycie = new Uint8Array(W * W).fill(UZYCIA.indexOf('poza'));
  const strefa = new Uint8Array(W * W).fill(STREFY.indexOf('osiedla'));
  const dzialka = new Int32Array(W * W).fill(-1), dzielnica = new Int32Array(W * W).fill(-1);
  // krawędzie w oknie (+ zapas) i wszystkie krawędzie ich węzłów
  let wybrane = st.krawedzie.map((_, i) => i);
  if (okno) {
    const Z = ZAPAS_OKNA_GRUNTU, x0 = okno.x0 - Z, y0 = okno.y0 - Z, x1 = okno.x1 + Z, y1 = okno.y1 + Z;
    const wez = new Set();
    for (const k of st.krawedzie) {
      const A = st.wezly[k.a], B = st.wezly[k.b];
      if (Math.max(A.x, B.x) < x0 || Math.min(A.x, B.x) > x1 || Math.max(A.y, B.y) < y0 || Math.min(A.y, B.y) > y1) continue;
      wez.add(k.a); wez.add(k.b);
    }
    wybrane = wybrane.filter((i) => wez.has(st.krawedzie[i].a) || wez.has(st.krawedzie[i].b));
  }
  // przejścia klas: krawędzie zwężenia poza planem, krawędź cięcia przycięta (przedział parametru)
  const wypada = new Set(), przedzial = new Map();
  const tnij = ({ e, u0, u1 }) => { const pr = przedzial.get(e) || [0, 1]; przedzial.set(e, [Math.max(pr[0], Math.min(u0, u1)), Math.min(pr[1], Math.max(u0, u1))]); };
  for (const p of przejscia || przejsciaStanu(st)) {
    for (const e of p.usuniete) wypada.add(e);
    if (p.ciecie) tnij(p.ciecie);
  }
  // ronda: pierścień i końce wlotów rysuje `dodatkiDrog` (jedna jezdnia okrężna, naroża wlotów)
  const pr = przycinanieRond(st, ronda || rondaStanu(st));
  for (const e of pr.usuniete) wypada.add(e);
  for (const c of pr.ciecia) tnij(c);
  const mapaW = new Map();
  const wezly = [];
  const idW = (n) => { let v = mapaW.get(n); if (v === undefined) { v = wezly.length; mapaW.set(n, v); const w = st.wezly[n]; wezly.push({ id: v, x: w.x, y: w.y, typ: w.typ }); } return v; };
  const ciecie = (x, y) => { const v = wezly.length; wezly.push({ id: v, x, y, typ: 'koniec' }); return v; };
  const krawedzie = [];
  for (const i of wybrane) {
    if (wypada.has(i)) continue;
    const k = st.krawedzie[i], A = st.wezly[k.a], B = st.wezly[k.b];
    const [lo, hi] = przedzial.get(i) || [0, 1];
    if (hi - lo < 1e-4) continue;
    const pA = [A.x + (B.x - A.x) * lo, A.y + (B.y - A.y) * lo], pB = [A.x + (B.x - A.x) * hi, A.y + (B.y - A.y) * hi];
    // krawędź od punktu cięcia (współrzędna wzoru s liczy się od niego — kreski i latarnie ciągną się ze zwężenia)
    let a, b;
    if (lo > 1e-9) { a = ciecie(pA[0], pA[1]); b = hi < 1 - 1e-9 ? ciecie(pB[0], pB[1]) : idW(k.b); }
    else if (hi < 1 - 1e-9) { a = ciecie(pB[0], pB[1]); b = idW(k.a); }
    else { a = idW(k.a); b = idW(k.b); }
    const Pa = wezly[a], Pb = wezly[b];
    krawedzie.push({ id: krawedzie.length, a, b, klasa: k.klasa, szer: KLASY_DROG[k.klasa].szer, dl: r2(Math.hypot(Pb.x - Pa.x, Pb.y - Pa.y)), poziom: 0, linia: k.pierscien ? -6 : -1, most: false, teren: false });
  }
  const c = st.cytadela;
  return {
    R, obrys: new Array(64).fill(1),
    brzeg: { morze: false, s: [1, 0], d: null }, rzeka: null,
    siatka: { u: [1, 0], v: [0, 1], oczko: [250, 180], ulica: 26, linie: null },
    oczka: { N, W, uzycie, strefa, dzielnica, dzialka },
    dzialki: [], cele: [], wezly: [], mosty: [], arterie: [], wyloty: [],
    kolej: { h: 24, linie: [], stacje: [] },
    plac: c ? { x: c.x, y: c.y, rDrogi: 30.5, r: 0 } : { x: 1e7, y: 1e7, rDrogi: 30.5, r: 0 },
    drogi: { wezly, krawedzie, klasy: KLASY_DROG },
    ronda: (st.ronda || []).map((r) => ({ x: r.x, y: r.y, typ: r.typ, a: r.a, b: r.b, obrot: r.obrot, pas: r.pas })),
    strefyZabudowy: []
  };
}

/**
 * Teren za miastem jako łąka: rodzaj `teren` z ρ = 0,5 (trawa jak w obrysie miasta generowanego, bez pól uprawnych —
 * plan ręczny ma obrys 1 m, więc `gruntMiasta` dałby wszędzie pola). Zmienia dane kawałków w miejscu.
 */
export function terenJakoLaka(dane) {
  for (const k of dane.kawalki) {
    const p = k.pow;
    for (let i = 0; i < p.length; i += 4) if (p[i] === RODZ.teren) p[i + 3] = 0.5;
  }
  return dane;
}

/**
 * GRUNT STREFY (kawałki jak `gruntMiasta`): płyta strefy na wysokości chodnika (+5 mm) z rodzajem typu (trawnik, bruk,
 * beton, płyty), lico krawężnika tam, gdzie strefa nie styka się z drogą; mieszkaniowa i biurowa — z wypełnieniami
 * między budynkami (`wypelnienia.js`: trawnik / płyty, place zabaw, place, ogrody, ścieżki, fartuchy chodników wokół
 * elementów pierzei). Zwraca { kawalki, liczby }.
 */
export function gruntStrefy(strefa, budynki, { ziarno = 0, wypelnienia = true, katalog = null, gatunki = null, handel = false, stan = null, domyDrog = budynki, rabaty = 0 } = {}) {
  const T = STREFY_BUDOWY[strefa.typ];
  // OSIEDLE Z DROGAMI: wypełnienia omijają drogi, a przy podanym `stan` (ulice miasta) dochodzi ich siatka, latarnie i ławki. `domyDrog` — domy, z
  // których liczą się drogi: w trakcie przebudowy strefy także stare, które jeszcze stoją
  const siec = wersjaDrog(strefa.klucz) ? siecOsiedla(strefa, domyDrog) : null;
  const drogi = siec && stan ? siatkaStrefy(stan, strefa, domyDrog, ziarno) : null;
  const zDrogami = (g) => {
    if (!drogi) return g;
    // wiata i donica z drzewem stoją za chodnikiem: wypełnienia nic tam nie stawiają, a w donicy rośnie małe drzewo miasta
    const duze = drogi.propy.filter((p) => p.rodzina === 'wiata' || (p.rodzina === 'donica_uliczna' && p.wariant === 2)), wolne = (p) => !duze.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < (q.rodzina === 'wiata' ? 16 : 5));
    const drzewka = gatunki ? duze.filter((q) => q.rodzina !== 'wiata').map((q) => { const w = gatunki.wpisy[gatunki.wg.brzoza.wpisy[Math.floor(q.ziarno * 7) % gatunki.wg.brzoza.wpisy.length]]; return { rodzina: 'las', gatunek: 'brzoza', wariant: w.wariant, x: q.x, y: q.y, z: q.z + 0.5, kat: 6.283 * q.ziarno, skala: (3.6 + 0.8 * q.ziarno) / w.wysokosc, ziarno: q.ziarno }; }) : [];
    return { ...g, kawalki: [...g.kawalki, ...drogi.kawalki], propy: [...(duze.length ? (g.propy || []).filter(wolne) : g.propy || []), ...drogi.propy, ...drzewka], liczby: { ...g.liczby, drogi: drogi.liczby } };
  };
  /** Płyta strefy bez dróg osiedla i dróg stref z tyłu (`przejazdy`): na zboczu trawnik przebijałby asfalt, a z daleka migotał pod chodnikiem. */
  const plyta = () => { const tr = naTrojkaty(strefa.ksztalt, { tol: 0.05 }); return drogi ? plytaBezDrog(tr, [...drogi.dziury, ...(strefa.przejazdy || []).map((q) => prostokat4(q.x, q.y, q.obrot, q.dl, q.gl - 0.12))]) : tr; };
  // LAS I WYPEŁNIENIA (strona budowy, przycisk „Las i wypełnienia: tak”, 2026-12-09): `katalog` — rzuty propów zestawu,
  // `gatunki` — drzewa gatunków (`rodzina: 'las'` w `propy`), `handel` — wypełnienia także w strefie handlowej (płyty
  // placu miejskiego: poziom ≥ 3); wynik dokłada `propy`. Bez opcji — jak dotąd (te same kawałki).
  if (wypelnienia && (strefa.typ === 'mieszkaniowa' || strefa.typ === 'biurowa' || (handel && strefa.typ === 'handlowa'))) {
    // handel i biura w osiedlu z drogami: plac dochodzi do samych domów, bez osobnych opasek (`WYS_WYPELNIEN`)
    const rowno = !!siec && strefa.typ !== 'mieszkaniowa';
    const pozycje = budynki.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, rzut: [b.dl, b.gl], luk: b.luk || null, strefa: strefa.klucz, rola: b.rola === 'dzialka' ? 'pierzeja' : b.rola, lz: b.luk && !rowno ? 'pierzeja' : undefined }));
    if (siec) pozycje.push(...przeszkodyDrog(siec, strefa.klucz, strefa.przejazdy));
    const poziom = strefa.typ === 'mieszkaniowa' ? strefa.poziom : Math.max(3, strefa.poziom);
    // przy drogach osiedla chodnik musi się odcinać od reszty: mieszkania stoją na trawniku na każdym poziomie, handel i biura na kamiennych płytach
    const uk = { pozycje, wypelnienia: { kwartaly: [], strefy: [{ id: strefa.klucz, ksztalt: strefa.ksztalt, poziom, ...(drogi ? { plyta: plyta(), nawierzchnia: strefa.typ === 'mieszkaniowa' ? 'trawnik' : 'plac_kamien' } : {}) }], szablony: {} } };
    const PW = rowno ? { ...WYPELNIENIA_OSIEDLA, z: WYS_WYPELNIEN.plac } : siec ? WYPELNIENIA_OSIEDLA : WYPELNIENIA;      // `rabaty` — promień modelu rabaty: strona rysuje kwiaty zamiast wzoru gruntu
    const w = wypelnieniaMiasta(uk, { katalog, ziarno: (ziarno ^ hashKlucza(strefa.klucz)) | 0, plan: null, kamera: [0, -1], gatunki, P: rabaty ? { ...PW, rabaty: { ...PW.rabaty, model: rabaty } } : PW });
    dodajLico(w.dane, strefa);
    return zDrogami({ kawalki: w.dane.kawalki, liczby: w.liczby, propy: w.propy });
  }
  const B = new Bufor(KAWALEK);
  let tr;
  try { tr = plyta(); } catch { return { kawalki: [], liczby: {} }; }
  if (tr.indeksy.length) {
    const rodzaj = RODZ[T.grunt] ?? RODZ.plyta;
    B.zacznij('grunt', tr.pozycje[0], tr.pozycje[1]).pedzel(rodzaj, null, 0);
    const v = [];
    for (let q = 0; q < tr.pozycje.length; q += 2) v.push(B.v(tr.pozycje[q], tr.pozycje[q + 1], WYS.plyta + 0.005, 0, 0, 1, tr.pozycje[q], tr.pozycje[q + 1]));
    for (let q = 0; q < tr.indeksy.length; q += 3) B.t(v[tr.indeksy[q]], v[tr.indeksy[q + 1]], v[tr.indeksy[q + 2]]);
  }
  const dane = { kawalki: B.wynik() };
  dodajLico(dane, strefa);
  return zDrogami({ kawalki: dane.kawalki, liczby: { trojkaty: B.trojkaty } });
}

/** Lico krawężnika strefy (0 → wysokość płyty) na kawałkach obrysu poza frontem (strefa obok trawy terenu). */
function dodajLico(dane, strefa) {
  let pier;
  try { pier = naWielokaty(strefa.ksztalt, { tol: 0.05 }); } catch { return; }
  const B = new Bufor(KAWALEK);
  for (const r of pier) {
    const p = r.p;
    for (let i = 0; i < p.length; i++) {
      const A = p[i], C = p[(i + 1) % p.length];
      const mx = (A[0] + C[0]) / 2, my = (A[1] + C[1]) / 2;
      if (odlKsztaltu(strefa.front, mx, my) <= -13) continue;      // przy drodze: chodnik na tej samej wysokości
      B.zacznij('grunt', mx, my).pedzel(RODZ.kraweznik);
      B.sciana(A[0], A[1], C[0], C[1], 0, WYS.plyta + 0.005, 0, WYS.plyta + 0.005, -1);
    }
  }
  const lico = B.wynik();
  dane.kawalki = scalKawalki([...dane.kawalki, ...lico]);
}

/** Skleja kawałki o tej samej warstwie i położeniu (pozycje względem rogu kawałka). */
export function scalKawalki(lista) {
  const m = new Map();
  for (const k of lista) {
    const kl = `${k.warstwa}|${k.ix},${k.iy}`;
    if (!m.has(kl)) m.set(kl, []);
    m.get(kl).push(k);
  }
  const out = [];
  for (const [, grupa] of [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (grupa.length === 1) { out.push(grupa[0]); continue; }
    let nV = 0, nI = 0;
    for (const k of grupa) { nV += k.pozycje.length / 3; nI += k.indeksy.length; }
    const pozycje = new Float32Array(nV * 3), normalne = new Float32Array(nV * 3), pow = new Float32Array(nV * 4), noc = new Float32Array(nV * 4);
    const indeksy = nV > 65535 ? new Uint32Array(nI) : new Uint16Array(nI);
    let v0 = 0, i0 = 0;
    for (const k of grupa) {
      pozycje.set(k.pozycje, v0 * 3); normalne.set(k.normalne, v0 * 3); pow.set(k.pow, v0 * 4); noc.set(k.noc, v0 * 4);
      for (let q = 0; q < k.indeksy.length; q++) indeksy[i0 + q] = k.indeksy[q] + v0;
      v0 += k.pozycje.length / 3; i0 += k.indeksy.length;
    }
    const g = grupa[0];
    out.push({ warstwa: g.warstwa, ix: g.ix, iy: g.iy, ox: g.ox, oy: g.oy, pozycje, normalne, pow, noc, indeksy });
  }
  return out;
}

function hashKlucza(s) { let h = 2166136261; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); } return h | 0; }

/** Ramka strefy (z obrysu). */
export function ramkaStrefy(strefa) {
  let pier;
  try { pier = naWielokaty(strefa.ksztalt, { tol: 0.25 }); } catch { return null; }
  const pts = pier.flatMap((r) => r.p);
  return pts.length ? ramkaPunktow(pts) : null;
}

/** Liczby miasta do panelu i narzędzi. */
export function liczbyMiasta(miasto) {
  const st = miasto.stan;
  const wgTypu = Object.fromEntries(TYPY_STREF.map((t) => [t, 0]));
  for (const s of st.strefy) wgTypu[s.typ]++;
  let dlugosc = 0;
  for (const k of st.krawedzie) { const A = st.wezly[k.a], B = st.wezly[k.b]; dlugosc += Math.hypot(B.x - A.x, B.y - A.y); }
  let komorki = 0, malowane = 0;
  for (const S of miasto.komorki?.strony || []) S.geo.kol.forEach((kol, c) => { for (let j = 0; j < kol.ist.length; j++) if (kol.ist[j]) { komorki++; if (S.kody[c][j] !== '-') malowane++; } });
  return {
    wezly: st.wezly.length, krawedzie: st.krawedzie.length, drogiKm: +(dlugosc / 1000).toFixed(2), ronda: st.ronda.length,
    strefy: st.strefy.length, strefyWgTypu: wgTypu, budynki: st.budynki.length, komorki, malowane, stronyKomorek: miasto.komorki?.strony.length || 0,
    historia: miasto.historia.length, pamiec: miasto.pamiec.size, ...miasto.liczby
  };
}

export { KLASY_BUDOWY, TYPY_STREF, STREFY_BUDOWY };
