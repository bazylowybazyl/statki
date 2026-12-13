// ============================================================
// NOWA GRA — MODUŁ INTERFEJSU (krok 4 planu `docs/PLAN-nowa-gra-3d.md`: kokpit, radar, skaner, namierzanie, znaczniki,
// celownik). Kontrakt haków: `src/gra/moduly.js`; reguła obszaru: `.claude/rules/interfejs-gry.md`.
//
// To tylko KLEJ STRONY: lustro fizyki → encje interfejsu (`encje.js`, czyste) → kokpit (DOM, `kokpit.js`), radar
// (`radar.js` → `radarFeed`), skan (`skaner.js`, czysty), namiar (`namierzanie.js`, czysty), nakładka 2D (`nakladka.js`).
// Rytm: logika skanu, namiaru i czujników — po każdym kroku fizyki (`poKrokuFizyki`, czas fizyki); pozy encji i nakładka
// — co klatkę obrazu (`poRenderze`, poza obrazu tej klatki); radar ~10 Hz, kokpit ~30 Hz, części okrętów ~10 Hz.
// Mały HUD kroku 1 (`#hud`) to widok deweloperski — ukryty na starcie, H go pokazuje.
// Globale okna, które zostają: `window.CockpitUI` / `window.cockpitUI` (ustawia je sam `CockpitUI.init` starej gry).
// ============================================================
import { SensorSystem } from '../../game/sensorSystem.js';
import { createRadarFeed } from '../../ui/radar/radarFeed.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu, afiliacja } from './encje.js';
import { utworzWidok } from './widok.js';
import { utworzEnvRadaru, odswiezEnv, cechyTerenu, krokCzujnikow } from './radar.js';
import { utworzSkaner, impuls, krokSkanera } from './skaner.js';
import { utworzNamiar, namierzT, namierzNastepny, namierz, zwolnij, pilnujCelu, encjaPodKursorem } from './namierzanie.js';
import { KokpitGry } from './kokpit.js';
import { daneKokpitu, utworzDaneKokpitu, opisCelu } from './kokpitDane.js';
import { utworzNakladke, rzutEncji } from './nakladka.js';
import { adapteryObrazuCzujnikow, cialaCzujki, wejscieCzujki, pozaCzujki } from './czujka.js';
import { createSensorPicture, updateSensorPicture, noteSensorPicturePing } from '../../game/sensorPicture.js';
import { createCzujkaView, createCzujnikiInput, stepCzujkaView, packCzujkaView } from '../../ui/czujkaView.js';
import { Czujniki } from '../../3d/czujniki/czujniki3D.js';
import { KAMERA_GRY } from '../kamera.js';

const RADAR_MS = 100;
const KOKPIT_MS = 33;
const CZESCI_MS = 100;

/** Stan modułu (jeden na stronę). */
const I = {
  sw: null, widok: null, env: null, feed: null, radar: null, sk: null, namiar: null, kokpit: null, dane: null, nak: null,
  czas: 0, klatka: 0, zPl: 0, odczyty: [], klasy: {}, tRadar: -1e9, tKokpit: -1e9, tCzesci: -1e9, zasieg: 0,
  ostatniPing: -1, ostatniZasieg: 0, pomiar: { kokpitMs: 0, radarMs: 0, nakladkaMs: 0, encjeMs: 0, czujkaMs: 0 }, gotowy: false, wylaczony: false,
  // wejścia co klatkę (obiekty trwałe — bez alokacji w klatce)
  weEnv: { swiat: null, skaner: null, namiar: null, zasieg: 0, pauza: false, napedCel: null, zasiegiBroni: null },
  weKokpit: { gracz: null, bron: '', kamera: 'gra', skaner: null, namiar: null, radar: null, naped: null, walka: null, dopalacz: false, lokacja: '' },
  // czujka (punkt 6): obraz czujników, widok, wejście obrazu
  obraz: null, czView: null, czIn: null, czInp: null, czWe: null, czCzas: 0, czPing: 0, czSwiat: null,
  weRys: { widok: null, swiat: null, namiar: null, skaner: null, czas: 0, mysz: { x: 0, y: 0, nad: true }, bron: '', walka: null, kokpit: 0,
    tracks: null, SensorSystem, pokazCelownik: true, bronZimna: false }
};

function stanModulu(h) {
  if (!h) return null;
  try { return typeof h.stan === 'function' ? h.stan() : (h.stan ?? null); } catch { return null; }
}

/** Encje interfejsu z lustra: pozy obrazu tej klatki (`okr3d.obrazy`), części ~10 Hz. */
function odswiezEncje(ctx, zCzesciami) {
  const fiz = ctx.fiz, obrazy = ctx.okr3d?.obrazy || [];
  const n = fiz.okrety.length;
  for (let i = 0; i < n; i++) {
    const ok = fiz.okrety[i];
    I.odczyty[i] = daneOkretu(ok, obrazy[i] || null, ok === fiz.gracz, I.odczyty[i] || {});
  }
  I.odczyty.length = n;
  odswiezSwiat(I.sw, { u: ctx.u, dane: I.odczyty, zPlaszczyzny: I.zPl, klasy: I.klasy, czesci: zCzesciami });
}

export const modulInterfejsu = {
  nazwa: 'interfejs',

  async start(ctx) {
    // mgła wojny wyłączona (post mgły na ścieżce jednego świata nie działa — reguła `gra-3d`); czujniki w kole 18 km
    SensorSystem.setFogEnabled(false);
    SensorSystem.init();
    for (const [k, m] of Object.entries(MODELE_SZKIELETU)) I.klasy[k] = m.klasa;
    I.zPl = ctx.fiz.gracz ? ctx.fiz.gracz.model.ramaM.o[2] : 0;
    I.sw = utworzSwiatInterfejsu();
    I.widok = utworzWidok(ctx.kam);
    I.sk = utworzSkaner();
    I.namiar = utworzNamiar();
    I.radar = createRadarFeed();
    I.env = utworzEnvRadaru({ cechy: cechyTerenu(ctx.uklad, ctx.kule), ringi: ctx.sw?.haloWorld?.entries || null, pas: ctx.sw?.beltWorld || null });
    I.dane = utworzDaneKokpitu();
    odswiezEncje(ctx, true);
    // kokpit (DOM w shadow root `#cockpit-ui-host` — blok „KOKPIT” w `gra.html`)
    const kp = I.kokpit = new KokpitGry({
      wybierz: (e) => { if (e && !namierz(I.namiar, I.sw.gracz, e)) kp.pushAlert('Cel poza zasięgiem namiaru', { tone: 'warn', duration: 1.4 }); },
      przelaczNamiar: (e) => {
        if (!e) return false;
        if (I.namiar.cel === e) { zwolnij(I.namiar); return true; }
        return namierz(I.namiar, I.sw.gracz, e);
      },
      opis: (e) => opisCelu(e, I.sw.gracz, I.namiar, {})
    });
    kp.init();
    // dawny HUD kroku 1 — widok deweloperski pod H
    document.body.classList.add('bez-hud');
    // nakładka 2D (blok „KOKPIT” w `gra.html`; utworzona tu, gdy jej nie ma)
    let kanwa = document.getElementById('interfejs-nakladka');
    if (!kanwa) { kanwa = document.createElement('canvas'); kanwa.id = 'interfejs-nakladka'; document.body.appendChild(kanwa); }
    I.nak = utworzNakladke(kanwa);
    I.nak.rozmiar(ctx.okno.W, ctx.okno.H, devicePixelRatio);
    window.addEventListener('resize', () => I.nak.rozmiar(innerWidth, innerHeight, devicePixelRatio));
    // celownik dopiero po pierwszym ruchu myszy nad grą; znika, gdy mysz wyjdzie z okna
    I.mysz = false;
    ctx.kanwa.addEventListener('pointermove', () => { I.mysz = true; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { I.mysz = false; });
    // CZUJKA / GRANICE WYKRYCIA / KONTAKTY (kamera 40°, PPM trzymany): obraz czujników na encjach, widok, obraz Core3D
    const tilt = KAMERA_GRY.tiltDeg * Math.PI / 180;
    I.obraz = createSensorPicture(adapteryObrazuCzujnikow({ ciagGracza: () => (ctx.F.stery.naprzod ? 1 : 0), dopalacz: () => !!ctx.F.stery.dopalacz }));
    I.czView = createCzujkaView();
    I.czIn = createCzujnikiInput();
    I.czInp = { time: 0, on: false, aim: NaN, px: 0, py: 0, shipLen: 1000, sig: 1, picture: I.obraz, poseOf: pozaCzujki(tilt), bodies: cialaCzujki(ctx.kule), alpha: 1, show: false };
    I.czWe = { gracz: null, widok: I.widok, mysz: ctx.S.mysz, ppm: false, tryb: 'gra', tilt, czas: 0, obraz: I.obraz, ciala: I.czInp.bodies };
    const brak = [];
    I.czSwiat = { player: null, npcs: null, stations: null, extraSources: () => brak };
    I.gotowy = true;
  },

  akcja(id, ctx) {
    if (!I.gotowy) return false;
    const g = I.sw.gracz;
    if (id === 'interfejs.skan') {
      const f = impuls(I.sk, g, I.sw.npcs, I.czas);
      if (f) {
        I.widok.zDomyslne = f.z;
        I.nak.scan.ping(f.x, f.y, f.predkosc, f.zasieg, I.czas);
        I.kokpit.pushAlert?.(`SKAN: IMPULS · ${f.kontakty.length} w zasięgu ${Math.round(f.zasieg / 1000)} km`, { tone: 'info', duration: 1.6 });
      }
      return true;
    }
    if (id === 'interfejs.namierz') {
      const m = ctx.S.mysz;
      const pod = encjaPodKursorem(I.widok, I.sw.npcs, m.x, m.y);
      const przed = I.namiar.cel;
      namierzT(I.namiar, g, I.sw.npcs, pod);
      if (!I.namiar.cel && !przed && I.namiar.ostatniPowod === 'brak kontaktów') I.kokpit.pushAlert?.('Brak kontaktów w zasięgu namiaru', { tone: 'warn', duration: 1.4 });
      return true;
    }
    if (id === 'interfejs.nastepny') { namierzNastepny(I.namiar, g, I.sw.npcs); return true; }
    return false;
  },

  poKrokuFizyki(ctx) {
    if (!I.gotowy) return;
    I.czas += DT;
    krokCzujnikow(SensorSystem, I.sw, DT, I.klatka);
    krokSkanera(I.sk, I.czas, (e) => {
      I.nak.scan.reveal(e, { aff: afiliacja(e), kind: 'ship' }, I.czas);
    });
    pilnujCelu(I.namiar, I.sw.gracz);
    // obraz czujników (przebudowa co 0,2 s czasu logiki); impuls X zdradza gracza
    if (I.sk.pingSerial !== I.czPing) { I.czPing = I.sk.pingSerial; noteSensorPicturePing(I.obraz, I.sw.gracz); }
    I.czSwiat.player = I.sw.gracz; I.czSwiat.npcs = I.sw.npcs;
    updateSensorPicture(I.obraz, DT, I.czSwiat);
  },

  /** Po kamerze tej klatki (przed renderem): pozy encji z obrazu okrętów, widok HUD-u, wejście obrazu czujki. */
  poKamerze(ctx, t) {
    if (!I.gotowy) return;
    const t0 = performance.now();
    const zCz = t.teraz - I.tCzesci >= CZESCI_MS;
    if (zCz) I.tCzesci = t.teraz;
    odswiezEncje(ctx, zCz);
    I.widok.ustaw();
    const g = I.sw.gracz;
    if (g) I.widok.zDomyslne = g.z;
    I.pomiar.encjeMs = performance.now() - t0;
    // czujka: PPM trzymany w kamerze 40° (w wolnej PPM obraca kamerę — czujka gaśnie)
    I.czCzas += t.dtGry;
    const we = I.czWe;
    we.gracz = g; we.ppm = !!ctx.S.mysz.prawy && !I.wylaczony; we.tryb = ctx.kam.tryb; we.czas = I.czCzas;
    wejscieCzujki(I.czInp, we);
    stepCzujkaView(I.czView, t.dtK, I.czInp);
    packCzujkaView(I.czView, I.czIn, I.czInp);
    Czujniki.submit(I.czIn);
    I.pomiar.czujkaMs = performance.now() - t0 - I.pomiar.encjeMs;
  },

  poRenderze(ctx, t) {
    if (!I.gotowy) return;
    I.klatka++;
    const teraz = t.teraz;
    const g = I.sw.gracz;
    const t1 = performance.now();
    const naped = stanModulu(ctx.hak?.naped), walka = stanModulu(ctx.hak?.walka);
    // radar ~10 Hz (od razu po nowym impulsie i zmianie zasięgu)
    const zasieg = I.kokpit.getRadarRange();
    if (teraz - I.tRadar >= RADAR_MS || I.sk.pingSerial !== I.ostatniPing || zasieg !== I.ostatniZasieg) {
      I.tRadar = teraz; I.ostatniPing = I.sk.pingSerial; I.ostatniZasieg = zasieg;
      const we = I.weEnv;
      we.swiat = I.sw; we.skaner = I.sk; we.namiar = I.namiar; we.zasieg = zasieg; we.pauza = ctx.S.pauza;
      we.napedCel = naped?.cel || null; we.zasiegiBroni = walka?.zasiegi || null;
      odswiezEnv(I.env, we);
      I.feed = I.radar.collect(I.env);
    }
    const t2 = performance.now();
    I.pomiar.radarMs = t2 - t1;
    // kokpit ~30 Hz
    if (I.wylaczony) return;
    if (teraz - I.tKokpit >= KOKPIT_MS) {
      I.tKokpit = teraz;
      const we = I.weKokpit;
      we.gracz = g; we.bron = ctx.S.bron; we.kamera = ctx.kam.tryb; we.skaner = I.sk; we.namiar = I.namiar; we.radar = I.feed;
      we.naped = naped; we.walka = walka; we.dopalacz = !!t.wej?.dopalacz;
      we.lokacja = ctx.S.wlot ? `${ctx.S.wlot.nazwa} — atmosfera` : '';
      daneKokpitu(we, I.dane);
      I.kokpit.aktualizujGre(I.dane);
      I.pomiar.kokpitMs = performance.now() - t2;
    }
    // nakładka co klatkę (pozy tej klatki)
    const m = ctx.S.mysz, r = I.weRys;
    r.widok = I.widok; r.swiat = I.sw; r.namiar = I.namiar; r.skaner = I.sk; r.czas = I.czas;
    r.mysz.x = m.x; r.mysz.y = m.y; r.mysz.nad = I.mysz === true;
    r.bron = ctx.S.bron; r.walka = walka; r.kokpit = dolKokpitu(); r.tracks = I.kokpit.radar?.tracker?.tracks || null;
    r.bronZimna = !!naped?.warp;
    I.nak.rysuj(r);
    I.pomiar.nakladkaMs = I.nak.stat.rysMs;
    // kursor systemowy: celownik zastępuje go nad kanwą gry
    if (ctx.kanwa.style.cursor !== 'none') ctx.kanwa.style.cursor = 'none';
  },

  liniaHud() {
    if (!I.gotowy) return '';
    const c = I.namiar.cel;
    return `interfejs: skan ${I.sk.numer} (${I.sk.wykryte.length})${c ? ` · cel ${c.nazwa}` : ''}`;
  },

  hak(ctx) {
    return {
      /** Stan interfejsu dla narzędzi. */
      stan() {
        const g = I.sw?.gracz;
        return {
          gotowy: I.gotowy, czas: +I.czas.toFixed(3),
          gracz: g ? { x: g.x, y: g.y, z: g.z, wys: g.wys, kurs: g.kurs, szkielet: [g.hull.val, g.hull.max], plyty: [g.plyty, g.plytyMax], czesci: g.czesci } : null,
          okrety: I.sw ? I.sw.npcs.map((e) => ({ klucz: e.klucz, strona: e.strona, wrak: e.isWreck, x: e.x, y: e.y, z: e.z, swiadomosc: e._sensorAwareness })) : [],
          czesci: I.sw ? I.sw.czesci.length : 0,
          radar: I.feed ? { slady: I.feed.count, kontakty: I.feed.contacts.length, wrogowie: I.feed.counts.hostile, zasieg: I.feed.range, sladyNr: I.kokpit.radar?.tracker?.tracks?.size ?? 0 } : null,
          skaner: { numer: I.sk.numer, fala: !!I.sk.fala, wykryte: I.sk.wykryte.map((w) => ({ klucz: w.encja.klucz, odl: Math.round(w.odl) })), nakladka: I.nak.scan.count },
          namiar: { cel: I.namiar.cel?.klucz || null, powod: I.namiar.ostatniPowod },
          nakladka: { ...I.nak.stat },
          pomiar: { ...I.pomiar },
          czujka: { ...Czujniki.stats, wlaczona: !!I.czInp?.on, widoczna: !!I.czInp?.show, obraz: !!I.obraz?.ready },
          kokpit: { widoczny: !!I.kokpit?.host && !I.kokpit.host.hidden, skala: I.kokpit?.scale }
        };
      },
      skan: () => modulInterfejsu.akcja('interfejs.skan', ctx),
      /** Namiar na okręt `klucz` (null — zwolnij). */
      namierz(klucz) {
        if (!klucz) { zwolnij(I.namiar); return null; }
        const e = I.sw.npcs.find((x) => x.klucz === klucz);
        return e && namierz(I.namiar, I.sw.gracz, e) ? klucz : null;
      },
      nastepny: () => modulInterfejsu.akcja('interfejs.nastepny', ctx),
      /** Rzut środka okrętu `klucz` (z wysokością) kamerą ostatniej klatki: { x, y, depth } px CSS. */
      rzut(klucz) {
        const e = klucz === 'gracz' ? I.sw.gracz : I.sw.npcs.find((x) => x.klucz === klucz);
        return e ? { ...rzutEncji(I.widok, e, { x: 0, y: 0, depth: 1 }) } : null;
      },
      /** Kursor nad kanwą (celownik) — narzędzia zrzutów. */
      mysz(x, y) { ctx.S.mysz.x = x; ctx.S.mysz.y = y; I.mysz = true; },
      /** Kokpit widoczny / ukryty (pomiar czasu klatki z kokpitem i bez). */
      kokpit(wl = true) {
        I.wylaczony = !wl;
        if (I.kokpit?.host) I.kokpit.host.hidden = !wl;
        I.nak.kanwa.style.display = wl ? '' : 'none';
        if (!wl) ctx.kanwa.style.cursor = 'crosshair';
        return wl;
      },
      zasiegRadaru: (r) => { I.kokpit.setRadarRange(r); return I.kokpit.getRadarRange(); },
      /** Czujka (PPM) wł. / wył. — narzędzia (kierunek z kursora `mysz`). */
      czujka(wl = true) { ctx.S.mysz.prawy = !!wl; return wl; }
    };
  }
};

/** Dolny margines znaczników krawędzi [px CSS]: kopuła kokpitu i szyny (skala kokpitu). */
function dolKokpitu() {
  const s = I.kokpit?.scale || 1;
  return Math.round(250 * s);
}
