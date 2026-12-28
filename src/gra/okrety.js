// ============================================================
// NOWA GRA — OKRĘTY NA SZKIELECIE: dane, fizyka w workerze, lustro na stronie (wzór `dema/statki-szkielet.js`).
//
// Źródło prawdy: `ScenaSzkieletu` w workerze (`src/okrety-szkielet/fizyka.worker.js`), krok 60 Hz. Strona trzyma
// LUSTRO (druga `ScenaSzkieletu` z tych samych danych) i wkłada w nie migawkę każdego kroku, gdy zegar strony dojdzie
// do jego chwili (`FizykaZdalna`, wyprzedzenie 2 kroki); obraz interpoluje między krokami (alpha). Ciężki krok (taran)
// spowalnia świat, nie obraz.
// Scena jak demo: gracz Atlas, kukły w rzędzie (Bellator, frachtowiec TN, Iron Skull — `KUKLY`), tryb kukieł
// „działające” (domyślny dema; K — wraki), taran „wgryzanie”, masy z gry, sprężystość i zderzenia odłamków włączone
// (domyślne dema po ocenie użytkownika 12-13); SZKIELET RZADKI z Blendera (`<model>/rzadki/`, decyzja użytkownika 12-13:
// „rzadki z Blendera wyszedł OK” — domyślny w grze, w demie przełącznik; okręt bez plików rzadkich zostaje przy pełnym).
// Układ fizyki: wokół POCZĄTKU (`src/gra/uklad.js`); przeliczenie do sceny i gry tylko tam.
//
// CZYSTY RDZEŃ (decyzja użytkownika 2026-12-13, plan § 4): rdzeń symulacji (`src/okrety-szkielet/**`) bez three, DOM
// i okna; strona rozmawia z nim WYŁĄCZNIE przez kanał workera (`FizykaZdalna`):
//   ROZKAZY (strona → rdzeń): `kroki` z wejściem lotu (stery gracza: naprzod, wstecz, lewo, prawo, bokL, bokP, gora,
//   dol, dziobGora, dziobDol, beczkaL, beczkaP, dopalacz — kopia `F.stery`, nigdy zapis do lustra),
//   `rozkaz`: reset, taranuj(v, strona), ustawKukly(tryb),
//   ustawGracza(x, y, z, yaw, vx, vy, vz, R) (narzędzia), pierscienie(lista),
//   strzelSwiat(bron, ox, oy, oz, dx, dy, dz) — początek i kierunek w układzie fizyki.
//   MIGAWKA (rdzeń → strona): pakiet kroku i paczka (`src/okrety-szkielet/migawka.js`) wkładane w LUSTRO — obraz, HUD
//   i hak narzędzi tylko je czytają. Jedyne metody lustra, które woła strona, to jego przebudowa w protokole kanału
//   (konstrukcja z tymi samymi opcjami co worker, `reset` przy wyniku rozkazu reset) i odbiór list zmian płyt przez
//   obraz (`stan.wezBrud`, `wezLotBrud`) — lista w regule `gra-3d`, „Granica rdzenia”.
// ============================================================
import { daneModelu, pudlaTaranu, ScenaSzkieletu, DT } from '../okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, GRACZ, GRACZ_ZAPASOWY, KUKLY, plikiModelu } from '../okrety-szkielet/modele.js';
import { parsujGlb } from '../okrety-szkielet/obraz/glb.js';
import { FizykaZdalna } from '../okrety-szkielet/fizykaZdalna.js';
import { zastosujFloty } from '../okrety-szkielet/swiat/floty.js';
import { ustawPierscienie } from '../okrety-szkielet/pierscienie/stan.js';
import { ustawRuchRingu } from '../okrety-szkielet/ruchRingu/stan.js';
import { BRONIE } from '../okrety-szkielet/plyty/bron.js';

export const PRZELACZNIK_GRODZI = {
  id: 'grodzieBellatora', nazwa: 'Grodzie Bellatora', krotko: 'grodzie', tryb: 'przeladuj', domyslna: 'wl',
  opis: 'Po zerwaniu pancerza widać cienkie ściany z rurami, przewodami i włazami. Dalszy ostrzał może je wyrwać.',
  opcje: [{ wartosc: 'wl', etykieta: 'włączone' }, { wartosc: 'wyl', etykieta: 'wyłączone' }]
};

/** Najwięcej kroków fizyki na klatkę obrazu (zatkana klatka — świat zwalnia zamiast lawiny kroków). */
export const KROKI_NA_KLATKE = 2;

async function pobierz(url, typ) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return typ === 'json' ? r.json() : r.arrayBuffer();
}
async function jest(url) {
  try { const r = await fetch(url, { method: 'HEAD' }); return r.ok && !/text\/html/.test(r.headers.get('content-type') || ''); } catch { return false; }
}

/** Opcje sceny fizyki nowej gry (domyślne dema — `dema/statki-szkielet.js` — poza szkieletem: rzadki). */
export function opcjeSceny(graczKlucz, kukly, pudlaT, trybKukiel = 'dzialajace') {
  return { gracz: graczKlucz, kukly, pudlaT, stezenia: true, siatka: 'pelna', tryb: 'okret', trybKukiel,
    stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: 'rzadki', grunt: 'ustepuje' };
}

/** Wybór superkapitałów dla AI. Oba modele są też dostępne dla gracza. */
export const PRZELACZNIK_SUPERKAPITALU = Object.freeze({
  id: 'superkapitalBitwy', nazwa: 'Superkapitał w bitwie testowej', krotko: 'superkapitał', tryb: 'przeladuj', domyslna: 'nie',
  opis: 'Wybierz, które superkapitały udostępnić w panelu bitwy pod [. Okręt gracza jest na liście także bez tego wyboru.',
  opcje: Object.freeze([['nie', 'bez nich'], ['augusta-tn', 'Augusta'], ['olimp-mars', 'Olimp'], ['oba', 'oba']].map(([wartosc, etykieta]) => Object.freeze({ wartosc, etykieta })))
});
const SUPERKAPITALY = Object.freeze(['augusta-tn', 'olimp-mars']);

/**
 * Pliki wszystkich modeli, także okrętów dodawanych z panelu flot dopiero w biegu, i taranu-bryły. `potrzebne` — klucze dużych
 * modeli `naZyczenie`, które ta gra ma wczytać (okręt gracza, superkapitał w bitwie testowej).
 */
export async function wczytajModele(postep = () => {}, probne = false, potrzebne = [], grodzieBellatora = true) {
  const t0 = performance.now(), uwagi = [];
  postep('okręty: szkielety, płyty, modele…');
  const naZyczenie = (k) => potrzebne.includes(k) || (potrzebne.includes('oba') && SUPERKAPITALY.includes(k));
  const klucze = Object.keys(MODELE_SZKIELETU).filter((k) => (probne || !MODELE_SZKIELETU[k].probny) && (!MODELE_SZKIELETU[k].naZyczenie || naZyczenie(k)));
  const surowe = {};
  await Promise.all(klucze.map(async (k) => {
    const p = plikiModelu(k, grodzieBellatora);
    if (!(await Promise.all([jest(p.szkielet), jest(p.plyty), jest(p.glb)])).every(Boolean)) { uwagi.push(`brak plików modelu ${k}`); return; }
    const maRzadki = (await Promise.all([jest(p.rzadki.szkielet), jest(p.rzadki.plyty)])).every(Boolean);
    const [sj, pj, ab, sjR, pjR] = await Promise.all([pobierz(p.szkielet, 'json'), pobierz(p.plyty, 'json'), pobierz(p.glb),
      maRzadki ? pobierz(p.rzadki.szkielet, 'json') : null, maRzadki ? pobierz(p.rzadki.plyty, 'json') : null]);
    surowe[k] = { sj, pj, ab, rzadki: maRzadki ? { sj: sjR, pj: pjR } : null };
  }));
  const abTaran = await pobierz(plikiModelu('bellator', grodzieBellatora).taran);
  postep('okręty: szkielety, partie płyt, mapy wysokości…');
  await new Promise((ok) => setTimeout(ok, 0));
  const modele = {};
  for (const [k, r] of Object.entries(surowe)) {
    modele[k] = daneModelu(r.sj, r.pj, parsujGlb(r.ab), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: r.rzadki });
  }
  return { surowe, modele, glbT: parsujGlb(abTaran), uwagi, ms: Math.round(performance.now() - t0) };
}

/**
 * Fizyka okrętów: lustro + worker. haki: { poKroku(), poResecie(), poStrzale(wynik, bronId, bron, o), blad(t), swiatStoi() }.
 * Zwraca obiekt sterujący (krok klatki, rozkazy).
 */
export function utworzFizyke(dane, haki) {
  const { surowe, modele, glbT } = dane;
  const graczKlucz = modele[haki.okretGracza] ? haki.okretGracza
    : modele[GRACZ] ? GRACZ : (modele[GRACZ_ZAPASOWY] ? GRACZ_ZAPASOWY : null);
  const kukly = KUKLY.filter((k) => modele[k]);
  if (!kukly.length) throw new Error('brak danych żadnej kukły (Bellator)');
  const opcje = opcjeSceny(graczKlucz, kukly, pudlaTaranu(glbT));
  const ustawienia = { zderzeniaOdlamkow: true, sprezystosc: true };
  // LUSTRO: te same dane, opcje i ustawienia co scena workera (identyczne struktury pod migawkę); nigdy nie liczy kroku
  // (`lustro` — okręty bez punktów styku, pary styku z migawki: okręt dodany w biegu kosztuje stronę ~2 ms mniej)
  const fiz = new ScenaSzkieletu(modele, { ...opcje, lustro: true });
  fiz.zderzeniaOdlamkow = ustawienia.zderzeniaOdlamkow;
  fiz.ustawSprezystosc(ustawienia.sprezystosc);
  const w = new Worker(new URL('../okrety-szkielet/fizyka.worker.js', import.meta.url), { type: 'module' });
  const F = {
    fiz, opcje, akumulator: 0, krokiOstatnio: 0, czasStosowania: 0,
    /** Stery gracza wysyłane z rozkazem kroków (strona nie pisze `fiz.wejscie` lustra). */
    stery: { naprzod: false, wstecz: false, lewo: false, prawo: false, bokL: false, bokP: false, gora: false, dol: false, dopalacz: false },
    zdalna: null,
    /** Ostatni wynik strzału (hak harnessu). */
    ostatniStrzal: null, ostatniTaran: null,
    /** Słuchacze zmiany listy okrętów (dodanie / usunięcie w biegu, reset) — obraz, moduły kroków. */
    naZmianeOkretow: []
  };
  const zmianaOkretow = (co) => { for (const f of F.naZmianeOkretow) { try { f(co); } catch (e) { haki.blad?.(`zmiana okrętów: ${e?.stack || e}`); } } };
  F.zdalna = new FizykaZdalna(w, fiz, {
    poKroku: () => haki.poKroku?.(F.stery),
    // lustro wykonuje te same zmiany świata co worker, z tymi samymi argumentami (te same id i kolejność okrętów)
    przedWynikiem: (nazwa, m) => {
      if (nazwa === 'reset') fiz.reset(m.args[0]);
      else if (nazwa === 'zmienOkretGracza' && m.wynik) fiz.zmienOkretGracza(...m.args);
      else if (nazwa === 'floty') zastosujFloty(fiz, m.wynik);
      else if (nazwa === 'dodajOkret') { const t0 = performance.now(); fiz.dodajOkret(...m.args); F.czasLustraDodania = performance.now() - t0; }
      else if (nazwa === 'usunOkret') fiz.usunOkret(m.args[0]);
      else if (nazwa === 'pierscienie') ustawPierscienie(fiz, m.args[0]);
      else if (nazwa === 'ruchRingu' && (m.wynik || !m.args[0])) ustawRuchRingu(fiz, m.args[0]);
    },
    poWyniku: (nazwa, wynik) => {
      if (nazwa === 'reset' || (nazwa === 'floty' && wynik.odNowa)) { haki.poResecie?.(); zmianaOkretow('reset'); }
      else if (nazwa === 'zmienOkretGracza' && wynik) { opcje.gracz = fiz.kluczGracza; zmianaOkretow('gracz'); }
      else if (nazwa === 'floty' && !wynik.blad) zmianaOkretow('floty');
      else if (nazwa === 'dodajOkret' || nazwa === 'usunOkret') zmianaOkretow(nazwa);
      else if (nazwa === 'taranuj') { F.ostatniTaran = wynik; haki.poTaranie?.(wynik); }
      else if (nazwa === 'ustawGracza') haki.poTaranie?.(wynik);    // skok pozy: rama obrazu bez interpolacji ze starego miejsca
    },
    blad: (t) => haki.blad?.(t),
    swiatStoi: () => !!haki.swiatStoi?.()
  }, { wyprzedzenie: 2 });
  const doWorkera = {};
  for (const [k, r] of Object.entries(surowe)) if (modele[k]) doWorkera[k] = { sj: r.sj, pj: r.pj, ab: r.ab, meta: { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: r.rzadki } };
  F.zdalna.init(doWorkera, opcje, ustawienia);

  /** Kroki tej klatki (zegar strony, najwyżej KROKI_NA_KLATKE) → alpha obrazu. dt — czas gry klatki [s]. */
  F.klatka = (dt, wejscie) => {
    let n = 0;
    const t0 = performance.now();
    if (dt > 0) {
      F.akumulator += dt;
      Object.assign(F.stery, wejscie);
      while (F.akumulator >= DT && n < KROKI_NA_KLATKE && F.zdalna.maKrok()) { F.zdalna.krok(); F.akumulator -= DT; n++; }
      F.zdalna.zamow(F.stery);
      if (F.akumulator > DT) F.akumulator = DT;
    }
    F.krokiOstatnio = n;
    F.czasStosowania = performance.now() - t0;
    return dt > 0 ? Math.min(1, F.akumulator / DT) : 1;
  };
  F.zmienOkretGracza = (klucz, wyposazenie) => F.zdalna.rozkaz('zmienOkretGracza', klucz, wyposazenie);
  F.reset = () => F.zdalna.rozkaz('reset', { stezenia: true, siatka: 'pelna', masy: 'gra', szkielet: opcje.szkielet });
  F.taranuj = (v = 300, strona = 'prawa') => F.zdalna.rozkaz('taranuj', v, strona);
  /** Gracz w miejscu (układ fizyki); prędkość i orientacja (macierz 3 × 3 wierszami) opcjonalne — narzędzia, wybór startu. */
  F.ustawGracza = (x, y, z, yaw = Math.PI / 2, vx = 0, vy = 0, vz = 0, R = null) => F.zdalna.rozkaz('ustawGracza', x, y, z, yaw, vx, vy, vz, R);
  /**
   * Pierścienie planet: `ustaw(lista)` — obiekty `pierscienieSwiata` z (x, y) w układzie fizyki → Promise. Lustro:
   * `F.fiz.pierscienie` — `zbite` (Set `ip:k,i,j,m`), `wersja`, `zdarzenia` ostatniego kroku (czytaj w haku kroku).
   */
  F.pierscienie = { ustaw: (lista) => F.zdalna.rozkaz('pierscienie', lista) };
  F.ustawKukly = (t) => F.zdalna.rozkaz('ustawKukly', t);
  /** Okręt w biegu (klucz modelu, miejsce w układzie fizyki: { x, y, z, kurs, vx, vy, vz, dzialajacy, strona, ai }) → Promise id. */
  F.dodajOkret = (klucz, miejsce) => F.zdalna.rozkaz('dodajOkret', klucz, miejsce);
  /** Obie strony w jednym rozkazie → plan rozmieszczenia albo { blad }. */
  F.floty = (sklad) => F.zdalna.rozkaz('floty', sklad);
  /** Usunięcie okrętu w biegu (gracz zostaje) → Promise true / false. */
  F.usunOkret = (id) => F.zdalna.rozkaz('usunOkret', id);
  /** Walka (rozkazy bez wyniku, z najbliższym krokiem): cel okrętu i spust grupy. */
  F.celuj = (id, cel) => F.zdalna.wKrokach('celuj', id, cel);
  F.ogien = (id, grupa, trzymaj, cel) => F.zdalna.wKrokach('ogien', id, grupa, trzymaj, cel);
  /** AI okrętów (krok 5, rozkaz bez wyniku, z najbliższym krokiem): wlacz, wszystkie, kukly, ustawienia, strona (`ai/ai.js`). */
  F.ai = (nazwa, ...a) => F.zdalna.wKrokach('ai', nazwa, ...a);
  /** Wnętrzności okrętów wł. / wył. (rdzeń reaktora, silniki, śmierć — `wnetrznosci/`; rozkaz bez wyniku, przeżywa reset). */
  F.wnetrznosci = (wl) => F.zdalna.wKrokach('wnetrznosci', !!wl);
  /** Zderzenia dużych okrętów i rozbicie o grunt: 'kruche' | 'sztywne' (`ZDERZENIA_KRUCHE`; rozkaz bez wyniku, przeżywa reset). */
  F.zderzenia = (t) => F.zdalna.wKrokach('zderzenia', t === 'sztywne' ? 'sztywne' : 'kruche');
  F.lamanie = (t) => F.zdalna.wKrokach('lamanie', t);
  /** Grunt i woda planety: 'ustepuje' (kadłub się w nie wbija) | 'sztywny' (dawne; rozkaz bez wyniku, przeżywa reset). */
  F.grunt = (t) => F.zdalna.wKrokach('grunt', t === 'sztywny' ? 'sztywny' : 'ustepuje');
  /** Opór powietrza nad planetą: 'nowy' (`oporPowietrza.js`) | 'dawny' (rozkaz bez wyniku, przeżywa reset). */
  F.opor = (t) => F.zdalna.wKrokach('opor', t === 'dawny' ? 'dawny' : 'nowy');
  /** Zestrzelone okręty nad planetą: 'rozpad' (`spadanie.js`) | 'dawne' (rozkaz bez wyniku, przeżywa reset). */
  F.spadanie = (t) => F.zdalna.wKrokach('spadanie', t === 'dawne' ? 'dawne' : 'rozpad');
  /**
   * Nastawy zasięgu broni (`{ zasiegDzial, zasiegRakiet, predkosc }`, `walka/bronie.js`): worker z najbliższym krokiem,
   * lustro od razu (odczyt strony — grupy broni, kokpit; lustro nie liczy kroku). → nastawy lustra.
   */
  F.nastawyWalki = (n) => { F.zdalna.wKrokach('nastawyWalki', n); return fiz.walka.ustawNastawy(n); };
  // kierowanie ogniem (`walka/automat.js`) — tylko worker; lustro dostaje skutek migawką (maska, cel wieży, salwa)
  F.autoGrup = (id, maska) => F.zdalna.wKrokach('autoGrup', id, maska);
  // obrona punktowa (`TRYB_PD`): worker z najbliższym krokiem, lustro od razu (migawka i tak niesie tryb)
  F.obronaPunktowa = (tryb) => { F.zdalna.wKrokach('obronaPunktowa', tryb); return fiz.walka.ustawObrone(tryb); };
  // obrona punktowa okrętu jawnie (narzędzia — bierna kukła bez AI ma ją wyłączoną): worker z najbliższym krokiem, lustro od razu
  F.obronaOkretu = (id, wl) => { F.zdalna.wKrokach('obronaOkretu', id, !!wl); return fiz.walka.obronaOkretu(id, wl); };
  F.celeWskazane = (id, ids) => F.zdalna.wKrokach('celeWskazane', id, ids);
  F.salwaRakiet = (id) => F.zdalna.wKrokach('salwaRakiet', id);
  /** Skupienie ognia okrętu `id` na części okrętu `cel` (−1 — koniec): rodzaj i numer z `CZESC` (`walka/czesci.js`), p — punkt kadłuba w ramie M. */
  F.skupienie = (id, cel, rodzaj = 0, nr = 0, p = null) => F.zdalna.wKrokach('skupienie', id, cel, rodzaj, nr, p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
  /** Okręt na hologramie celu (−1 — żaden): rdzeń dosyła jego uszkodzenia. */
  F.podglad = (id) => F.zdalna.wKrokach('podglad', id);
  /** Zrzut bomby ('atom' | 'plazma') w cel `{ punkt }` / `{ okret, lokalny }` (`walka/bomby.js`) — wynik migawką. */
  F.bomba = (id, rodzaj, cel) => F.zdalna.wKrokach('bomba', id, rodzaj, cel);
  F.superbron = (rodzaj, cel, poziom) => F.zdalna.wKrokach('superbron', rodzaj, cel, poziom);
  /** Tarcze okrętów wł. / wył. (`tarcze/`, przełącznik „Tarcze”): worker z najbliższym krokiem; lustro bierze flagę z migawki. */
  F.tarcze = (wl, mocne = false) => { F.zdalna.wKrokach('tarcze', !!wl, !!mocne); return !!wl; };
  /** Tryb TARCZE gracza wł. / wył. (`POSTAWA_TARCZ`): worker z najbliższym krokiem; lustro bierze flagę z migawki. */
  F.postawaTarcz = (wl) => { F.zdalna.wKrokach('postawaTarcz', !!wl); return !!wl; };
  /** Strzał promieniem (układ fizyki): o — początek, d — kierunek jednostkowy. */
  F.strzel = (bronId, o, d) => {
    const b = BRONIE[bronId];
    return F.zdalna.rozkaz('strzelSwiat', bronId, o[0], o[1], o[2], d[0], d[1], d[2]).then((wynik) => {
      F.ostatniStrzal = wynik ? { bron: bronId, trafienie: !!wynik.traf, okret: wynik.traf ? fiz.okrety[wynik.okret]?.d.klucz : null,
        oderwane: wynik.oderwaneN ?? 0, belkiZerwane: wynik.belkiZerwane || 0, ms: wynik.ms } : null;
      haki.poStrzale?.(wynik, bronId, b, o);
      return F.ostatniStrzal;
    });
  };
  return F;
}

/** Opis okrętu do HUD / haka narzędzi (lustro — pola, które migawka niesie). */
export function opisOkretu(ok) {
  const b0 = ok.model.bodies[0];
  return { model: ok.d.klucz, czesci: ok.zdalne?.czesci ?? 1, belkiZerwane: ok.zerwLicz,
    pozycja: [b0.pos.x, b0.pos.y, b0.pos.z].map((v) => +v.toFixed(1)), predkosc: [b0.vel.x, b0.vel.y, b0.vel.z].map((v) => +v.toFixed(2)),
    plyty: { wLocie: ok.stan.wolne.length, ...ok.stan.licz }, dzialajacy: ok.dzialajacy };
}
