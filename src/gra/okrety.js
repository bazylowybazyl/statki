// ============================================================
// NOWA GRA — OKRĘTY NA SZKIELECIE: dane, fizyka w workerze, lustro na stronie (wzór `dema/statki-szkielet.js`).
//
// Źródło prawdy: `ScenaSzkieletu` w workerze (`src/okrety-szkielet/fizyka.worker.js`), krok 60 Hz. Strona trzyma
// LUSTRO (druga `ScenaSzkieletu` z tych samych danych) i wkłada w nie migawkę każdego kroku, gdy zegar strony dojdzie
// do jego chwili (`FizykaZdalna`, wyprzedzenie 2 kroki); obraz interpoluje między krokami (alpha). Ciężki krok (taran)
// spowalnia świat, nie obraz.
// Scena jak demo: gracz Atlas, kukły w rzędzie (Bellator, frachtowiec TN, Iron Skull — `KUKLY`), tryb kukieł
// „działające” (domyślny dema; K — wraki), taran „wgryzanie”, masy z gry, szkielet pełny, sprężystość i zderzenia
// odłamków włączone (domyślne dema po ocenie użytkownika 12-13).
// Układ fizyki: wokół POCZĄTKU (`src/gra/uklad.js`); przeliczenie do sceny i gry tylko tam.
// ============================================================
import { daneModelu, pudlaTaranu, ScenaSzkieletu, DT } from '../okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, GRACZ, GRACZ_ZAPASOWY, KUKLY, plikiModelu } from '../okrety-szkielet/modele.js';
import { parsujGlb } from '../okrety-szkielet/obraz/glb.js';
import { FizykaZdalna } from '../okrety-szkielet/fizykaZdalna.js';
import { BRONIE } from '../okrety-szkielet/plyty/bron.js';

const TARAN_GLB = '/assets/statki-szkielet/pancernik-tn/pancernik-tn-lod1.glb';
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

/** Opcje sceny fizyki nowej gry (domyślne dema — `dema/statki-szkielet.js`, bez przełączników z adresu). */
export function opcjeSceny(graczKlucz, kukly, pudlaT, trybKukiel = 'dzialajace') {
  return { gracz: graczKlucz, kukly, pudlaT, stezenia: true, siatka: 'pelna', tryb: 'okret', trybKukiel,
    stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: 'pelny' };
}

/** Pliki modeli (gracz + kukły) i taranu-bryły → { surowe, modele, glbT, uwagi, ms }. */
export async function wczytajModele(postep = () => {}) {
  const t0 = performance.now(), uwagi = [];
  postep('okręty: szkielety, płyty, modele…');
  const klucze = [...new Set([GRACZ, GRACZ_ZAPASOWY, ...KUKLY])].filter((k) => MODELE_SZKIELETU[k]);
  const surowe = {};
  await Promise.all(klucze.map(async (k) => {
    const p = plikiModelu(k);
    if (!(await Promise.all([jest(p.szkielet), jest(p.plyty), jest(p.glb)])).every(Boolean)) { uwagi.push(`brak plików modelu ${k}`); return; }
    const maRzadki = (await Promise.all([jest(p.rzadki.szkielet), jest(p.rzadki.plyty)])).every(Boolean);
    const [sj, pj, ab, sjR, pjR] = await Promise.all([pobierz(p.szkielet, 'json'), pobierz(p.plyty, 'json'), pobierz(p.glb),
      maRzadki ? pobierz(p.rzadki.szkielet, 'json') : null, maRzadki ? pobierz(p.rzadki.plyty, 'json') : null]);
    surowe[k] = { sj, pj, ab, rzadki: maRzadki ? { sj: sjR, pj: pjR } : null };
  }));
  const abTaran = await pobierz(TARAN_GLB);
  postep('okręty: szkielety, partie płyt, mapy wysokości…');
  await new Promise((ok) => setTimeout(ok, 0));
  const modele = {};
  for (const [k, r] of Object.entries(surowe)) {
    modele[k] = daneModelu(r.sj, r.pj, parsujGlb(r.ab), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: r.rzadki });
  }
  return { surowe, modele, glbT: parsujGlb(abTaran), uwagi, ms: Math.round(performance.now() - t0) };
}

/**
 * Fizyka okrętów: lustro + worker. haki: { poKroku(), poResecie(), poStrzale(wynik, bron), blad(t), swiatStoi() }.
 * Zwraca obiekt sterujący (krok klatki, rozkazy).
 */
export function utworzFizyke(dane, haki) {
  const { surowe, modele, glbT } = dane;
  const graczKlucz = modele[GRACZ] ? GRACZ : (modele[GRACZ_ZAPASOWY] ? GRACZ_ZAPASOWY : null);
  const kukly = KUKLY.filter((k) => modele[k]);
  if (!kukly.length) throw new Error('brak danych żadnej kukły (Bellator)');
  const opcje = opcjeSceny(graczKlucz, kukly, pudlaTaranu(glbT));
  const fiz = new ScenaSzkieletu(modele, opcje);
  fiz.zderzeniaOdlamkow = true;
  fiz.ustawSprezystosc(true);
  const w = new Worker(new URL('../okrety-szkielet/fizyka.worker.js', import.meta.url), { type: 'module' });
  const F = {
    fiz, opcje, akumulator: 0, krokiOstatnio: 0, czasStosowania: 0,
    zdalna: null,
    /** Ostatni wynik strzału (hak harnessu). */
    ostatniStrzal: null, ostatniTaran: null
  };
  F.zdalna = new FizykaZdalna(w, fiz, {
    poKroku: () => haki.poKroku?.(),
    przedWynikiem: (nazwa, m) => { if (nazwa === 'reset') fiz.reset(m.args[0]); },
    poWyniku: (nazwa, wynik) => {
      if (nazwa === 'reset') haki.poResecie?.();
      else if (nazwa === 'taranuj') { F.ostatniTaran = wynik; haki.poTaranie?.(wynik); }
    },
    blad: (t) => haki.blad?.(t),
    swiatStoi: () => !!haki.swiatStoi?.()
  }, { wyprzedzenie: 2 });
  const doWorkera = {};
  for (const [k, r] of Object.entries(surowe)) if (modele[k]) doWorkera[k] = { sj: r.sj, pj: r.pj, ab: r.ab, meta: { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: r.rzadki } };
  F.zdalna.init(doWorkera, opcje, { zderzeniaOdlamkow: true, sprezystosc: true });

  /** Kroki tej klatki (zegar strony, najwyżej KROKI_NA_KLATKE) → alpha obrazu. dt — czas gry klatki [s]. */
  F.klatka = (dt, wejscie) => {
    let n = 0;
    const t0 = performance.now();
    if (dt > 0) {
      F.akumulator += dt;
      Object.assign(fiz.wejscie, wejscie);
      while (F.akumulator >= DT && n < KROKI_NA_KLATKE && F.zdalna.maKrok()) { F.zdalna.krok(); F.akumulator -= DT; n++; }
      F.zdalna.zamow(fiz.wejscie);
      if (F.akumulator > DT) F.akumulator = DT;
    }
    F.krokiOstatnio = n;
    F.czasStosowania = performance.now() - t0;
    return dt > 0 ? Math.min(1, F.akumulator / DT) : 1;
  };
  F.reset = () => F.zdalna.rozkaz('reset', { stezenia: true, siatka: 'pelna', masy: 'gra', szkielet: 'pelny' });
  F.taranuj = (v = 300, strona = 'prawa') => F.zdalna.rozkaz('taranuj', v, strona);
  F.ustawKukly = (t) => { fiz.ustawKukly(t); return F.zdalna.rozkaz('ustawKukly', t); };
  /** Strzał promieniem (układ fizyki): o — początek, d — kierunek jednostkowy. */
  F.strzel = (bronId, o, d) => {
    const b = BRONIE[bronId];
    return F.zdalna.rozkaz('strzelSwiat', bronId, o[0], o[1], o[2], d[0], d[1], d[2]).then((wynik) => {
      F.ostatniStrzal = wynik ? { bron: bronId, trafienie: !!wynik.traf, okret: wynik.traf ? fiz.okrety[wynik.okret]?.d.klucz : null,
        oderwane: wynik.oderwaneN ?? 0, belkiZerwane: wynik.belkiZerwane || 0, ms: wynik.ms } : null;
      haki.poStrzale?.(wynik, bronId, b);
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
