import { SimClock } from '../../game/simClock.js';
import { wskaznikiLotu } from './wskazniki.js';
import { obroc, widokZGruntu } from './widokZGruntu.js';
import { bazaLotu, bezGruntu, gestoscPowietrza, geografia, osieGlobu, KRES, ORBITA } from '../../game/planeta21/uklad.js';
import { bazaLotuPrzyCiele, horyzontRingu, roznicaPionu, zawinPion } from '../../game/ringSzeroki/horyzont.js';
import { PLANETY_LOTU, miejsceLotu } from './planetyLotu.js';
import { PRZELACZNIK_OPORU } from './oporF2.js';
import { STARTY_PRZESTRZENI } from '../pierscienie/starty.js';
import { kwaternionBazy, przelaczTryb, zastosujKadr } from '../kamera.js';
import { getOutermostBeltEdgeAu } from '../../data/asteroidTypes.js';
import { ZAPAS_KUL } from '../naped/kule.js';
import { PRZELACZNIK_PLUSKU } from './pluski.js';
import { PRZELACZNIK_PLYNNOSCI, utworzPlynnosc } from './plynnosc.js';
import { czyWoda } from '../../okrety-szkielet/przyziemienie.js';
import { WodaPlanety } from '../../okrety-szkielet/walka/wodaPlanety.js';
import { utworzWymiane } from './wymiana.js';
import { wspolneDlaPlanet } from '../../../dema/planeta-seamless/profil.js';
import { FIELD_SHIP_LIGHTS, MODEL_LIGHT_OWNER, addShipLights, shipLightsAdded, shipLightsHullLength } from '../../3d/fx/lightGrid.js';

// Dawne reflektory gracza nad gruntem (gdy świecą nowe, `roadLightsOff` je gasi: moduł `swiatla`). Pas asteroid zapala je tylko tam, gdzie sam się rysuje, więc bez tego nad Marsem okręt ich nie miał.
const REFLEKTORY = { profile: { ...FIELD_SHIP_LIGHTS, omni: { ...FIELD_SHIP_LIGHTS.omni, intensity: 0 } }, owner: MODEL_LIGHT_OWNER, nav: false, pose: null };

// TYMCZASOWY (2026-12-22): czeka na ocenę użytkownika, potem wpis i wariant 'sztywny' znikają (reguła `grunt-i-woda`).
export const PRZELACZNIK_GRUNTU = {
  id: 'gruntPlanety', nazwa: 'Grunt i woda przy zderzeniu', krotko: 'grunt', tryb: 'naZywo', domyslna: 'ustepuje',
  opis: 'Ustępują: okręt wbija się w ziemię, ryje bruzdę, rozpycha wodę i łamie się, a lżejsze zarycie da się przeżyć (R wyprowadza z dziury). Sztywne: dawne odbijanie się od nieruchomej powierzchni. Zmiana działa od następnego zderzenia.',
  opcje: [{ wartosc: 'ustepuje', etykieta: 'Ustępują (nowe)' }, { wartosc: 'sztywny', etykieta: 'Sztywne (dawne)' }]
};

// TYMCZASOWY (2026-12-23): czeka na ocenę użytkownika, potem „nowe” zostaje stałą, a wpis i bramka znikają (reguła `planeta-seamless`).
export const PRZELACZNIK_SWIATLA_PLANET = {
  id: 'swiatloPlanet', nazwa: 'Światło wybuchów na planetach', krotko: 'światło na planetach', tryb: 'naZywo', domyslna: 'nowe',
  opis: 'Nowe: wybuchy, strzały i reflektory okrętów oświetlają grunt, drzewa, wodę, skały i ruiny (najlepiej widać nocą). Dawne: powierzchnia nie reaguje na światła gry.',
  opcje: [{ wartosc: 'nowe', etykieta: 'Nowe' }, { wartosc: 'dawne', etykieta: 'Dawne' }]
};

export const PRZELACZNIK_PLANETY = {
  id: 'planeta21', nazwa: 'Lot planetarny', krotko: 'lot planetarny', tryb: 'przeladuj', domyslna: 'wyl',
  opis: 'Ciało w skali lotu zastępuje swój zwykły model. Oddal kółkiem, żeby zobaczyć cały glob. Przytrzymaj F nad równiną, żeby wylądować. R wznosi. Po TRAVEL TO wciśnij W, aby zanurkować. ↑/↓ sterują dziobem, ←/→ wykonują beczkę, A/D zmieniają kurs. Spacja wyrównuje. K wysuwa klapy, S hamuje. Y pokazuje niebo z ziemi. Na Merkurym i Lunie nie ma powietrza, więc klapy i nośność tam nie działają.',
  opcje: [{ wartosc: 'wyl', etykieta: 'Wyłączony' },
    ...Object.values(PLANETY_LOTU).flatMap(w => w.opcje),
    ...Object.values(STARTY_PRZESTRZENI).map(s => s.opcja),
    { wartosc: 'sol', etykieta: 'Planeta 21 · start przy Ziemi' },
    { wartosc: 'orbita', etykieta: 'Start nad Planetą 21' },
    { wartosc: 'las21', etykieta: 'Planeta 21 · 400 m nad lasem' },
    { wartosc: 'lawica', etykieta: 'Nad ławicą chmur · 14 km' },
    { wartosc: 'ring', etykieta: 'Terra Nova · ring 350 km nad Planetą 21' }]
};

// TYMCZASOWY (2026-12-23): czeka na ocenę użytkownika, potem dawna trawa i wpis znikają (reguła `planeta-seamless`).
export const PRZELACZNIK_TRAWY = {
  id: 'trawaPlanety', nazwa: 'Trawa na Planecie 21', krotko: 'trawa', tryb: 'naZywo', domyslna: 'nowa',
  opis: 'Nowa sięga po horyzont: źdźbła, kępy do 3 km i grunt w tej samej barwie, z falą wiatru. Dzisiejsza kończy się przed kilometrem. Zmienia się od razu.',
  opcje: [{ wartosc: 'nowa', etykieta: 'Nowa · po horyzont' }, { wartosc: 'dawna', etykieta: 'Dzisiejsza' }]
};

// TYMCZASOWY: porównanie na tych samych bukach, bez ponownego siewu (reguła `planeta-seamless`).
export const PRZELACZNIK_LASU = {
  id: 'lasPlanety', nazwa: 'Las na Planecie 21', krotko: 'las', tryb: 'naZywo', domyslna: 'gesty',
  opis: 'Przestrzenny dodaje gęstemu lasowi głębię dalekich koron, wzajemne cienie drzew i prześwity w poszyciu. Porównaj w locie nad lasem i na skraju polany. Zmiana działa od razu.',
  opcje: [{ wartosc: 'gesty', etykieta: 'Gęsty · drzewa 3D do 1,5 km' }, { wartosc: 'przestrzenny', etykieta: 'Przestrzenny · głębia i cienie' },
    { wartosc: 'dawny', etykieta: 'Dzisiejszy' }]
};

// Oddzielnie od uklad.planets, żeby initPlanets3D nie utworzył drugiej kuli.
// Umieszczenie za ostatnią orbitą także dla małych skal układu.
export function dodajPlanete(uklad, R, tryb) {
  const d = Math.max(getOutermostBeltEdgeAu()*uklad.auInWorldUnits,
    ...uklad.planets.map(p => p.orbitRadius)) + R + 1200000;
  uklad.planeta21 = { id: 'planeta21', nazwa: 'Planeta 21', R, atm: ORBITA,
    x: uklad.SUN.x - 0.8*d, y: uklad.SUN.y - 0.6*d, tryb };
}

/** `t` — udział horyzontu planety z rdzenia (`horyzont.js`), NaN — z wysokości. Kamera obraca się razem ze sterami. */
export function ustawKamerePlanety(c, k, kule, m, o, pozycja, u, otwor = false, t = NaN) {
  if (c.naObwodzie) return;      // łuk toru schodzi pod 310 km, ale kamerą rządzi szyna
  const x = pozycja[0] + u.X, y = pozycja[1] + u.Y, z = pozycja[2];
  const dx = x - k.x, dy = y + k.y;
  if (k.ladRingu && Number.isNaN(t)) t = horyzontRingu(k, dx, dy, z);
  if (dx*dx + dy*dy + z*z >= (k.R + KRES)**2 && !(Math.abs(t) > 0)) return;
  bazaLotuPrzyCiele(k, dx, dy, z, m, t);
  o[0] = c.cel[0] - x; o[1] = c.cel[1] - y; o[2] = c.cel[2] - z;
  // Po zatonięciu wraku śledź miejsce na powierzchni oceanu. Nad gryzem Ziemi (`otwor`) kamera schodzi z okrętem.
  // Olbrzym nie ma powierzchni, więc kamera zawsze schodzi razem z okrętem.
  if (!otwor && !bezGruntu(k)) o[2]+=Math.max(0,k.R-Math.sqrt(dx*dx+dy*dy+z*z));
  obroc(m, o);
  obroc(m, c.przod); obroc(m, c.prawo); obroc(m, c.gora);
  kwaternionBazy(c, c.quaternion);
  c.cel[0] = x + o[0]; c.cel[1] = y + o[1]; c.cel[2] = z + o[2];
  c.position.x = c.cel[0] - c.przod[0]*c.odleglosc;
  c.position.y = c.cel[1] - c.przod[1]*c.odleglosc;
  c.position.z = c.cel[2] - c.przod[2]*c.odleglosc;
  zastosujKadr(c, null, kule);
}

// Jedna początkowa poza, w locie nadal obowiązują zwykłe stery i Alt.
function zGory(kam, kat, az = 0) {
  przelaczTryb(kam,'wolna');
  kam.kat = kam.katCel = kat;
  kam.az = kam.azCel = az;
}

/** Miejsce startu wybrane w F2: własny wpis `miejsca` albo zwykły start planety. */
const wpisStartu = (ctx, k) => { const w = PLANETY_LOTU[k.id]; return w?.miejsca?.[ctx.przelaczniki.wartosc(PRZELACZNIK_PLANETY.id)] ?? w; };

// Naturalny front nad lasem. Start wybiera wyłącznie pozycję Atlasa,
// cała pogoda nadal wynika z ziarna 21 i zegara gry.
function startNadPlaneta(ctx, k, obraz) {
  const m = new Float64Array(9), sol = wpisStartu(ctx, k);
  let wys = sol?.wys ?? ORBITA + 6000;
  if (k.tryb === 'lawica') {
    osieGlobu(0.27,0.48,m);
    wys = 14400;
    // W widoku ukośnym kamera byłaby w sąsiedniej chmurze.
    zGory(ctx.kam, 6);
    ctx.kam.zoom = ctx.kam.zoomCel = ctx.okno.H / 6400;
  }
  else if (k.tryb === 'las21') {
    // Polana z porównania las300. Zostaw miejsce na kadłub i widok na dalsze korony.
    const lon = 37.53119 * Math.PI / 180, lat = 8.44285 * Math.PI / 180;
    osieGlobu(lon, lat, m);
    wys = obraz.grunt(lon, lat).h + 400;
    zGory(ctx.kam, 66, 30);
    ctx.kam.przes.fill(0); ctx.kam.przesCel.fill(0);
    ctx.kam.zoom = ctx.kam.zoomCel = ctx.okno.H / 1750;
  }
  else if (sol) {
    osieGlobu(...miejsceLotu(k, sol.start), m);
    if (sol.zGory) zGory(ctx.kam, sol.zGory.kat, sol.zGory.az);
  }
  else m[6] = 1;
  const r = k.R + wys;
  return ctx.F.ustawGracza(k.x-ctx.u.X+m[6]*r, -k.y-ctx.u.Y+m[7]*r, m[8]*r, sol?.kurs ?? Math.PI/2);
}

const OKO = { x: 0, y: 0, z: 0 };

// Horyzont gracza z dwóch ostatnich kroków fizyki: kamera obraca się płynnie także przy 240 klatkach na sekundę.
const HORYZONT_OBRAZU = { id: null, poprz: NaN, t: NaN };
function horyzontObrazu(k, alpha) {
  const H = HORYZONT_OBRAZU;
  return H.id === (k.id ?? 'planeta21') ? zawinPion(H.poprz + roznicaPionu(H.poprz, H.t) * alpha) : NaN;
}

// Punkt gruntu albo wody na promieniu kursora (o, d w układzie fizyki) → out, false — promień idzie w niebo. Bez niego działa nad
// planetą celowałyby w płaszczyznę gry, która leży tam ukosem do gruntu.
function celNaGruncie(k, pole) {
  const p = { k, pole }, pytanie = new WodaPlanety(1), S = new Float64Array(6);
  return (o, d, out) => {
    for (let i = 0; i < 3; i++) { S[i] = o[i]; S[i+3] = o[i] + d[i]*90000; }
    if (!pytanie.powierzchnia(p, S)) return false;
    out[0] = S[3]; out[1] = S[4]; out[2] = S[5];
    return true;
  };
}

/** Pole planety i tablice dla karty z workera (`pole.worker.js`): Promise<{ pole, karta }>. */
function liczenieWTle() {
  let worker = null, nr = 0;
  const czeka = new Map();
  return k => new Promise((ok, zle) => {
    if (!worker) {
      worker = new Worker(new URL('./pole.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const c = czeka.get(data.nr);
        czeka.delete(data.nr);
        if (data.blad) c.zle(new Error('Dane planety: ' + data.blad)); else c.ok(data);
      };
      worker.onerror = e => { for (const c of czeka.values()) c.zle(new Error('Worker danych planety: ' + e.message)); czeka.clear(); };
    }
    czeka.set(++nr, { ok, zle });
    worker.postMessage({ nr, id: k.id, ladowanie: { wyglad: k.wyglad, zrodlo: k.zrodlo }, baza: document.baseURI });
  });
}

/**
 * Lot nad jedną z planet. Pola `k`, `obraz`, `panel`, `obserwator` i `celNaGruncie` dotyczą planety, przy której są dane
 * terenu. W układzie dużych planet podmienia je `ustaw` po każdej wymianie.
 */
function lotNad(ctx) {
  const { u } = ctx, czesci = new Map();
  let skale = [1, 1];
  const lot = { m: new Float64Array(9), o: [0,0,0], predkosc: [0,0], ostatnio: -Infinity,
    lokalnie: k => ({ id: k.id, x: k.x - u.X, y: -k.y - u.Y, R: k.R, minSkok: k.atm + ZAPAS_KUL.planeta, ladRingu: k.ladRingu }),
    ustaw(obraz) {
      const { k } = obraz;
      lot.panel?.ustaw(null);
      if (!czesci.has(k.id)) czesci.set(k.id, { k, obraz, panel: wskaznikiLotu(k), obserwator: widokZGruntu(k, obraz.grunt),
        celNaGruncie: celNaGruncie(lot.lokalnie(k), obraz.pole) });
      Object.assign(lot, czesci.get(k.id));
      obraz.skalaChmur(skale[0]); obraz.skalaGruntu(skale[1]);
    } };
  // Regulator płynności jest jeden, a stopień przechodzi na następną planetę.
  lot.regulowany = { skalaChmur(s) { skale[0] = s; lot.obraz?.skalaChmur(s); }, skalaGruntu(s) { skale[1] = s; lot.obraz?.skalaGruntu(s); },
    widac: () => lot.obraz.widac() };
  return lot;
}

export const modulPlanety = {
  nazwa: 'planeta21',
  async start(ctx) {
    const k = ctx.uklad.ladowanie ?? ctx.uklad.planeta21;
    if (!k) return;
    const { zbudujObraz } = await import('./obraz.js');
    const { F, Core3D } = ctx, lot = lotNad(ctx);
    const lista = ctx.uklad.duzy ? ctx.uklad.planets.map(p => p.ladowanie).filter(c => PLANETY_LOTU[c.id]) : [k];
    const wspolne = lista.length > 1 ? wspolneDlaPlanet() : null;
    lot.obrazy = [];
    // Okręty dostają mgłę olbrzymów razem z powietrzem pierwszej planety, więc scena gazu powstaje przed wszystkimi.
    if (wspolne && lista.some(bezGruntu)) (await import('./obrazOlbrzyma.js')).przygotujGaz(Core3D, wspolne);
    for (const c of lista) lot.obrazy.push(await zbudujObraz(Core3D, c, ctx.okr3d, wspolne));
    if (wspolne) {
      const obrazCiala = id => lot.obrazy.find(o => o.k.id === id);
      const czeka = [];
      lot.nastepnaKlatka = () => { while (czeka.length) czeka.pop()(); };
      lot.wymiana = utworzWymiane({ lista, u: ctx.u, licz: liczenieWTle(), blad: e => ctx.zglos(e?.stack || String(e)),
        zwolnij(id) { F.zdalna.rozkaz('planeta21', null); obrazCiala(id).zwolnij(); },
        async wczytaj(id, dane) {
          const o = obrazCiala(id);
          await o.wczytaj(dane, () => ctx.S.odsloniete ? new Promise(ok => czeka.push(ok)) : null);
          await F.zdalna.rozkaz('planeta21', lot.lokalnie(o.k), o.pole);
          lot.ustaw(o);
        } });
      await lot.wymiana.zacznij(k.id);
    } else {
      lot.ustaw(lot.obrazy[0]);
      await F.zdalna.rozkaz('planeta21', lot.lokalnie(k), lot.obraz.pole);
    }
    Core3D.addFxStep({ name: 'Planeta — reflektory okrętu', order: 10, lights({ grid }) {
      const okret = ctx.stan.ship;
      if (!(ctx.fiz.atmosfera?.nad < 8000) || okret.dead || okret.roadLightsOff || !lot.obraz?.widac() || shipLightsAdded(grid, okret)) return;
      REFLEKTORY.pose = ctx.stan.playerPose;
      addShipLights(grid, okret, shipLightsHullLength(okret), REFLEKTORY);
    } });
    const grunt = w => ctx.F.grunt(w);
    grunt(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_GRUNTU, przyZmianie: grunt }));
    const swiatlo = w => { for (const o of lot.obrazy) o.swiatloWalki?.(w === 'nowe'); };
    swiatlo(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_SWIATLA_PLANET, przyZmianie: swiatlo }));
    const plynnosc = lot.plynnosc = utworzPlynnosc(Core3D, lot.regulowany);
    plynnosc.ustawTryb(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_PLYNNOSCI, przyZmianie: w => plynnosc.ustawTryb(w) }));
    const zWoda = lot.obrazy.filter(o => gestoscPowietrza(o.k) > 0);
    const ocean = lot.obrazy.find(o => o.ocean)?.ocean;
    if (ocean) {
      const ustaw = w => ocean.ustaw(w);
      ustaw(ctx.przelaczniki.dodaj({ id: 'oceanFFT', nazwa: 'Ocean i jeziora', krotko: 'ocean', tryb: 'naZywo', domyslna: 'fft',
        opis: 'Wiatr tworzy fale od długiego rozkołysu po drobne grzywy. Piana utrzymuje się po załamaniu fali. Trafienia i dysze działają w obu trybach.',
        opcje: [{ wartosc: 'spokoj', etykieta: 'FFT · cisza' }, { wartosc: 'fft', etykieta: 'FFT · bryza' },
          { wartosc: 'sztorm', etykieta: 'FFT · sztorm' }, { wartosc: 'dawny', etykieta: 'Dotychczasowe fale' }], przyZmianie: ustaw }));
    }
    const rzeki = lot.obrazy.filter(o => o.rzeka);
    if (rzeki.length) {
      const ustaw = w => { for (const o of rzeki) o.rzeka.wl.value = Number(w === 'nowa'); };
      ustaw(ctx.przelaczniki.dodaj({ id: 'rzekaGPU', nazwa: 'Nurt rzek', krotko: 'rzeki', tryb: 'naZywo', domyslna: 'nowa',
        opis: 'Na płyciznach tworzą się bystrza. Piana płynie z nurtem przez zakola i zwalnia przy brzegu.',
        opcje: [{ wartosc: 'nowa', etykieta: 'Bystrza i piana' }, { wartosc: 'dawna', etykieta: 'Dotychczasowe fale' }],
        przyZmianie: ustaw }));
      const brzegi = w => { for (const o of rzeki) o.rzeka.brzegi.value = Number(w === 'nowe'); };
      brzegi(ctx.przelaczniki.dodaj({ id: 'brzegiRzek', nazwa: 'Brzegi rzek', krotko: 'brzegi', tryb: 'naZywo', domyslna: 'nowe',
        opis: 'Łachy żwiru, otoczaki i powalone drzewa przy linii wody.',
        opcje: [{ wartosc: 'nowe', etykieta: 'Kamienie i pnie' }, { wartosc: 'dawne', etykieta: 'Dawne brzegi' }],
        przyZmianie: brzegi }));
    }
    const piasek = lot.obrazy.find(o => o.piasek)?.piasek;
    if (piasek) {
      const ustaw = w => { piasek.wl = w === 'gpu'; if (!piasek.wl) piasek.reset(); };
      ustaw(ctx.przelaczniki.dodaj({ id: 'transportPiasku', nazwa: 'Transport piasku', krotko: 'piasek', tryb: 'naZywo', domyslna: 'gpu',
        opis: 'Wiatr porywa piasek z grzbietów wydm Marsa. Strugi silników rozrzucają go po zboczach.',
        opcje: [{ wartosc: 'gpu', etykieta: 'Wiatr i dysze' }, { wartosc: 'wylaczony', etykieta: 'Wyłączony' }], przyZmianie: ustaw }));
    }
    const fale = lot.obrazy.find(o => o.fale)?.fale;
    if (fale) {
      const ustaw = w => { fale.wl = w === 'gpu'; if (!fale.wl) fale.reset(); };
      ustaw(ctx.przelaczniki.dodaj({ id: 'faleWody', nazwa: 'Drobne fale na wodzie', krotko: 'fale', tryb: 'naZywo', domyslna: 'gpu',
        opis: 'Pociski, odłamki i strugi silników wzbudzają krótkie fale. Duże fale od kadłuba i rozbryzgi zostają w obu trybach.',
        opcje: [{ wartosc: 'gpu', etykieta: 'Symulacja GPU' }, { wartosc: 'wyl', etykieta: 'Wyłączone' }], przyZmianie: ustaw }));
    }
    if (zWoda.length) {
      const plusk = w => { for (const o of zWoda) { o.woda.ustawWariant(w); o.obloczki(w !== 'nowy'); } };
      plusk(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_PLUSKU, przyZmianie: plusk }));
      ctx.F.opor(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_OPORU, przyZmianie: ctx.F.opor }));
    }
    const zTrawa = lot.obrazy.filter(o => o.ustawTrawe);
    if (zTrawa.length) {
      const trawa = w => { for (const o of zTrawa) o.ustawTrawe(w); };
      trawa(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_TRAWY, przyZmianie: trawa }));
    }
    const zLasem = lot.obrazy.filter(o => o.ustawLas);
    if (zLasem.length) {
      const las = w => { for (const o of zLasem) o.ustawLas(w); };
      las(ctx.przelaczniki.dodaj({ ...PRZELACZNIK_LASU, przyZmianie: las }));
    }
    if (k.tryb === 'orbita' || k.tryb === 'lawica' || k.tryb === 'las21') {
      await startNadPlaneta(ctx, k, lot.obraz);
      if (k.tryb === 'orbita') ctx.kam.zoom = ctx.kam.zoomCel = ctx.okno.H / (wpisStartu(ctx, k)?.zGory?.pole ?? 3200);
    }
    ctx.lot21 = lot;
  },
  // Strzały w wodę: zdarzenia rdzenia z każdego przyjętego kroku.
  // Wykop, fale i wyrzut spod kadłuba (`paczka.osrodek`) — przed strzałami, bo zmieniają ślad okrętu w wodzie.
  poKrokuFizyki(ctx) {
    const o = ctx.lot21?.obraz, H = HORYZONT_OBRAZU, h = ctx.fiz.horyzontStan;
    H.poprz = h && h.id === H.id ? H.t : h ? h.t : NaN; H.id = h ? h.id : null; H.t = h ? h.t : NaN;
    if (!o) return;
    o.zOsrodka(ctx.fiz.osrodek, SimClock.sim);
    o.woda.zKroku(ctx.fiz, ctx.u, SimClock.sim);
  },
  akcja(id, ctx) {
    if (id === 'lot.wyrownaj') {
      ctx.F.zdalna.rozkaz('steryPlanety', 'poziom');
      return true;
    }
    const s = ctx.fiz.atmosfera;
    const oko = ctx.lot21?.obserwator;
    if (oko?.aktywny && (id === 'planeta.niebo' || id === 'kamera.wolna' || id === 'scena.reset')) {
      oko.wylacz(ctx.kam);
      if (id !== 'scena.reset') return true;
    }
    if (!ctx.lot21) return false;
    if (id === 'scena.reset') {
      const { k, obraz } = ctx.lot21;
      obraz.slad?.wyczysc();
      obraz.woda.reset();
      obraz.bezOsrodka();
      if (s?.rozbity || s?.wbity || k.tryb === 'lawica' || k.tryb === 'las21' || (PLANETY_LOTU[k.id] && k.tryb === 'orbita')) {
        ctx.F.reset().then(() => startNadPlaneta(ctx, k, obraz));
        return true;
      }
    }
    if (!s) return false;
    if (id === 'planeta.niebo') return oko.wlacz(ctx.kam, s, ctx.okr3d.obrazGracza()?.rama, ctx.u);
    if (id !== 'planeta.klapy') return false;
    ctx.F.zdalna.rozkaz('steryPlanety', 'klapy');
    return true;
  },
  poKamerze(ctx, t) {
    const a = ctx.lot21;
    // Także podczas dolotu. Oddanie sterów przez autopilota nie może
    // zmienić pionu kamery w jednej klatce.
    if (!a) return;
    if (a.obserwator?.ustaw(ctx.kam, ctx.fiz.atmosfera, ctx.kule)) return;
    const gracz = ctx.okr3d.obrazGracza();
    // Każda planeta, także zanim wejdą jej dane: poza strefą lotu funkcja nic nie robi.
    if (gracz) for (const { k } of a.obrazy) ustawKamerePlanety(t.cam, k, ctx.kule, a.m, a.o, gracz.rama.pos, ctx.u,
      ctx.fiz.atmosfera?.otwor, horyzontObrazu(k, t.alpha));
  },
  przedRenderem(ctx, t) {
    const a = ctx.lot21;
    if (!a) return;
    // Osobny obraz globu nie przechodzi przez planet3d.assets. Do cienia
    // na orbicie potrzebujemy jego tarczy również wtedy, gdy jest za kamerą.
    if (a.k.tryb === 'ring') ctx.Core3D.pushShaftDiscWorld(a.k.x, a.k.y, a.k.R);
    if (a.wymiana && ctx.S.odsloniete) {
      // Wypieki rozgrzewki planet bez danych nie są już potrzebne.
      if (!a.poRozgrzewce) { a.poRozgrzewce = true; for (const o of a.obrazy) if (!o.gotowy()) o.zwolnij(); }
      a.nastepnaKlatka();
      const p = ctx.fiz.gracz?.model.bodies[0].pos, c = t.cam.position;
      if (p) { OKO.x = c.x - ctx.u.X; OKO.y = c.y - ctx.u.Y; OKO.z = c.z; a.wymiana.klatka(p, OKO, ctx.fiz.napedStan?.podroz?.cel?.id); }
    }
    for (const o of a.obrazy) o.ustaw(a.pomiar?.slonce ?? ctx.uklad.SUN, a.pomiar?.czas ?? SimClock.render, a.pomiar?.chmury ?? 1,
      ctx.fiz.atmosfera, ctx.okr3d.obrazGracza(), ctx.u, SimClock.render, a.pomiar?.slad !== false);
    a.plynnosc.klatka(t.teraz);
    if (t.teraz - a.ostatnio < 100) return;
    a.ostatnio = t.teraz;
    a.panel.ustaw(ctx.fiz.atmosfera, a.obserwator.aktywny);
  },
  hak(ctx) {
    return {
      stan: () => ctx.fiz.atmosfera ?? null,
      grunt: (lon, lat) => ctx.lot21?.obraz.grunt(lon,lat) ?? null,
      // Wybór odcinka D8 do pomiaru nad rzeką. Narzędzia czytają tablice na stronie.
      dorzecza() {
        const p = ctx.lot21?.obraz.pole;
        return p && { w: p.w, h: p.h, rzeki: p.rzeki, poziomy: p.poziomy };
      },
      // Rośliny i kamienie wokół kamery powstają przez kilkadziesiąt klatek. Zrzut czeka, aż będą wszystkie.
      rosliny: () => ctx.lot21?.obraz.roslinyGotowe() ?? true,
      /** Układ dużych planet: ciało z danymi terenu i trwająca wymiana. */
      wymiana: () => { const w = ctx.lot21?.wymiana; return w && { aktywna: w.aktywna(), wToku: w.wToku() }; },
      /** Stopień płynności i jego skale. Narzędzia ustawiają tryb przełącznikiem `plynnoscPlanet`. */
      plynnosc: () => ctx.lot21?.plynnosc.stan() ?? null,
      slad() {
        const s = ctx.lot21?.obraz.slad;
        return s && { przekroje: s.tor.liczba, odcinki: s.pole.liczba, kafle: s.pole.kafle, leci: s.tor.leci };
      },
      pomiar(opcje) { if (ctx.lot21) ctx.lot21.pomiar = opcje; },
      // Punkt na gruncie albo wodzie `dx`, `dy` metrów od okrętu (osie lokalne kamery) w układzie fizyki — cel strzału narzędzi.
      punkt(dx = 0, dy = 0) {
        const a = ctx.lot21, b = ctx.fiz.gracz?.model.bodies[0].pos;
        if (!a || !b) return null;
        const X = a.k.x-ctx.u.X, Y = -a.k.y-ctx.u.Y, m = new Float64Array(9), geo = {};
        bazaLotu(b.x-X, b.y-Y, b.z, a.k.R, m);
        const v = [0,1,2].map(i => m[i]*dx + m[3+i]*dy + m[6+i]*a.k.R);
        const d = geografia(v[0], v[1], v[2], geo), g = a.obraz.grunt(geo.lon, geo.lat), r = (a.k.R + g.h)/d;
        return { punkt: [X + v[0]*r, Y + v[1]*r, v[2]*r], woda: czyWoda(g), h: g.h, teren: g.teren };
      },
      /** Narzędzia: false gasi obraz pluska, miejsca żyją dalej; `tafla: false` — tylko ślad w wodzie (lej, fale, piana). */
      pokazPlusk(wl, tafla = true) { const p = ctx.lot21?.obraz.plusk; if (p) { p.widoczny = !!wl; p.taflaWl = !!tafla; } },
      /** Sztuczny pakiet ośrodka (kontrakt w `src/3d/osrodek/pole3D.js`) prosto do obrazu; null czyści pole. */
      osrodek(pakiet) { const o = ctx.lot21?.obraz; if (!o) return null; if (pakiet) o.zOsrodka(pakiet, SimClock.sim); else o.bezOsrodka(); return this.stanOsrodka(); },
      stanOsrodka: () => { const o = ctx.lot21?.obraz; return o && { czynne: o.osrodek.czynne, nr: o.osrodek.nr, ziemia: { ...o.osrodek.dane.ziemia }, woda: { ...o.osrodek.dane.woda }, srodek: o.osrodek.srodek(), wysylka: { ...o.osrodek.dane.stat }, wyrzut: { ...o.wyrzut.stat } }; },
      /** Narzędzia: false gasi obraz pola i wyrzutu, dane żyją dalej (pomiar kosztu). */
      pokazOsrodek(wl, wyrzut = wl) { const o = ctx.lot21?.obraz; if (o) { o.osrodek.widoczny = !!wl; o.wyrzut.widoczny = !!wyrzut; } },
      plusk: () => { const p = ctx.lot21?.obraz.plusk; return p && { ...p.stat, czynne: p.czynne }; },
      fale: () => { const f = ctx.lot21?.obraz.fale; return f && { ...f.stat, wl: f.wl }; },
      piasek() { const p = ctx.lot21?.obraz.piasek; return p && { ...p.stat, wl: p.wl }; },
      ocean() { const o = ctx.lot21?.obraz.ocean; return o && { wl: !!o.kod.wl.value, kroki: o.kroki, kaskady: o.kaskady }; },
      pokazFale(wl) { const f = ctx.lot21?.obraz.fale; if (f) f.widoczne = !!wl; }
    };
  }
};
