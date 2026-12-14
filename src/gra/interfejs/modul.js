// ============================================================
// NOWA GRA — MODUŁ INTERFEJSU (krok 4 planu `docs/PLAN-nowa-gra-3d.md`: kokpit, radar, skaner, namierzanie, znaczniki,
// celownik). Kontrakt haków: `src/gra/moduly.js`; reguła obszaru: `.claude/rules/interfejs-gry.md`.
//
// To tylko KLEJ STRONY: lustro fizyki → encje interfejsu (`encje.js`, czyste) → kokpit (DOM, `kokpit.js`), radar
// (`radar.js` → `radarFeed`), skan (`skaner.js`, czysty), namiar (`namierzanie.js`, czysty), nakładka 2D (`nakladka.js`).
// Rytm: logika skanu, namiaru i czujników — po każdym kroku fizyki (`poKrokuFizyki`, czas fizyki); pozy encji i nakładka
// — co klatkę obrazu (`poRenderze`, poza obrazu tej klatki); radar ~10 Hz, kokpit ~30 Hz, części okrętów ~10 Hz.
// Mały HUD kroku 1 (`#hud`) to widok deweloperski — ukryty na starcie, H go pokazuje.
// Czujka (PPM, `src/3d/czujniki/`) NIE jest wpięta: jej obraz rysuje się tylko kamerą ortograficzną, a gra ma jedną
// kamerę perspektywy — do rundy „czujka w perspektywie” (plan: reguła `interfejs-gry`) moduł jej nie importuje.
// Globale okna, które zostają: `window.CockpitUI` / `window.cockpitUI` (ustawia je sam `CockpitUI.init` starej gry).
// ============================================================
import { SensorSystem } from '../../game/sensorSystem.js';
import { createRadarFeed } from '../../ui/radar/radarFeed.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu, afiliacja } from './encje.js';
import { utworzEnvRadaru, odswiezEnv, cechyTerenu, krokCzujnikow } from './radar.js';
import { utworzSkaner, impuls, krokSkanera } from './skaner.js';
import { utworzNamiar, namierzT, namierzNastepny, namierz, zwolnij, pilnujCelu, encjaPodKursorem } from './namierzanie.js';
import { KokpitGry } from './kokpit.js';
import { daneKokpitu, utworzDaneKokpitu, opisCelu, stanNapedu, utworzStanNapedu, stanWalki, utworzStanWalki } from './kokpitDane.js';
import { utworzNakladke, rzutEncji } from './nakladka.js';
import { utworzWidok, punktCelowaniaSceny } from './widok.js';

const RADAR_MS = 100;
const KOKPIT_MS = 33;
const CZESCI_MS = 100;

/** Stan modułu (jeden na stronę). */
const I = {
  sw: null, widok: null, env: null, feed: null, radar: null, sk: null, namiar: null, kokpit: null, dane: null, nak: null,
  czas: 0, klatka: 0, zPl: 0, odczyty: [], klasy: {}, tRadar: -1e9, tKokpit: -1e9, tCzesci: -1e9, zasieg: 0,
  ostatniPing: -1, ostatniZasieg: 0, pomiar: { kokpitMs: 0, radarMs: 0, nakladkaMs: 0, encjeMs: 0 }, gotowy: false, wylaczony: false,
  kursor: '', punkt: [0, 0, 0], dpr: 1, zFali: 0,
  // stan modułów kroków 2 i 3 po adapterach (`kokpitDane.js`, obiekty trwałe)
  naped: utworzStanNapedu(), walka: utworzStanWalki(),
  // wejścia co klatkę (obiekty trwałe — bez alokacji w klatce)
  weEnv: { swiat: null, skaner: null, namiar: null, zasieg: 0, pauza: false, napedCel: null, zasiegiBroni: null },
  weKokpit: { gracz: null, bron: '', kamera: 'zablokowana', skaner: null, namiar: null, radar: null, naped: null, walka: null, dopalacz: false, lokacja: '' },
  weRys: { widok: null, swiat: null, namiar: null, skaner: null, czas: 0, mysz: { x: 0, y: 0, nad: true }, bron: '', walka: null, kokpit: 0,
    tracks: null, SensorSystem, pokazCelownik: true, bronZimna: false, punkt: null, zFali: 0 }
};

/** Migawka napędu kroku 2 (`window.__gra.naped.stan()`) albo null. */
function migawkaNapedu(h) {
  if (!h || typeof h.stan !== 'function') return null;
  try { return h.stan() || null; } catch { return null; }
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
      // opis celu do karty: obiekt trwały na encji (karta i znaczki namiaru czytają kilka celów naraz)
      opis: (e) => opisCelu(e, I.sw.gracz, I.namiar, e._opisKarty || (e._opisKarty = {}))
    });
    kp.init();
    // mały HUD kroku 1 schowany przy kokpicie (`body.z-kokpitem` w `gra.html`); H (`bez-hud`) chowa cały interfejs
    document.body.classList.add('z-kokpitem');
    // karta celu i wyniki skanu pod panelem celów podróży kroku 2 (prawy górny róg) — wysokość panelu do zmiennej CSS
    const panelNapedu = document.getElementById('naped-panel');
    if (panelNapedu && kp.host && typeof ResizeObserver === 'function') {
      const ustawPod = () => {
        const r = panelNapedu.getBoundingClientRect();
        kp.host.style.setProperty('--pod-napedem', r.height > 0 ? `${Math.round(r.bottom + 8)}px` : '0px');
      };
      new ResizeObserver(ustawPod).observe(panelNapedu);
      ustawPod();
    }
    // nakładka 2D (blok „KOKPIT” w `gra.html`; utworzona tu, gdy jej nie ma)
    let kanwa = document.getElementById('interfejs-nakladka');
    if (!kanwa) { kanwa = document.createElement('canvas'); kanwa.id = 'interfejs-nakladka'; document.body.appendChild(kanwa); }
    I.nak = utworzNakladke(kanwa);
    I.dpr = devicePixelRatio || 1;
    I.nak.rozmiar(ctx.okno.W, ctx.okno.H, I.dpr);
    window.addEventListener('resize', () => { I.dpr = devicePixelRatio || 1; I.nak.rozmiar(innerWidth, innerHeight, I.dpr); });
    // celownik dopiero po pierwszym ruchu myszy nad grą; znika, gdy mysz wyjdzie z okna
    I.mysz = false;
    ctx.kanwa.addEventListener('pointermove', () => { I.mysz = true; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { I.mysz = false; });
    I.kursor = ctx.kanwa.style.cursor || '';
    I.gotowy = true;
  },

  akcja(id, ctx) {
    if (!I.gotowy) return false;
    const g = I.sw.gracz;
    if (id === 'interfejs.skan') {
      const f = impuls(I.sk, g, I.sw.npcs, I.czas);
      if (f) {
        I.zFali = f.z;      // fala zostaje na wysokości impulsu (okręt może dalej wznosić się / opadać)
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
  },

  /** Po kamerze tej klatki (przed renderem): pozy encji z obrazu okrętów, widok HUD-u. */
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
  },

  poRenderze(ctx, t) {
    if (!I.gotowy) return;
    I.klatka++;
    const teraz = t.teraz;
    const g = I.sw.gracz;
    const t1 = performance.now();
    // stan kroków 2 i 3 po adapterach: napęd co klatkę (tanio — migawka z lustra), grupy broni w rytmie kokpitu
    const naped = stanNapedu(migawkaNapedu(ctx.hak?.naped), ctx.u, I.naped);
    const walka = I.walka;
    // zmiana DPR bez zdarzenia resize (okno przeniesione na inny monitor, zoom strony)
    const dpr = devicePixelRatio || 1;
    if (dpr !== I.dpr) { I.dpr = dpr; I.nak.rozmiar(innerWidth, innerHeight, dpr); }
    // radar ~10 Hz (od razu po nowym impulsie i zmianie zasięgu)
    const zasieg = I.kokpit.getRadarRange();
    if (teraz - I.tRadar >= RADAR_MS || I.sk.pingSerial !== I.ostatniPing || zasieg !== I.ostatniZasieg) {
      I.tRadar = teraz; I.ostatniPing = I.sk.pingSerial; I.ostatniZasieg = zasieg;
      const we = I.weEnv;
      we.swiat = I.sw; we.skaner = I.sk; we.namiar = I.namiar; we.zasieg = zasieg; we.pauza = ctx.S.pauza;
      we.napedCel = naped.cel; we.zasiegiBroni = null;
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
      stanWalki(ctx.hak?.walka, walka);
      we.naped = naped; we.walka = walka; we.dopalacz = !!t.wej?.dopalacz;
      const wlot = ctx.S.wlot ? ctx.S.wlot.nazwa : '';
      if (wlot !== I._wlot) { I._wlot = wlot; I._lokacja = wlot ? `${wlot} — atmosfera` : ''; }
      we.lokacja = I._lokacja;
      daneKokpitu(we, I.dane);
      I.kokpit.aktualizujGre(I.dane);
      I.pomiar.kokpitMs = performance.now() - t2;
    }
    // nakładka co klatkę (pozy tej klatki)
    const m = ctx.S.mysz, r = I.weRys;
    r.widok = I.widok; r.swiat = I.sw; r.namiar = I.namiar; r.skaner = I.sk; r.czas = I.czas;
    r.mysz.x = m.x; r.mysz.y = m.y; r.mysz.nad = I.mysz === true;
    r.bron = ctx.S.bron; r.walka = walka; r.kokpit = dolKokpitu(); r.tracks = I.kokpit.radar?.tracker?.tracks || null;
    r.bronZimna = naped.zimna;
    r.zFali = I.zFali;
    // celownik: punkt celowania kroku 3 (punkt sceny z haka `walka.punktCelowania`); bez haka — bez celownika
    r.punkt = punktCelowaniaSceny(ctx.hak?.walka, ctx.u, I.punkt);
    I.nak.rysuj(r);
    I.pomiar.nakladkaMs = I.nak.stat.rysMs;
    // kursor systemowy: celownik zastępuje go nad kanwą gry; bez celownika — kursor strony
    const kursor = I.nak.stat.celownik ? 'none' : I.kursor;
    if (ctx.kanwa.style.cursor !== kursor) ctx.kanwa.style.cursor = kursor;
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
          namiar: { cel: I.namiar.cel?.klucz || null, id: I.namiar.cel?.id || null, martwy: !!I.namiar.cel?.dead, powod: I.namiar.ostatniPowod },
          naped: { tryb: I.naped.tryb, napis: I.naped.napis, warpState: I.naped.warpState, vMax: I.naped.vMax, zimna: I.naped.zimna, cel: I.naped.cel ? { ...I.naped.cel } : null },
          walka: { jest: I.walka.jest, wReku: I.walka.wReku, sloty: ['main', 'special', 'missile'].map((k) => ({ slot: k, nazwa: I.walka[k].nazwa, gotowosc: +I.walka[k].gotowosc.toFixed(2), zywe: I.walka[k].zywe, wReku: I.walka[k].wReku })) },
          linia: I.dane ? { ...I.dane.linia, _c: undefined } : null,
          nakladka: { ...I.nak.stat },
          pomiar: { ...I.pomiar },
          kamera: ctx.kam.cam.stan,
          kokpit: { widoczny: !!I.kokpit?.host && !I.kokpit.host.hidden, skala: I.kokpit?.scale }
        };
      },
      skan: () => modulInterfejsu.akcja('interfejs.skan', ctx),
      /** Namiar na okręt `klucz` (null — zwolnij). */
      namierz(klucz) {
        // liczba — id okrętu świata (`okret-<id>`, okręty dodane w biegu mają ten sam model), napis — klucz modelu
        if (!klucz) { zwolnij(I.namiar); return null; }
        const e = typeof klucz === 'number' ? I.sw.npcs.find((x) => x.id === `okret-${klucz}`) : I.sw.npcs.find((x) => x.klucz === klucz);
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
      /** PPM trzymany / puszczony (narzędzia: w stanie zablokowanym PPM nic nie robi — czujka niewpięta). */
      ppm(wl = true) { ctx.S.mysz.prawy = !!wl; return wl; }
    };
  }
};

/** Dolny margines znaczników krawędzi [px CSS]: kopuła kokpitu i szyny (skala kokpitu). */
function dolKokpitu() {
  const s = I.kokpit?.scale || 1;
  return Math.round(250 * s);
}
