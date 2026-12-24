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
// NAMIERZANIE CIAŁ (prośba użytkownika 2026-12-14): kursor przytrzymany na ciele z listy celów podróży kroku 2 ładuje
// pierścień (`namiarCial.js`), po naładowaniu ciało = wybrany cel podróży (to samo co N / B — `naped.wybierz`), PPM klik na
// nim = TRAVEL TO (`naped.lecDoWybranego` — jak Enter, bez przerywania trwającej podróży). Okręty mają pierwszeństwo;
// kursor nad kokpitem, panelem napędu i kartą celu niczego nie ładuje.
// HOLOGRAM okrętu i tarczy zamiast łuków KADŁUB / TARCZA (`hologram.js`, przełącznik „Kadłub i tarcza w kokpicie”).
// Globale okna, które zostają: `window.CockpitUI` / `window.cockpitUI` (ustawia je sam `CockpitUI.init` starej gry).
// ============================================================
import { gestoscPowietrza } from '../../game/planeta21/uklad.js';
import { SensorSystem } from '../../game/sensorSystem.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { createRadarFeed } from '../../ui/radar/radarFeed.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu, afiliacja, ustawMaszyny } from './encje.js';
import { utworzEnvRadaru, odswiezEnv, krokCzujnikow } from './radar.js';
import { utworzSkaner, impuls, krokSkanera } from './skaner.js';
import { utworzNamiar, namierzT, namierzNastepny, namierz, zwolnij, pilnujCelu, encjaPodKursorem, zasiegNamiaru, ustawZasiegBroniNamiaru } from './namierzanie.js';
import { KokpitHologramu } from './kokpitHologram.js';
import { HologramKokpitu, PRZELACZNIK_HOLOGRAMU } from './hologram.js';
import { BOMBY } from '../../okrety-szkielet/walka/bomby.js';
import { daneKokpitu, utworzDaneKokpitu, opisCelu, stanNapedu, utworzStanNapedu, stanWalki, utworzStanWalki } from './kokpitDane.js';
import { utworzNakladke, rzutEncji } from './nakladka.js';
import { utworzWidok, punktCelowaniaSceny } from './widok.js';
import { NAMIAR_CIAL, PRZELACZNIKI_NAMIARU, ustawNastaweNamiaru, ladowanieWstrzymane, utworzNamiarCial, rzutujCiala, kandydatPodKursorem, krokNamiaruCial, ppmWcisniety, ppmRuch, ppmPuszczony } from './namiarCial.js';
import { podlaczRadar3D } from './radar3d.js';

const RADAR_MS = 100;
const KOKPIT_MS = 33;
const CZESCI_MS = 100;

/** Stan modułu (jeden na stronę). */
const I = {
  sw: null, widok: null, env: null, feed: null, radar: null, sk: null, namiar: null, kokpit: null, dane: null, nak: null,
  czas: 0, klatka: 0, zPl: 0, odczyty: [], klasy: {}, tRadar: -1e9, tKokpit: -1e9, tCzesci: -1e9, zasieg: 0,
  ostatniPing: -1, ostatniZasieg: 0, pomiar: { kokpitMs: 0, radarMs: 0, nakladkaMs: 0, encjeMs: 0 }, gotowy: false, wylaczony: false,
  // hologram okrętu (null — brak bryły okrętu, na kopule zostają łuki) i jego wejście klatki (obiekt trwały)
  holo: null, weHolo: { fiz: null, dt: 0, dtK: 0, W: 0, H: 0, widac: true, strefa: null },
  kursor: '', punkt: [0, 0, 0], dpr: 1, zFali: 0,
  // stan modułów kroków 2 i 3 po adapterach (`kokpitDane.js`, obiekty trwałe)
  naped: utworzStanNapedu(), walka: utworzStanWalki(),
  // namierzanie ciał kursorem: stan ładowania, cele napędu (~10 Hz), ich rzuty (co klatkę), strefy paneli (px CSS)
  nc: utworzNamiarCial(), cele: null, rzutyCial: [], tCele: -1e9, kandydat: null, nadKanwa: false,
  // [0] panel napędu, [1] karta celu, [2] wyniki skanu, [3] kokpit, [4–5] przycisk i panel F2, [6–7] przycisk i panel G,
  // [8] hologram okrętu
  strefy: Array.from({ length: 9 }, () => ({ x0: 0, y0: 0, x1: 0, y1: 0 })),
  przyciski: 0,  // `e.buttons` ostatniego zdarzenia wskaźnika na kanwie (1 LPM, 2 PPM, 4 ŚPM)
  wejMysz: { lewy: false, prawy: false, srodek: false },   // wejście `ladowanieWstrzymane` (obiekt trwały)
  przel: null,   // { przycisk, panel } panelu przełączników (moduł panelu startuje po interfejsie — szukane ~10 Hz)
  ciala: { rzuty: null, nc: null, wybrany: null, kandydat: null, lot: null, podroz: false },
  // wejścia co klatkę (obiekty trwałe — bez alokacji w klatce)
  weEnv: { swiat: null, skaner: null, namiar: null, zasieg: 0, pauza: false, napedCel: null, zasiegiBroni: null },
  weKokpit: { gracz: null, bron: '', kamera: 'zablokowana', skaner: null, namiar: null, radar: null, naped: null, walka: null, dopalacz: false, lokacja: '',
    stabilizacja: true, powrot: false },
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
  // maszyny innych modułów (myśliwce — `ctx.encjeDodatkowe`, kształt encji `encje.js`): OSOBNA lista `sw.maszyny` — radar
  // i kwadraty IFF; namiar T / Tab, skan X i `SensorSystem` liczą tylko okręty (`sw.npcs`)
  ustawMaszyny(I.sw, ctx.encjeDodatkowe);
}

export const modulInterfejsu = {
  nazwa: 'interfejs',

  async start(ctx) {
    // mgła wojny wyłączona (post mgły na ścieżce jednego świata nie działa — reguła `gra-3d`); czujniki w kole 18 km
    SensorSystem.setFogEnabled(false);
    SensorSystem.init();
    for (const [k, m] of Object.entries(MODELE_SZKIELETU)) I.klasy[k] = m.klasa;
    I.zPl = ctx.fiz.zStartu ?? 0;     // nie z pozy gracza: start nad planetą ustawia go setki km od płaszczyzny gry
    I.sw = utworzSwiatInterfejsu();
    I.widok = utworzWidok(ctx.kam);
    I.sk = utworzSkaner();
    I.namiar = utworzNamiar();
    I.radar = createRadarFeed();
    I.env = utworzEnvRadaru();
    I.dane = utworzDaneKokpitu();
    odswiezEncje(ctx, true);
    // kokpit (DOM w shadow root `#cockpit-ui-host` — blok „KOKPIT” w `gra.html`)
    const kp = I.kokpit = new KokpitHologramu({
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
    const floty = document.getElementById('floty-przycisk'), panelFlot = document.getElementById('floty-panel');
    // strefy paneli (px CSS) — znaczniki ciał ich nie zasłaniają, kursor nad nimi niczego nie ładuje: panel napędu, karta
    // celu, wyniki skanu (prostokąty z `getBoundingClientRect` przy zmianie rozmiaru, nie co klatkę)
    const zapiszStrefe = (o, el) => {
      const r = el && !el.hidden ? el.getBoundingClientRect() : null;
      if (r && r.width > 0 && r.height > 0) { o.x0 = r.left; o.y0 = r.top; o.x1 = r.right; o.y1 = r.bottom; } else { o.x0 = o.y0 = o.x1 = o.y1 = 0; }
    };
    const odswiezStrefy = () => {
      zapiszStrefe(I.strefy[0], panelNapedu); zapiszStrefe(I.strefy[1], kp.els?.targetPanel); zapiszStrefe(I.strefy[2], kp.els?.scanPanel);
      zapiszStrefe(I.strefy[4], I.przel?.przycisk); zapiszStrefe(I.strefy[5], I.przel?.panel);
      zapiszStrefe(I.strefy[6], floty); zapiszStrefe(I.strefy[7], panelFlot);
    };
    // panel przełączników (lewy dolny róg) powstaje w starcie swojego modułu, PO interfejsie: elementy szukane w klatce
    // (~10 Hz, `krokCial`) do znalezienia, potem `ResizeObserver` (otwarcie / zamknięcie panelu zmienia jego rozmiar)
    // napis przejazdu i tablica rozjazdu toru (obiekty trwałe modułu toru, który startuje wcześniej)
    I.strefy.length = 9; if (ctx.tor?.strefy) I.strefy.push(...ctx.tor.strefy);
    I.szukajPrzel = () => {
      const przycisk = document.getElementById('przelaczniki-przycisk'), panel = document.getElementById('przelaczniki-panel');
      if (!przycisk || !panel) return;
      I.przel = { przycisk, panel };
      if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(odswiezStrefy); ro.observe(przycisk); ro.observe(panel); }
      odswiezStrefy();
    };
    // przełączniki w grze (panel F2): namierzanie planet — czas ładowania, etykiety, groty przy krawędzi (od razu)
    const R = ctx.przelaczniki;
    if (R && typeof R.dodaj === 'function') {
      for (const p of PRZELACZNIKI_NAMIARU) {
        try {
          const zastosuj = (v) => ustawNastaweNamiaru(p, v);
          zastosuj(R.ma?.(p.id) ? R.wartosc(p.id) : R.dodaj({ ...p, przyZmianie: zastosuj }));
        } catch (e) { ctx.zglos?.(`interfejs: przełącznik ${p.id} — ${e?.stack || e}`); }
      }
    }
    I.radar3d = podlaczRadar3D(ctx, kp, I.sw, I.env);     // radar 3D w kopule kokpitu
    if (panelNapedu && kp.host && typeof ResizeObserver === 'function') {
      const ustawPod = () => {
        const r = panelNapedu.getBoundingClientRect();
        kp.host.style.setProperty('--pod-napedem', r.height > 0 ? `${Math.round(r.bottom + 8)}px` : '0px');
        odswiezStrefy();
      };
      new ResizeObserver(ustawPod).observe(panelNapedu);
      ustawPod();
    }
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(odswiezStrefy);
      // Pokazanie licznika P przesuwa panel flot.
      for (const el of [kp.els?.targetPanel, kp.els?.scanPanel, floty, panelFlot, document.getElementById('perf-gry')]) if (el) ro.observe(el);
    }
    window.addEventListener('resize', odswiezStrefy);
    // nakładka 2D (blok „KOKPIT” w `gra.html`; utworzona tu, gdy jej nie ma)
    let kanwa = document.getElementById('interfejs-nakladka');
    if (!kanwa) { kanwa = document.createElement('canvas'); kanwa.id = 'interfejs-nakladka'; document.body.appendChild(kanwa); }
    I.nak = utworzNakladke(kanwa);
    I.dpr = devicePixelRatio || 1;
    I.nak.rozmiar(ctx.okno.W, ctx.okno.H, I.dpr);
    window.addEventListener('resize', () => { I.dpr = devicePixelRatio || 1; I.nak.rozmiar(innerWidth, innerHeight, I.dpr); });
    // celownik dopiero po pierwszym ruchu myszy nad grą; znika, gdy mysz wyjdzie z okna
    I.mysz = false;
    ctx.kanwa.addEventListener('pointermove', () => { I.mysz = true; I.nadKanwa = true; }, { passive: true });
    // kursor nad kokpitem / panelami (DOM nad kanwą) — kanwa traci wskaźnik: ciała się nie ładują
    ctx.kanwa.addEventListener('pointerleave', () => { I.nadKanwa = false; });
    // przyciski myszy na kanwie (`e.buttons`) — własny słuchacz: moduł walki zużywa LPM w trybie wież, zanim powłoka ustawi
    // `S.mysz.lewy`, a ładowanie namiaru ciał ma stać przy każdym ogniu (`ladowanieWstrzymane`)
    const przyciski = (e) => { I.przyciski = e.buttons | 0; };
    for (const typ of ['pointerdown', 'pointerup', 'pointermove']) ctx.kanwa.addEventListener(typ, przyciski, { passive: true });
    ctx.kanwa.addEventListener('pointercancel', () => { I.przyciski = 0; });
    window.addEventListener('blur', () => { I.przyciski = 0; });
    document.documentElement.addEventListener('pointerleave', () => { I.mysz = false; I.nadKanwa = false; });
    // hologram okrętu i tarczy: bryła z LOD okrętu gracza, przełącznik w grze (F2); bez bryły zostają łuki na kopule
    try {
      const holo = new HologramKokpitu(kp);
      if (await holo.zbuduj(ctx.fiz, ctx.S.uwagi)) {
        const P = PRZELACZNIK_HOLOGRAMU, zastosuj = (v) => holo.ustaw(v !== 'luki');   // po błędzie (`zgas`) zostają łuki
        I.holo = holo; I.weHolo.strefa = I.strefy[8];
        holo.naBlad = (powod) => {
          const s = I.strefy[8]; s.x0 = s.y0 = s.x1 = s.y1 = 0;
          I.holo = null; ctx.zglos?.(`interfejs: hologram okrętu — ${powod}`);
        };
        zastosuj(R && typeof R.dodaj === 'function' ? (R.ma?.(P.id) ? R.wartosc(P.id) : R.dodaj({ ...P, przyZmianie: zastosuj })) : P.domyslna);
      } else ctx.S.uwagi.push(`hologram okrętu pominięty — ${holo.stat.blad}`);
    } catch (e) { I.holo = null; ctx.zglos?.(`interfejs: hologram okrętu — ${e?.stack || e}`); }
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
    if (I.holo) I.holo.zdarzenia(ctx.fiz);
    if (!shipPowerOn(ctx.fiz.gracz)) I.sk.fala = null;
    krokSkanera(I.sk, I.czas, (e) => {
      I.nak.scan.reveal(e, { aff: afiliacja(e), kind: 'ship' }, I.czas);
    });
    // zasięg namiaru pokrywa broń: ≥ 1,1 × największy zasięg broni gracza po mnożniku (moduł walki)
    ustawZasiegBroniNamiaru(ctx.hak?.walka?.zasiegMaks?.() || 0);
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
      // obrót kadłuba (lustro z migawki): stabilizacja (L), powrót do płaszczyzny gry (Home)
      we.stabilizacja = ctx.fiz?.stabilizacja !== false; we.powrot = !!ctx.fiz?.powrotPlaszczyzny;
      const wlot = ctx.S.wlot ? ctx.S.wlot.nazwa : '';
      if (wlot !== I._wlot) { I._wlot = wlot; I._lokacja = wlot ? `${wlot} — ${gestoscPowietrza(ctx.S.wlot) > 0 ? 'atmosfera' : 'strefa lądowania'}` : ''; }
      we.lokacja = I._lokacja;
      we.atmosfera = ctx.fiz.atmosfera;
      daneKokpitu(we, I.dane);
      I.kokpit.aktualizujGre(I.dane, ctx.fiz.bomby?.lustro?.gotowe[BOMBY.supernova.nr],
        ctx.fiz.gracz?.d.klucz === 'atlas' ? ctx.fiz.superbronie?.stan : ctx.fiz.gracz?.deimos?.stan);
      I.pomiar.kokpitMs = performance.now() - t2;
    }
    I.radar3d.klatka(t);
    // hologram po odczytach kokpitu (te same wygładzone liczby), przed nakładką (jego prostokąt jest strefą napisów)
    if (I.holo) klatkaHologramu(ctx, t);
    // nakładka co klatkę (pozy tej klatki)
    const m = ctx.S.mysz, r = I.weRys;
    r.widok = I.widok; r.swiat = I.sw; r.namiar = I.namiar; r.skaner = I.sk; r.czas = I.czas;
    r.mysz.x = m.x; r.mysz.y = m.y; r.mysz.nad = I.mysz === true;
    r.bron = ctx.S.bron; r.walka = walka; r.kokpit = dolKokpitu(); r.tracks = I.kokpit.radar?.tracker?.tracks || null;
    r.bronZimna = naped.zimna;
    r.superbron = ctx.superbronie;
    r.kameraSuperbroni = t.cam;
    r.zFali = I.zFali;
    // celownik: punkt celowania kroku 3 (punkt sceny z haka `walka.punktCelowania`); bez haka — bez celownika
    r.punkt = punktCelowaniaSceny(ctx.hak?.walka, ctx.u, I.punkt);
    // kierowanie ogniem: cele wskazane (znaczniki z kolejnością), tryb namierzania, napis salwy przy celowniku
    r.cele = typeof ctx.hak?.walka?.obrazCelow === 'function' ? ctx.hak.walka.obrazCelow() : null;
    // namierzanie ciał kursorem (cele podróży kroku 2)
    r.strefy = I.strefy;
    r.ciala = krokCial(ctx, t, naped);
    I.nak.rysuj(r);
    I.pomiar.nakladkaMs = I.nak.stat.rysMs;
    // kursor systemowy: celownik zastępuje go nad kanwą gry; bez celownika — kursor strony
    const kursor = I.nak.stat.celownik ? 'none' : I.kursor;
    if (ctx.kanwa.style.cursor !== kursor) ctx.kanwa.style.cursor = kursor;
  },

  /** Mysz na kanwie: PPM klik (bez przeciągnięcia) na oznaczonym ciele = TRAVEL TO. Zdarzeń nie zużywa (obrót kamery). */
  wskaznik(typ, e, ctx) {
    if (!I.gotowy) return false;
    const nc = I.nc, teraz = performance.now();
    if (typ === 'down' && e.button === 2) ppmWcisniety(nc, e.clientX, e.clientY, teraz);
    else if (typ === 'move') ppmRuch(nc, e.clientX, e.clientY);
    else if (typ === 'up' && e.button === 2 && ppmPuszczony(nc, e.clientX, e.clientY, teraz)) {
      const h = ctx.hak?.naped, wybrany = h?.wybrany?.() || null;
      if (wybrany && I.kandydat === wybrany) {
        const ok = h.lecDoWybranego?.();
        const c = I.cele ? I.cele.find((q) => q.id === wybrany) : null;
        I.kokpit.pushAlert?.(ok ? `TRAVEL TO: ${c?.nazwa || wybrany}` : 'Podróż trwa — przerwanie: Enter', { tone: ok ? 'info' : 'warn', duration: 1.6 });
        I.ppmLec = (I.ppmLec || 0) + (ok ? 1 : 0);
      }
    }
    return false;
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
          gracz: g ? { x: g.x, y: g.y, z: g.z, wys: g.wys, kurs: g.kurs, kadlub: g.hp, szkielet: [g.belki, g.belkiMax], plyty: [g.plyty, g.plytyMax], czesci: g.czesci } : null,
          okrety: I.sw ? I.sw.npcs.map((e) => ({ klucz: e.klucz, strona: e.strona, wrak: e.isWreck, x: e.x, y: e.y, z: e.z, swiadomosc: e._sensorAwareness })) : [],
          czesci: I.sw ? I.sw.czesci.length : 0,
          radar: I.feed ? { slady: I.feed.count, kontakty: I.feed.contacts.length, wrogowie: I.feed.counts.hostile, zasieg: I.feed.range, sladyNr: I.kokpit.radar?.tracker?.tracks?.size ?? 0 } : null,
          skaner: { numer: I.sk.numer, fala: !!I.sk.fala, wykryte: I.sk.wykryte.map((w) => ({ klucz: w.encja.klucz, odl: Math.round(w.odl) })), nakladka: I.nak.scan.count },
          namiar: { cel: I.namiar.cel?.klucz || null, id: I.namiar.cel?.id || null, martwy: !!I.namiar.cel?.dead, powod: I.namiar.ostatniPowod },
          naped: { tryb: I.naped.tryb, napis: I.naped.napis, warpState: I.naped.warpState, vMax: I.naped.vMax, zimna: I.naped.zimna, cel: I.naped.cel ? { ...I.naped.cel } : null },
          walka: { jest: I.walka.jest, wReku: I.walka.wReku, zasieg: Number.isFinite(I.walka.zasieg) ? I.walka.zasieg : null, sloty: ['main', 'special', 'missile'].map((k) => ({ slot: k, nazwa: I.walka[k].nazwa, gotowosc: +I.walka[k].gotowosc.toFixed(2), zywe: I.walka[k].zywe, wReku: I.walka[k].wReku })) },
          linia: I.dane ? { ...I.dane.linia, _c: undefined } : null,
          nakladka: { ...I.nak.stat },
          pomiar: { ...I.pomiar },
          kamera: ctx.kam.cam.stan,
          ciala: { kandydat: I.kandydat, ladowany: I.nc.ladowany, ladunek: +I.nc.ladunek.toFixed(3), zanik: I.nc.zanik, naladowano: I.nc.naladowano,
            wybrany: I.ciala.wybrany, ppmLec: I.ppmLec || 0, nadKanwa: I.nadKanwa, malych: I.nak.stat.malych,
            px: I.nak.stat.cialo ? { ...I.nak.stat.cialo } : null,
            rzuty: I.rzutyCial.map((q) => ({ id: q.id, x: +q.x.toFixed(1), y: +q.y.toFixed(1), rp: +q.rp.toFixed(1), wKadrze: q.wKadrze, przed: q.przed,
              kraw: q.naKrawedzi ? { x: +q.kraw.x.toFixed(1), y: +q.kraw.y.toFixed(1) } : null })),
            nastawy: { ...NAMIAR_CIAL }, strefy: I.strefy.map((r) => ({ ...r })) },
          kokpit: { widoczny: !!I.kokpit?.host && !I.kokpit.host.hidden, skala: I.kokpit?.scale },
          hologram: I.holo ? I.holo.stan() : null
        };
      },
      skan: () => modulInterfejsu.akcja('interfejs.skan', ctx),
      /** Hologram okrętu (`HologramKokpitu`) albo null — narzędzie `scripts/webgpu/hologram-gra.mjs`. */
      hologram: () => I.holo,
      /** Encja na namiarze (obiekt trwały) albo null — kadr bitwy (`src/gra/kadr/modul.js`), co klatkę, bez alokacji. */
      celNamiaru: () => I.namiar?.cel || null,
      /** Strefy UI (px CSS, obiekty trwałe: [0] panel napędu, [1] karta celu, [2] skan, [3] kokpit, [4]/[5] przełączniki,
       * [6]/[7] floty, [8] hologram okrętu, [9]/[10] napis przejazdu i tablica rozjazdu toru — tylko z torem)
       * albo null bez widocznego kokpitu — kadr bitwy nie kładzie w nie celów. */
      strefyUi: () => (I.gotowy && !I.wylaczony && I.kokpit?.host && !I.kokpit.host.hidden ? I.strefy : null),
      /** Id okrętu świata pod namiarem T / Tab (−1 — brak): moduł walki stawia go pierwszym na liście celów automatu. */
      namiarOkret() { const c = I.namiar?.cel; return c && !c.dead && c._ok ? c._ok.id : -1; },
      /** Okręt lustra pod namiarem (obiekt — moduł walki sprawdza, że jest w bieżącym świecie, i stronę) albo null. */
      namiarOkretObj() { const c = I.namiar?.cel; return c && !c.dead && c._ok ? c._ok : null; },
      /** Zasięg namiaru gracza [j.] (`resolveShipSensors`: lockRange) — cele wskazane dalej spadają z listy. */
      zasiegNamiaru: () => zasiegNamiaru(I.sw?.gracz),
      /** Namiar na okręt `klucz` (null — zwolnij). */
      namierz(klucz) {
        // liczba — id okrętu świata (`okret-<id>`, okręty dodane w biegu mają ten sam model), napis — klucz modelu
        if (!klucz) { zwolnij(I.namiar); return null; }
        const e = typeof klucz === 'number' ? I.sw.npcs.find((x) => x.id === `okret-${klucz}`) : I.sw.npcs.find((x) => x.klucz === klucz);
        return e && namierz(I.namiar, I.sw.gracz, e) ? klucz : null;
      },
      nastepny: () => modulInterfejsu.akcja('interfejs.nastepny', ctx),
      /** Rzut środka okrętu `klucz` (z wysokością) kamerą ostatniej klatki: { x, y, depth } px CSS. */
      /** Prostokąty napisów nakładki ostatniej klatki (układ napisów — narzędzia sprawdzają, że się nie nakładają). */
      napisy: () => I.nak.napisy(),
      rzut(klucz) {
        const e = klucz === 'gracz' ? I.sw.gracz : I.sw.npcs.find((x) => x.klucz === klucz);
        return e ? { ...rzutEncji(I.widok, e, { x: 0, y: 0, depth: 1 }) } : null;
      },
      /** Kursor nad kanwą (celownik, namierzanie ciał) — narzędzia zrzutów. */
      mysz(x, y) { ctx.S.mysz.x = x; ctx.S.mysz.y = y; I.mysz = true; I.nadKanwa = true; },
      /** Nastawy namierzania ciał (`NAMIAR_CIAL` — te same, które podepnie panel przełączników): zmiana pól → kopia. */
      nastawy(o = {}) { for (const k of Object.keys(o)) if (k in NAMIAR_CIAL) NAMIAR_CIAL[k] = o[k]; return { ...NAMIAR_CIAL }; },
      /** Rzut ciała-celu podróży `id` kamerą ostatniej klatki: { x, y, rp, wKadrze } px CSS albo null. */
      rzutCiala(id) {
        const q = I.rzutyCial.find((r) => r.id === id);
        return q ? { x: q.x, y: q.y, rp: q.rp, wKadrze: q.wKadrze, przed: q.przed, kraw: q.naKrawedzi ? { x: q.kraw.x, y: q.kraw.y } : null } : null;
      },
      /** Kokpit widoczny / ukryty (pomiar czasu klatki z kokpitem i bez). */
      kokpit(wl = true) {
        I.wylaczony = !wl;
        if (I.kokpit?.host) I.kokpit.host.hidden = !wl;
        I.nak.kanwa.style.display = wl ? '' : 'none';
        if (!wl) ctx.kanwa.style.cursor = 'crosshair';
        return wl;
      },
      radar3d: I.radar3d?.hak || null,
      zasiegRadaru: (r) => { I.kokpit.setRadarRange(r); return I.kokpit.getRadarRange(); },
      /** PPM trzymany / puszczony (narzędzia: w stanie zablokowanym PPM nic nie robi — czujka niewpięta). */
      ppm(wl = true) { ctx.S.mysz.prawy = !!wl; return wl; }
    };
  }
};

/**
 * Namierzanie ciał w klatce: cele napędu (~10 Hz), rzuty kamerą tej klatki, kandydat pod kursorem (okręt pod kursorem,
 * kokpit, panele, kursor poza kanwą — brak), krok ładowania; naładowane ciało → wybrany cel podróży (jak N / B).
 * → dane rysunku (`I.ciala`) albo null (bez modułu napędu).
 */
function krokCial(ctx, t, naped) {
  const h = ctx.hak?.naped;
  if (!h || typeof h.celeSwiata !== 'function') return null;
  // Nad lądowiskiem znacznik odległej planety z linią do środka kadru
  // przebijał się przez chmury nad sylwetką. Podróż jest tu niedostępna.
  if (ctx.fiz?.atmosfera?.h < ctx.lot21?.k.atm) {
    I.kandydat = null;
    krokNamiaruCial(I.nc, null, null, t.dtK || 0);
    return null;
  }
  if (t.teraz - I.tCele >= 100 || !I.cele) { I.tCele = t.teraz; I.cele = h.celeSwiata(); if (!I.przel) I.szukajPrzel?.(); }
  const cam = ctx.kam.cam;
  // strefa kokpitu (kopuła, linia nad nią, szyna broni) — jak przycięcie nakładki
  const kp = dolKokpitu(), z = I.strefy[3];
  rzutujCiala(I.cele, ctx.u, cam, I.rzutyCial, kp);
  z.x0 = cam.viewW / 2 - 1.05 * kp; z.x1 = cam.viewW / 2 + 1.05 * kp; z.y0 = cam.viewH - kp - 8; z.y1 = cam.viewH;
  const m = ctx.S.mysz;
  // kursor nad kanwą; ładowanie stoi przy ogniu (LPM) i przeciąganiu kamery (ŚPM, PPM z ruchem) — kandydata wtedy nie ma
  const b = I.przyciski | 0, wm = I.wejMysz;
  wm.lewy = m.lewy || (b & 1) !== 0; wm.prawy = m.prawy || (b & 2) !== 0; wm.srodek = m.srodek || (b & 4) !== 0;
  const nad = I.mysz && I.nadKanwa && !ladowanieWstrzymane(wm, I.nc);
  const okretPod = nad ? encjaPodKursorem(I.widok, I.sw.npcs, m.x, m.y) : null;
  const kand = kandydatPodKursorem(I.rzutyCial, ctx.u, cam, m.x, m.y, I.nc.ladowany, nad, I.strefy, okretPod);
  I.kandydat = kand;
  const wybrany = h.wybrany?.() || null;
  const nal = krokNamiaruCial(I.nc, kand, wybrany, Math.min(0.1, t.dtK || 0));
  if (nal) {
    h.wybierz?.(nal);
    const c = I.cele.find((q) => q.id === nal);
    I.kokpit.pushAlert?.(`CEL PODRÓŻY: ${c?.nazwa || nal} · PPM — leć`, { tone: 'info', duration: 1.8 });
  }
  const C = I.ciala;
  C.rzuty = I.rzutyCial; C.nc = I.nc; C.wybrany = nal || wybrany; C.kandydat = kand;
  C.lot = naped.cel ? (ctx.fiz?.napedStan?.podroz?.cel?.id || null) : null; C.podroz = !!ctx.fiz?.napedStan?.podroz;
  return C;
}

/** Hologram okrętu w klatce; błąd gasi go na stałe i oddaje łuki (reszta interfejsu działa dalej). */
function klatkaHologramu(ctx, t) {
  const we = I.weHolo;
  we.fiz = ctx.fiz; we.dt = t.dtGry || 0; we.dtK = t.dtK || 0; we.W = ctx.okno.W; we.H = ctx.okno.H;
  we.widac = !document.body.classList.contains('bez-hud') && !document.body.classList.contains('w-doku');
  try { I.holo.klatka(we); } catch (e) { I.holo.zgas(e?.stack || String(e)); }
}

/** Dolny margines znaczników krawędzi [px CSS]: kopuła kokpitu i szyny (skala kokpitu). */
function dolKokpitu() {
  const s = I.kokpit?.scale || 1;
  return Math.round(250 * s);
}
