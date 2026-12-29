// ============================================================
// NOWA GRA — MODUŁ INTERFEJSU: pas walki z radarem, znaki w świecie, skan, namierzanie, celownik, hologram okrętu.
// Kontrakt haków: `src/gra/moduly.js`; reguła obszaru: `.claude/rules/interfejs-gry.md`. Wygląd i układ wybrał użytkownik
// 2026-12-25: jeden interfejs dla wszystkich, frakcje różni tylko kolor, a kolor idzie za okrętem gracza (`barwy.js`).
//
// To tylko KLEJ STRONY: lustro fizyki → encje interfejsu (`encje.js`, czyste) → pas (`kokpit.js`, `stanPasa.js`), radar
// (`radar.js` → `radarFeed` → `radar3d.js`), skan (`skaner.js`), namiar (`namierzanie.js`), nakładka świata (`nakladka.js`).
// Rytm: logika skanu, namiaru i czujników — po każdym kroku fizyki (`poKrokuFizyki`, czas fizyki); pozy encji i nakładka
// — co klatkę obrazu (`poRenderze`, poza obrazu tej klatki); radar ~10 Hz, pas ~30 Hz, części okrętów ~10 Hz.
// Mały HUD kroku 1 (`#hud`) to widok deweloperski — ukryty na starcie.
// Czujka (PPM, `src/3d/czujniki/`) NIE jest wpięta: jej obraz rysuje się tylko kamerą ortograficzną, a gra ma jedną
// kamerę perspektywy — do rundy „czujka w perspektywie” (plan: reguła `interfejs-gry`) moduł jej nie importuje.
// NAMIERZANIE CIAŁ (prośba użytkownika 2026-12-14): kursor przytrzymany na ciele z listy celów podróży ładuje pierścień
// (`namiarCial.js`), po naładowaniu ciało = wybrany cel podróży (to samo co N / B i klik na mapie), PPM klik na nim = TRAVEL TO.
// Okręty mają pierwszeństwo; kursor nad pasem i panelami niczego nie ładuje.
// ============================================================
import { gestoscPowietrza } from '../../game/planeta21/uklad.js';
import { SensorSystem } from '../../game/sensorSystem.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { engineRunning } from '../../game/engineIgnition.js';
import { createRadarFeed } from '../../ui/radar/radarFeed.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { SUPERBRON } from '../../okrety-szkielet/walka/superbronie.js';
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { BOMBY } from '../../okrety-szkielet/walka/bomby.js';
import { tekstOdleglosci } from '../naped/kule.js';
import { barwyOkretu, biezaceBarwy, ustawBarwy } from './barwy.js';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu, ustawMaszyny } from './encje.js';
import { utworzEnvRadaru, odswiezEnv, krokCzujnikow } from './radar.js';
import { utworzSkaner, impuls, krokSkanera } from './skaner.js';
import { naOrbicie, rozpocznijSkanPlanety, krokSkanuPlanety, namierzMiejsce } from './skanPlanety.js';
import { ustawStrefeSkanu, miejscePodMysza } from './polkule.js';
import { rzutMiejsc } from './falaPlanety.js';
import { celStrzalki, kierunkiMiejsc } from './czujkaPlanety.js';
import { utworzNamiar, namierzT, namierzNastepny, namierz, zwolnij, pilnujCelu, encjaPodKursorem, zasiegNamiaru, ustawZasiegBroniNamiaru } from './namierzanie.js';
import { Kokpit } from './kokpit.js';
import { HologramKokpitu } from './hologram.js';
import { HologramCelu } from './hologramCelu.js';
import { komunikatNapedu, listwaRadaru, stanNapedu, utworzStanNapedu, wypelnijStanPasa } from './stanPasa.js';
import { utworzNakladke, rzutEncji, zdanie } from './nakladka.js';
import { utworzWiezeWRece, zbierzWieze } from './wiezeWRece.js';
import { utworzWidok, punktCelowaniaSceny } from './widok.js';
import { NAMIAR_CIAL, PRZELACZNIKI_NAMIARU, ustawNastaweNamiaru, ladowanieWstrzymane, utworzNamiarCial, rzutujCiala, kandydatPodKursorem, krokNamiaruCial, ppmWcisniety, ppmRuch, ppmPuszczony } from './namiarCial.js';
import { podlaczRadar3D } from './radar3d.js';
import { ekran, warstwa, zamknijWierzch } from './ekran.js';
import { Pauza } from './pauza.js';
import { UkladGracza, arkuszPaneli } from './ukladGracza.js';
import { EdytorUkladu, MAKIETA } from './edytorUkladu.js';

const RADAR_MS = 100;
const KOKPIT_MS = 33;
const CZESCI_MS = 100;
/** [s] jak długo wybrany cel podróży stoi nad wieżyczką po zmianie. */
const CEL_PODROZY_S = 6;
const ROZKAZ_MASZYN = Object.freeze(['', 'Eskorta', 'Atak', 'Powrót']);

/** Stan modułu (jeden na stronę). */
const I = {
  sw: null, widok: null, env: null, feed: null, radar: null, radar3d: null, sk: null, orbita: null, namiar: null, kokpit: null, nak: null,
  czas: 0, klatka: 0, zPl: 0, odczyty: [], klasy: {}, tRadar: -1e9, tKokpit: -1e9, tCzesci: -1e9,
  ostatniPing: -1, ostatniZasieg: 0, pomiar: { kokpitMs: 0, radarMs: 0, nakladkaMs: 0, encjeMs: 0 }, gotowy: false, wylaczony: false, model: '',
  pauza: new Pauza((id) => { if (id === 'uklad') I.edytor.otworz(); }), edytor: null, _panele: null, holo: null, weHolo: { fiz: null, dt: 0, dtK: 0, W: 0, H: 0, widac: true },     // hologram okrętu (null — brak bryły)
  holoCelu: null, weCelu: { cel: null, dt: 0, dtK: 0, uklad: null, W: 0, H: 0, widac: false, strefy: null, mysz: null },          // hologram namierzonego celu
  kursor: '', punkt: [0, 0, 0], dpr: 1, naped: utworzStanNapedu(),
  // namierzanie ciał kursorem: stan ładowania, cele napędu (~10 Hz), ich rzuty (co klatkę)
  nc: utworzNamiarCial(), cele: null, rzutyCial: [], tCele: -1e9, kandydat: null, nadKanwa: false,
  // strefy interfejsu [px CSS]: [0] taśma broni, [1] prawa część pasa, [2] panel kolei ringu, [3] wieżyczka radaru, [4–5] przycisk i panel F2,
  // [6–7] przycisk i panel bitew testowych, [8] panel doku, dalej strefy toru, półkule skanu, przyrządy lotu, elementy pasa odsunięte przez gracza i hologram celu
  strefy: Array.from({ length: 9 }, () => ({ x0: 0, y0: 0, x1: 0, y1: 0 })),
  przyrzady: { x0: 0, y0: 0, x1: 0, y1: 0, cicha: true }, osobne: Array.from({ length: 4 }, () => ({ x0: 0, y0: 0, x1: 0, y1: 0 })),
  przyciski: 0,  // `e.buttons` ostatniego zdarzenia wskaźnika na kanwie (1 LPM, 2 PPM, 4 ŚPM)
  wejMysz: { lewy: false, prawy: false, srodek: false },   // wejście `ladowanieWstrzymane` (obiekt trwały)
  przel: null,   // { przycisk, panel } panelu przełączników (moduł panelu startuje po interfejsie — szukane ~10 Hz)
  ciala: { rzuty: null, nc: null, wybrany: null, kandydat: null, lot: null, podroz: false },
  wybranyCel: null, celDo: 0, komNapedu: '', _komWalki: '', _nam: false, _wlot: '', _miejsce: '',
  // wejścia co klatkę (obiekty trwałe — bez alokacji w klatce)
  weEnv: { swiat: null, skaner: null, namiar: null, zasieg: 0, pauza: false, napedCel: null, zasiegiBroni: null },
  wePasa: { gracz: null, okret: null, grupy: null, obrona: null, zasoby: null, superbron: { czwarta: null, osma: null, celuje: false }, bomby: null, naped: null, napedStan: null, atmosfera: null, miejsce: '', dopalacz: false, hamulec: false, limitV: 0,
    stabilizacja: true, powrot: false, kamera: '', cele: 0, namierzanie: false, postawa: false, maszyny: '', skan: -1, mapa: false, wezwania: false },
  _bomby: [['Atomowa', BOMBY.atom], ['Plazmowa', BOMBY.plazma], ['Supernova', BOMBY.supernova]].map(([nazwa, b]) => ({ nazwa, nr: b.nr, sekundy: 0, cykl: b.przeladowanie, zasieg: b.zasiegZrzutu, wybrana: false })),
  _czwarta: { nazwa: '', sekundy: 0, cykl: 1, zasieg: 0, wybrana: false, koszt: 0 }, _osma: { nazwa: '', sekundy: 0, cykl: 1, zasieg: 0, wybrana: false, koszt: 0 },
  weRys: { widok: null, swiat: null, cel: null, czas: 0, dt: 0, mysz: { x: 0, y: 0, nad: true }, pas: null, hud: 0, strefy: null, ciala: null, cele: null, punkt: null, zimny: false, wieze: utworzWiezeWRece(), naped: -1, superbron: null, kamera: null, orbita: null,
    hiper: null, poczatek: null, zStartu: 0 }
};

/** Migawka napędu (`window.__gra.naped.stan()`) albo null. */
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
  I.zPl = ctx.fiz.poziom ?? 0;      // poziom walki: na płaszczyźnie ringu stały, z dala od niej wysokość gracza (`poziom.js`)
  odswiezSwiat(I.sw, { u: ctx.u, dane: I.odczyty, zPlaszczyzny: I.zPl, klasy: I.klasy, czesci: zCzesciami });
  // maszyny innych modułów (myśliwce — `ctx.encjeDodatkowe`, kształt encji `encje.js`): OSOBNA lista `sw.maszyny` — radar
  // i małe znaki; namiar T / Tab, skan X i `SensorSystem` liczą tylko okręty (`sw.npcs`)
  ustawMaszyny(I.sw, ctx.encjeDodatkowe);
}

/** Otwarta makieta układu: widać sam pas walki i ramki, bez znaków w świecie i celownika. */
const naMakiecie = () => ekran() === MAKIETA && !I.wylaczony;
/** Interfejs walki na ekranie: nie w ekranie na całe okno, nie w doku, nie schowany (H). */
const widac = () => { const k = document.body.classList; return !I.wylaczony && !ekran() && !k.contains('bez-hud') && !k.contains('w-doku'); };

export const modulInterfejsu = {
  nazwa: 'interfejs',

  async start(ctx) {
    // mgła wojny wyłączona (post mgły na ścieżce jednego świata nie działa — reguła `gra-3d`); czujniki w kole 18 km
    SensorSystem.setFogEnabled(false);
    SensorSystem.init();
    for (const [k, m] of Object.entries(MODELE_SZKIELETU)) I.klasy[k] = m.klasa;
    I.sw = utworzSwiatInterfejsu();
    I.widok = utworzWidok(ctx.kam);
    I.sk = utworzSkaner();
    I.namiar = utworzNamiar();
    I.radar = createRadarFeed();
    I.env = utworzEnvRadaru();
    odswiezEncje(ctx, true);
    I.model = ctx.fiz.gracz?.d.klucz || ''; ustawBarwy(barwyOkretu(MODELE_SZKIELETU[I.model]));
    const kp = I.kokpit = new Kokpit({
      wybierz: (slad) => {
        const e = slad?.key; if (!e) return;
        if (I.namiar.cel === e) { zwolnij(I.namiar); return; }
        if (!namierz(I.namiar, I.sw.gracz, e)) kp.pushAlert(e.fighter ? 'Myśliwca nie da się namierzyć' : 'Cel poza zasięgiem namiaru', { tone: 'warn' });
      },
      orientacja: () => { I.radar3d.widok.toggleOrient(); }
    }, new UkladGracza(magazyn())).init();
    document.body.classList.add('z-kokpitem');
    const floty = document.getElementById('floty-przycisk'), panelFlot = document.getElementById('floty-panel'), kolej = document.getElementById('kolej-ringu'), dok = document.getElementById('dok-okretu');
    // strefy paneli (px CSS) — znaki ich nie zasłaniają, kursor nad nimi niczego nie ładuje (prostokąty z `getBoundingClientRect`
    // przy zmianie rozmiaru, nie co klatkę)
    const zapiszStrefe = (o, el) => {
      const r = el && !el.hidden ? el.getBoundingClientRect() : null;
      if (r && r.width > 0 && r.height > 0) { o.x0 = r.left; o.y0 = r.top; o.x1 = r.right; o.y1 = r.bottom; } else { o.x0 = o.y0 = o.x1 = o.y1 = 0; }
    };
    const odswiezStrefy = () => {
      zapiszStrefe(I.strefy[4], I.przel?.przycisk); zapiszStrefe(I.strefy[5], I.przel?.panel);
      zapiszStrefe(I.strefy[6], floty); zapiszStrefe(I.strefy[7], panelFlot); zapiszStrefe(I.strefy[2], kolej); zapiszStrefe(I.strefy[8], dok);
    };
    // napis przejazdu i tablica rozjazdu toru (obiekty trwałe modułu toru, który startuje wcześniej)
    I.strefy.length = 9; if (ctx.tor?.strefy) I.strefy.push(...ctx.tor.strefy);
    // panel przełączników powstaje w starcie swojego modułu, PO interfejsie: elementy szukane w klatce (~10 Hz, `krokCial`)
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
    I.radar3d = podlaczRadar3D(ctx, kp, I.sw, I.env);
    if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(odswiezStrefy); for (const el of [floty, panelFlot, kolej, dok]) if (el) ro.observe(el); }
    let kanwa = document.getElementById('interfejs-nakladka');
    if (!kanwa) { kanwa = document.createElement('canvas'); kanwa.id = 'interfejs-nakladka'; document.body.appendChild(kanwa); }
    I.nak = utworzNakladke(kanwa);
    I.strefy.push(I.nak.polkule.strefa, I.przyrzady, ...I.osobne);
    I.strefaLotu = () => zapiszStrefe(I.przyrzady, document.querySelector('#lot-planetarny:not([hidden])'));
    const rozmiar = () => { I.dpr = devicePixelRatio || 1; I.nak.rozmiar(innerWidth, innerHeight, I.dpr, kp.uklad.znaki); kp.rozmiar(innerWidth, innerHeight, I.dpr); I.odRazu = true; I.poUkladzie(); };
    // układ gracza: panele DOM dostają miejsca z arkusza (przyrządy mają osobny panel na każdą planetę), pas i hologramy czytają je same
    I.poUkladzie = () => {
      const css = arkuszPaneli(kp.uklad); if (!I._panele) { I._panele = document.createElement('style'); document.head.appendChild(I._panele); }
      if (I._panele.textContent !== css) I._panele.textContent = css;
      I.odRazu = true; odswiezStrefy(); I.strefaLotu();
    };
    I.edytor = new EdytorUkladu(kp, () => { I.nak.rozmiar(innerWidth, innerHeight, I.dpr, kp.uklad.znaki); I.poUkladzie(); });
    I.rozmiar = rozmiar; rozmiar();
    window.addEventListener('resize', rozmiar);
    // celownik dopiero po pierwszym ruchu myszy nad grą; znika, gdy mysz wyjdzie z okna
    I.mysz = false;
    ctx.kanwa.addEventListener('pointermove', () => { I.mysz = true; I.nadKanwa = true; }, { passive: true });
    // kursor nad pasem i panelami (DOM nad kanwą) — kanwa traci wskaźnik: ciała się nie ładują, celownik znika
    ctx.kanwa.addEventListener('pointerleave', () => { I.nadKanwa = false; });
    // przyciski myszy na kanwie (`e.buttons`) — własny słuchacz: moduł walki zużywa LPM w trybie wież, zanim powłoka ustawi
    // `S.mysz.lewy`, a ładowanie namiaru ciał ma stać przy każdym ogniu (`ladowanieWstrzymane`)
    const przyciski = (e) => { I.przyciski = e.buttons | 0; };
    for (const typ of ['pointerdown', 'pointerup', 'pointermove']) ctx.kanwa.addEventListener(typ, przyciski, { passive: true });
    const anulujGest = () => {
      I.przyciski = 0; I.nc.ppm.wcisniety = false; if (I.holoCelu) I.holoCelu.obrot = null;
      if (I.orbita) I.orbita.czujka = false;
    };
    ctx.kanwa.addEventListener('pointercancel', anulujGest);
    window.addEventListener('blur', anulujGest);
    document.documentElement.addEventListener('pointerleave', () => { I.mysz = false; I.nadKanwa = false; });
    // Każdy model ma osobną bryłę i obrys. Po powrocie używamy już rozgrzanego hologramu.
    const grodzie = R?.ma?.('grodzieBellatora') && R.wartosc('grodzieBellatora') === 'wl';
    let numerHologramu = 0;
    const odswiezHologram = async () => {
      const nr = ++numerHologramu;
      I.holo?.zwolnij();
      I.holo = null;
      kp.pas.ustawObrys(null);
      const holo = new HologramKokpitu(kp);
      try {
        if (!await holo.zbuduj(ctx.fiz, ctx.S.uwagi, grodzie)) { ctx.S.uwagi.push('hologram okrętu pominięty — ' + holo.stat.blad); return; }
        if (nr !== numerHologramu) { await holo.zwolnij(); return; }
        holo.naBlad = powod => { if (I.holo === holo) I.holo = null; ctx.zglos?.('interfejs: hologram okrętu — ' + powod); };
        I.holo = holo;
      } catch (e) { ctx.zglos?.('interfejs: hologram okrętu — ' + e); }
    };
    await odswiezHologram();
    ctx.F.naZmianeOkretow.push(co => { if (co === 'gracz') odswiezHologram(); I.holoCelu?.przygotuj(); });
    // hologram namierzonego celu: część wskazana kliknięciem, strzał i superbronie w wybrane miejsce (moduł walki czyta `ctx.hologramCelu`)
    try { const q = new HologramCelu(ctx, grodzie); q.zbuduj(); I.holoCelu = ctx.hologramCelu = q; I.strefy.push(q.strefa); } catch (e) { ctx.zglos?.('interfejs: hologram celu — ' + (e?.stack || e)); }
    // inne moduły (mapa, wezwania, dok) piszą komunikaty tą samą drogą
    ctx.komunikat = (txt, tone = 'info', duration = 4) => kp.pushAlert(txt, { tone, duration });
    I.kursor = ctx.kanwa.style.cursor || '';
    I.gotowy = true;
  },

  akcja(id, ctx) {
    if (!I.gotowy) return false;
    if (id === 'interfejs.zamknij') {
      if (zamknijWierzch()) return true;
      if (!I.orbita?.cel && !I.orbita?.czujka) return false;
      I.orbita.czujka = false; I.nc.ppm.wcisniety = false;
      namierzMiejsce(I.orbita, I.orbita.cel);
      return true;
    }
    const g = I.sw.gracz;
    if (id === 'interfejs.skan') {
      const f = impuls(I.sk, g, I.sw.npcs, I.czas);
      if (f) {
        I.nak.skan.ping(f.x, f.y, f.z, f.predkosc, f.zasieg, I.czas);      // fala zostaje na wysokości impulsu
        // Po przylocie grunt może się jeszcze wczytywać. Skan działa już nad samym globem.
        const glob = I.naped.tryb !== 'warp' && ctx.lot21?.obrazy.find(o => naOrbicie(o.k, g));
        I.orbita = glob ? rozpocznijSkanPlanety(glob.k, g, I.czas, I.orbita) : null;
        if (I.orbita) I.nak.polkule.przygotuj(glob.k, glob.pole);
        I.kokpit.pushAlert(`Skan: ${f.kontakty.length} ${odmiana(f.kontakty.length, 'kontakt', 'kontakty', 'kontaktów')} w promieniu ${Math.round(f.zasieg / 1000)} km`);
      } else if (!shipPowerOn(ctx.fiz.gracz)) I.kokpit.pushAlert('Skan wymaga zasilania', { tone: 'warn' });
      return true;
    }
    if (id === 'interfejs.namierz') {
      const m = ctx.S.mysz, przed = I.namiar.cel;
      // T nad hologramem dotyczy okrętu na nim, nie tego, który leci za nim w świecie
      namierzT(I.namiar, g, I.sw.npcs, I.holoCelu?.nad && przed ? przed : encjaPodKursorem(I.widok, I.sw.npcs, m.x, m.y));
      if (!I.namiar.cel && !przed && I.namiar.ostatniPowod === 'brak kontaktów') I.kokpit.pushAlert('Nie ma kogo namierzyć', { tone: 'warn' });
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
    if (!shipPowerOn(ctx.fiz.gracz)) { I.sk.fala = null; I.orbita = null; }
    if (I.orbita) I.orbita = I.naped.tryb === 'warp' ? null : krokSkanuPlanety(I.orbita, I.sw.gracz, I.czas);
    krokSkanera(I.sk, I.czas, (e) => { I.nak.skan.odkryj(e, I.czas); });
    // zasięg namiaru pokrywa broń: ≥ 1,1 × największy zasięg broni gracza po mnożniku (moduł walki)
    ustawZasiegBroniNamiaru(ctx.hak?.walka?.zasiegMaks?.() || 0);
    pilnujCelu(I.namiar, I.sw.gracz);
  },

  /** Po kamerze tej klatki (przed renderem): pozy encji z obrazu okrętów, widok nakładki. */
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
    const teraz = t.teraz, g = I.sw.gracz, kp = I.kokpit, t1 = performance.now(), W = ctx.hak?.walka;
    // stan napędu co klatkę (tanio — migawka z lustra), broń i reszta pasa w rytmie kokpitu
    const napedStan = migawkaNapedu(ctx.hak?.naped), naped = stanNapedu(napedStan, ctx.u, I.naped);
    // zmiana DPR bez zdarzenia resize (okno przeniesione na inny monitor, zoom strony)
    if ((devicePixelRatio || 1) !== I.dpr) I.rozmiar();
    // inny okręt gracza: barwy frakcji
    const model = ctx.fiz.gracz?.d.klucz || '';
    if (model && model !== I.model) { I.model = model; const id = barwyOkretu(MODELE_SZKIELETU[model]); if (id !== biezaceBarwy()) { ustawBarwy(id); I.radar3d.przebarw(); } }
    // radar ~10 Hz (od razu po nowym impulsie i zmianie zasięgu)
    const zasieg = kp.getRadarRange();
    if (teraz - I.tRadar >= RADAR_MS || I.sk.pingSerial !== I.ostatniPing || zasieg !== I.ostatniZasieg) {
      I.tRadar = teraz; I.ostatniPing = I.sk.pingSerial; I.ostatniZasieg = zasieg;
      const we = I.weEnv;
      we.swiat = I.sw; we.skaner = I.sk; we.namiar = I.namiar; we.zasieg = zasieg; we.pauza = ctx.S.pauza;
      we.napedCel = naped.cel; we.zasiegiBroni = null;
      odswiezEnv(I.env, we);
      I.feed = I.radar.collect(I.env);
    }
    const t2 = performance.now(), jest = widac(), makieta = naMakiecie(), pas = jest || makieta, st = kp.stan;
    I.pomiar.radarMs = t2 - t1;
    if (I.wylaczony) return;
    if (pas !== I._pas) { I._pas = pas; kp.host.hidden = !pas; }
    if (jest !== I._widac) { I._widac = jest; I.nak.kanwa.style.display = jest ? '' : 'none'; if (!jest) ctx.kanwa.style.cursor = I.kursor; }
    I.pauza.klatka(jest && !!ctx.S.pauza && !warstwa());
    przygotujNamiarPlanety(ctx, jest, t1);
    const C = krokCial(ctx, t, naped, jest);
    // pas ~30 Hz
    if (I.odRazu || teraz - I.tKokpit >= KOKPIT_MS) {
      const dt = Math.min(0.2, (teraz - I.tKokpit) / 1000) || 0.033; I.tKokpit = teraz; I.odRazu = false;
      wypelnijStanPasa(st, wejsciePasa(ctx, t, W, naped, napedStan, g));
      podroz(ctx, st, napedStan, dt); kp.krokOdczytow(dt);
      const R = kp.radar;
      if (I.feed) { R.render(null, 0, 0, I.feed, { now: teraz }); R.we.zasiegBroni = st.zasiegReki > 0 ? st.zasiegReki : 0; listwaRadaru(st, I.feed.counts.hostile, I.feed.counts.friendly, I.feed.counts.neutral, R.range, R.orientLabel); }
      kp.makieta = makieta; if (pas) kp.rysuj(dt); else kp.czekaj(dt);
      kp.strefy(I.strefy[0], I.strefy[3], I.strefy[1], I.osobne); if (st.samaWieza) ctx.hak?.wezwania?.strefy?.(I.strefy[0], I.strefy[1]);     // karty wezwań stoją na miejscu taśmy i prawej części pasa
      I.pomiar.kokpitMs = performance.now() - t2;
    }
    I.radar3d.klatka(t, pas);
    // hologram po odczytach pasa (te same wygładzone liczby)
    if (I.holo) {
      const we = I.weHolo; we.fiz = ctx.fiz; we.dt = t.dtGry || 0; we.dtK = t.dtK || 0; we.W = ctx.okno.W; we.H = ctx.okno.H; we.widac = pas && !st.samaWieza;
      try { I.holo.klatka(we); } catch (e) { I.holo.zgas(e?.stack || String(e)); }
    }
    if (I.holoCelu) {
      const we = I.weCelu; we.cel = I.namiar.cel; we.dt = t.dtGry || 0; we.dtK = t.dtK || 0; we.uklad = kp.uklad; we.W = ctx.okno.W; we.H = ctx.okno.H; we.widac = jest && !st.samaWieza; we.strefy = I.strefy;
      we.mysz = I.weRys.mysz; we.mysz.x = ctx.S.mysz.x; we.mysz.y = ctx.S.mysz.y; we.mysz.nad = I.mysz === true && I.nadKanwa;
      try {
        I.holoCelu.klatka(we);
        if (I.holoCelu.nad && !I.podpHolo) { I.podpHolo = true; kp.pushAlert('Klik wskazuje część, przytrzymany strzela, prawy przycisk obraca', { duration: 6 }); }
      } catch (e) { I.holoCelu.zgas(e?.stack || String(e)); }
    }
    if (!jest) return;
    // nakładka co klatkę (pozy tej klatki)
    const m = ctx.S.mysz, r = I.weRys;
    r.widok = I.widok; r.swiat = I.sw; r.cel = I.namiar.cel; r.czas = I.czas; r.dt = t.dtK || 0; r.mysz.x = m.x; r.mysz.y = m.y; r.mysz.nad = I.mysz === true && I.nadKanwa;
    r.pas = st; r.hud = kp.wysokosc; r.strefy = I.strefy; r.ciala = C; r.zimny = naped.zimna;
    zbierzWieze(r.wieze, ctx.fiz.gracz, st, I.wePasa.zasoby); r.naped = naped.warpState === 'charging' ? st.systemy.warp.postep : -1;
    r.holoCelu = I.holoCelu; r.superbron = ctx.superbronie; r.kamera = t.cam; r.orbita = (I.orbita?.alfa || I.orbita?.cel) ? I.orbita : null;
    r.hiper = napedStan?.hiper; r.poczatek = ctx.u; r.zStartu = ctx.fiz.zStartu ?? 0;
    // celownik: punkt celowania modułu walki (punkt sceny z haka `walka.punktCelowania`); bez haka — bez celownika
    r.punkt = punktCelowaniaSceny(W, ctx.u, I.punkt);
    r.cele = typeof W?.obrazCelow === 'function' ? W.obrazCelow() : null; komunikatyWalki(kp, r.cele);
    I.nak.rysuj(r);
    I.pomiar.nakladkaMs = I.nak.stat.rysMs;
    // kursor systemowy: celownik zastępuje go nad kanwą gry; bez celownika — kursor strony
    const kursor = I.nak.stat.celownik ? 'none' : I.holoCelu?.nadMenu ? 'pointer' : I.kursor;
    if (ctx.kanwa.style.cursor !== kursor) ctx.kanwa.style.cursor = kursor;
  },

  /** Klik PPM na miejscu lub puszczenie błony przypina namiar. Klik na ciele nadal zleca podróż. */
  wskaznik(typ, e, ctx) {
    if (!I.gotowy || ekran()) return false;
    if (obrotHologramu(typ, e, ctx)) return true;
    const nc = I.nc, teraz = performance.now(), s = I.orbita;
    if (typ === 'down' && e.button === 2) ppmWcisniety(nc, e.clientX, e.clientY, teraz);
    else if (typ === 'move') {
      ppmRuch(nc, e.clientX, e.clientY);
      if (s?.czujka && (e.buttons & 2)) return true;
    } else if (typ === 'up' && e.button === 2) {
      const klik = ppmPuszczony(nc, e.clientX, e.clientY, teraz);
      if (s && (s.czujka || klik) && !e.shiftKey && widac() && !warstwa() && !ctx.S.pauza) {
        const E = I.nak.ekran;
        s.nad = miejscePodMysza(s, I.nak.polkule.strefa, E, e.clientX, e.clientY);
        const p = s.czujka ? celStrzalki(s, e.clientX, e.clientY, E.u) : s.nad;
        const zajete = s.czujka || !!p;
        s.czujka = false;
        if (zajete) { namierzMiejsce(s, p); return true; }
      }
      if (!klik) return false;
      const h = ctx.hak?.naped, wybrany = h?.wybrany?.() || null;
      if (wybrany && I.kandydat === wybrany) {
        const ok = h.lecDoWybranego?.();
        if (!ok) I.kokpit.pushAlert('Podróż już trwa, Enter ją przerywa', { tone: 'warn' });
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
        const g = I.sw?.gracz, st = I.kokpit?.stan;
        return {
          gotowy: I.gotowy, czas: +I.czas.toFixed(3), barwy: biezaceBarwy(), ekran: ekran(), warstwa: warstwa(),
          gracz: g ? { x: g.x, y: g.y, z: g.z, wys: g.wys, kurs: g.kurs, kadlub: g.hp, szkielet: [g.belki, g.belkiMax], plyty: [g.plyty, g.plytyMax], czesci: g.czesci } : null,
          okrety: I.sw ? I.sw.npcs.map((e) => ({ klucz: e.klucz, strona: e.strona, wrak: e.isWreck, x: e.x, y: e.y, z: e.z, swiadomosc: e._sensorAwareness })) : [],
          czesci: I.sw ? I.sw.czesci.length : 0,
          radar: I.feed ? { slady: I.feed.count, kontakty: I.feed.contacts.length, wrogowie: I.feed.counts.hostile, zasieg: I.feed.range, sladyNr: I.kokpit.radar?.tracker?.tracks?.size ?? 0 } : null,
          skaner: { numer: I.sk.numer, fala: !!I.sk.fala, wykryte: I.sk.wykryte.map((w) => ({ klucz: w.encja.klucz, odl: Math.round(w.odl) })), nakladka: I.nak.skan.count },
          skanPlanety: I.orbita && { id: I.orbita.k.id, postep: I.orbita.postep, odkryte: I.orbita.punkty.slice(0, I.orbita.odkryte).map(p => p.nazwa), wKadrze: I.nak.stat.miejsca,
            panel: !!I.orbita.alfa, czujka: I.orbita.czujka, wskazany: I.orbita.wskazany?.nazwa, cel: I.orbita.cel?.nazwa, nisko: I.orbita.nisko, odczyt: I.orbita.odczyt },
          namiar: { cel: I.namiar.cel?.klucz || null, id: I.namiar.cel?.id || null, martwy: !!I.namiar.cel?.dead, powod: I.namiar.ostatniPowod },
          naped: { tryb: I.naped.tryb, warpState: I.naped.warpState, vMax: I.naped.vMax, zimna: I.naped.zimna, cel: I.naped.cel ? { ...I.naped.cel } : null },
          pas: st ? { bronie: st.bronie.map((b) => (b ? { k: b.k, nazwa: b.nazwa, krotko: b.krotko, tryb: b.tryb, napis: b.napis, zywe: b.zywe, wszystkie: b.wszystkie, gotowosc: +b.gotowosc.toFixed(2), laduje: b.laduje, zasieg: b.zasieg, wRece: b.wRece } : null)),
            tryb: st.tryb, miejsce: st.miejsce, uwagi: st.uwagi.slice(), predkosc: `${st.predkosc} ${st.jednostka}`, wys: st.wys, pion: st.pion, kurs: st.kurs, tarcza: st.tarczaPct, kadlub: st.kadlubPct, pd: st.pd,
            zasiegReki: st.zasiegReki, radar: [...st.ile, st.zasiegRadaru], komunikaty: st.komunikaty.map((q) => q.txt), podroz: st.podroz } : null,
          nakladka: { ...I.nak.stat, celPx: I.nak.stat.celPx ? { ...I.nak.stat.celPx } : null, celownikPx: I.nak.stat.celownikPx ? { ...I.nak.stat.celownikPx } : null },
          znaki: I.nak.znaki.lista(),
          pomiar: { ...I.pomiar, pasMs: I.kokpit?.rysMs },
          kamera: ctx.kam.cam.stan,
          ciala: { kandydat: I.kandydat, ladowany: I.nc.ladowany, ladunek: +I.nc.ladunek.toFixed(3), zanik: I.nc.zanik, naladowano: I.nc.naladowano,
            wybrany: I.ciala.wybrany, ppmLec: I.ppmLec || 0, nadKanwa: I.nadKanwa, malych: I.nak.stat.malych, px: I.nak.stat.cialo ? { ...I.nak.stat.cialo } : null,
            rzuty: I.rzutyCial.map((q) => ({ id: q.id, x: +q.x.toFixed(1), y: +q.y.toFixed(1), rp: +q.rp.toFixed(1), wKadrze: q.wKadrze, przed: q.przed,
              kraw: q.naKrawedzi ? { x: +q.kraw.x.toFixed(1), y: +q.kraw.y.toFixed(1) } : null })),
            nastawy: { ...NAMIAR_CIAL }, strefy: I.strefy.map((r) => ({ ...r })) },
          kokpit: { widoczny: !!I.kokpit?.host && !I.kokpit.host.hidden, skala: I.kokpit?.ekran.s }, uklad: I.edytor?.stan() ?? null,
          hologram: I.holo ? I.holo.stan() : null, hologramCelu: I.holoCelu ? I.holoCelu.stan() : null
        };
      },
      skan: () => modulInterfejsu.akcja('interfejs.skan', ctx),
      /** Hologram okrętu (`HologramKokpitu`) albo null. */
      hologram: () => I.holo,
      /** Encja na namiarze (obiekt trwały) albo null — kadr bitwy (`src/gra/kadr/modul.js`), co klatkę, bez alokacji. */
      celNamiaru: () => I.namiar?.cel || null,
      /** Świat interfejsu (encje okrętów, tylko odczyt) — wezwania, mapa. */
      swiat: () => I.sw,
      /** Strefy UI (px CSS, obiekty trwałe — spis przy `I.strefy`) albo null bez widocznego interfejsu — kadr bitwy nie kładzie w nie celów. */
      strefyUi: () => (I.gotowy && widac() ? I.strefy : null),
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
      /** Prostokąty napisów nakładki ostatniej klatki (układ napisów — narzędzia sprawdzają, że się nie nakładają). */
      napisy: () => I.nak.napisy(),
      /** Rzut środka okrętu `klucz` (z wysokością) kamerą ostatniej klatki: { x, y, depth } px CSS. */
      rzut(klucz) {
        const e = klucz === 'gracz' ? I.sw.gracz : I.sw.npcs.find((x) => x.klucz === klucz);
        return e ? { ...rzutEncji(I.widok, e, { x: 0, y: 0, depth: 1 }) } : null;
      },
      /** Kursor nad kanwą (celownik, namierzanie ciał) — narzędzia zrzutów. */
      mysz(x, y) { ctx.S.mysz.x = x; ctx.S.mysz.y = y; I.mysz = true; I.nadKanwa = true; },
      /** Nastawy namierzania ciał (`NAMIAR_CIAL`): zmiana pól → kopia. */
      nastawy(o = {}) { for (const k of Object.keys(o)) if (k in NAMIAR_CIAL) NAMIAR_CIAL[k] = o[k]; return { ...NAMIAR_CIAL }; },
      /** Rzut ciała-celu podróży `id` kamerą ostatniej klatki: { x, y, rp, wKadrze } px CSS albo null. */
      rzutCiala(id) {
        const q = I.rzutyCial.find((r) => r.id === id);
        return q ? { x: q.x, y: q.y, rp: q.rp, wKadrze: q.wKadrze, przed: q.przed, kraw: q.naKrawedzi ? { x: q.kraw.x, y: q.kraw.y } : null } : null;
      },
      /** Makieta układu interfejsu (`EdytorUkladu`). */
      uklad: () => I.edytor,
      /** Interfejs widoczny / ukryty (pomiar czasu klatki z interfejsem i bez). */
      kokpit(wl = true) {
        I.wylaczony = !wl; I._widac = I._pas = null;
        if (I.kokpit?.host) I.kokpit.host.hidden = !wl;
        I.nak.kanwa.style.display = wl ? '' : 'none';
        if (!wl) ctx.kanwa.style.cursor = 'crosshair';
        return wl;
      },
      /** Zestaw barw frakcji ('mars' | 'tn') bez zmiany okrętu — narzędzia zrzutów. */
      barwy(id) { ustawBarwy(id); I.radar3d.przebarw(); return biezaceBarwy(); },
      /** Komunikat nad taśmą broni — narzędzia zrzutów (moduły gry: `ctx.komunikat`). */
      komunikat: (txt, tone = 'info') => { I.kokpit.pushAlert(txt, { tone }); return true; },
      radar3d: I.radar3d?.hak || null,
      zasiegRadaru: (r) => { I.kokpit.setRadarRange(r); return I.kokpit.getRadarRange(); },
      /** PPM trzymany / puszczony (narzędzia: w stanie zablokowanym PPM nic nie robi — czujka niewpięta). */
      ppm(wl = true) { ctx.S.mysz.prawy = !!wl; return wl; }
    };
  }
};

/** Zapis przeglądarki; w oknie prywatnym albo z wyłączonym zapisem go nie ma. */
const magazyn = () => { try { return window.localStorage; } catch { return null; } };
const odmiana = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);

/** Prawy przycisk nad hologramem celu: przeciągnięcie obraca okręt, sam klik oddaje widok od strony gracza, a przy wybranej superbroni ją anuluje. */
function obrotHologramu(typ, e, ctx) {
  const H = I.holoCelu;
  if (!H) return false;
  if (typ === 'down' && e.button === 2 && H.nadHologramem(e.clientX, e.clientY)) { H.zacznijObrot(e.clientX, e.clientY); return true; }
  if (!H.obrot) return false;
  if (typ === 'move' && (e.buttons & 2)) { H.obracaj(e.clientX, e.clientY); return true; }
  if (typ === 'down' || (typ === 'up' && e.button !== 2)) return false;
  // puszczenie; przy dwóch wciśniętych przyciskach przychodzi dopiero jako ruch bez prawego
  if (H.skonczObrot()) { if (ctx.superbronie?.wybor) ctx.superbronie.anuluj(); else H.oddajWidok(); }
  return typ === 'up';
}

/** W wolnej kamerze ruch przed progiem przytrzymania zostaje obrotem. Po otwarciu
 * błony ruch należy do czujki aż do puszczenia. Nie przechwytuj Shift + PPM. */
function przygotujNamiarPlanety(ctx, jest, teraz) {
  const s = I.orbita, r = I.nak.polkule.strefa, E = I.nak.ekran, m = ctx.S.mysz, ppm = I.nc.ppm;
  if (!s || !jest || !I.sw.gracz) {
    if (s) s.czujka = false;
    ustawStrefeSkanu(r, E, null);
    return;
  }
  const aktywna = I.nadKanwa && !warstwa() && !ctx.S.pauza && !ctx.superbronie?.wybor;
  if (!aktywna || !ppm.wcisniety || !m.prawy || m.shift || m.srodek || m.lewy) s.czujka = false;
  else if (!s.czujka && s.odkryte && teraz - ppm.t0 > NAMIAR_CIAL.klikMs &&
      (ctx.kam.tryb !== 'wolna' || ppm.ruch <= NAMIAR_CIAL.klikPx)) {
    s.czujka = true; s.odPPM = s.wiek; s.alfa = 1;
  }
  ustawStrefeSkanu(r, E, s);
  s.nad = s.wskazany = null;
  if (!s.alfa && !s.cel) return;
  rzutMiejsc(E, I.widok, s);
  if (aktywna) s.nad = miejscePodMysza(s, r, E, m.x, m.y);
  if (s.czujka || s.cel) kierunkiMiejsc(s, I.widok, I.sw.gracz, E);
  s.az = Math.atan2(m.y - s.cy, m.x - s.cx);
  s.wskazany = s.czujka ? celStrzalki(s, m.x, m.y, E.u) : s.nad;
}

/** Wejście stanu pasa z haków modułów (obiekt trwały). */
function wejsciePasa(ctx, t, W, naped, napedStan, g) {
  const we = I.wePasa, fiz = ctx.fiz, ok = fiz.gracz;
  we.gracz = g; we.okret = ok; we.naped = naped; we.napedStan = napedStan; we.atmosfera = fiz.atmosfera;
  we.grupy = typeof W?.grupy === 'function' ? W.grupy() : null; we.obrona = typeof W?.obrona === 'function' ? W.obrona() : null;
  we.zasoby = fiz.walka?.nastawy?.zasoby ? ok?.walka?.zasoby ?? null : null;      // energia z reaktora i amunicja (F2)
  const Q = typeof W?.obrazCelow === 'function' ? W.obrazCelow() : null; we.cele = Q ? Q.n | 0 : 0; we.namierzanie = !!Q?.namierzanie;
  const gotowe = fiz.bomby?.lustro?.gotowe; we.bomby = gotowe ? I._bomby : null; if (gotowe) for (const b of I._bomby) b.sekundy = gotowe[b.nr] || 0;
  superbronie(ctx, ok, we.superbron);
  const wlot = ctx.S.wlot ? ctx.S.wlot.nazwa : '';
  if (wlot !== I._wlot) { I._wlot = wlot; I._miejsce = wlot ? `${wlot}, ${gestoscPowietrza(ctx.S.wlot) > 0 ? 'atmosfera' : 'strefa lądowania'}` : ''; }
  we.miejsce = I._miejsce;
  we.dopalacz = !!t.wej?.dopalacz && engineRunning(g); we.hamulec = !!t.wej?.wstecz; we.limitV = fiz.limitPredkosci || 0;
  // obrót kadłuba (lustro z migawki): stabilizacja (L), powrót do płaszczyzny gry (Home)
  we.nadRingiem = g ? g.z - (fiz.zStartu ?? 0) : 0;
  we.stabilizacja = fiz.stabilizacja !== false; we.powrot = !!fiz.powrotPlaszczyzny; we.kamera = ctx.kam.czyn ? ctx.kam.czyn.napis(ctx.kam) : ctx.kam.tryb;
  const T = ok?.tarcza; we.postawa = !!T?.postawa;
  const M = fiz.mysliwce?.lustro?.gracz; we.maszyny = '';
  if (M && M[0] + M[1] > 0) { const k = (M[3] | 0) * 1000 + M[0] + M[1]; if (I._mk !== k) { I._mk = k; I._mt = `${ROZKAZ_MASZYN[M[3]] || 'W locie'} ${M[0] + M[1]}`; } we.maszyny = I._mt; }
  we.skan = I.orbita?.postep < 1 ? I.orbita.postep : I.nak.skan.postep(I.czas); we.mapa = ekran() === 'mapa'; we.wezwania = warstwa() === 'wezwania';
  return we;
}

/** Komunikat walki (salwa, przełączenie grupy, odmowa) i podpowiedź trybu namierzania: wiersz nad taśmą broni, nigdy przy myszce. */
function komunikatyWalki(kp, Q) {
  const txt = Q?.komunikat || '', nam = !!Q?.namierzanie;
  if (nam && !I._nam) kp.pushAlert('Lewy przycisk: wskaż albo zdejmij cel', { duration: 2 });
  if (txt && txt !== I._komWalki) kp.pushAlert(zdanie(txt), { tone: Q.komunikatKolor === 'poza' ? 'warn' : 'info', duration: 2.5 });
  I._nam = nam; I._komWalki = txt;
}

/** Superbronie okrętu: 4 — Hexlance (Atlas) albo działo osiowe (Mars, M-07), 8 — Gungnir (Atlas) albo superlaser („Olimp”). */
function superbronie(ctx, ok, out) {
  out.czwarta = out.osma = null; out.celuje = false; if (!ok) return;
  const wybor = ctx.superbronie?.wybor || ''; out.celuje = !!wybor;
  if (ok.deimos) {
    const s = ok.deimos.stan; if (!s) return; const id = ok.d.klucz === 'niszczyciel-mars' ? 'mars_grot' : 'mars_deimos', K = bronOkretu(id) || bronOkretu('mars_deimos');
    out.czwarta = wpis(I._czwarta, K.nazwa, s.deimos, K.przeladowanie, SUPERBRON.deimos.zasieg, wybor === 'deimos', s, 'deimos', K.energia);
    const L = ok.superlaser?.stan, J = SUPERBRON.superlaser;
    if (L) out.osma = wpis(I._osma, 'Superlaser', L.superlaser, J.karta.cooldown, J.zasieg, wybor === 'superlaser', L, 'superlaser', J.karta.energyCost);
    return;
  }
  if (ok.d.klucz !== 'atlas' || !ctx.fiz.superbronie) return;
  const s = ctx.fiz.superbronie.stan; if (!s) return;
  const H = bronOkretu('hexlance_siege'), G = bronOkretu('death_ray');
  out.czwarta = wpis(I._czwarta, 'Hexlance', s.hexlance, H.przeladowanie, SUPERBRON.hexlance.zasieg, wybor === 'hexlance', s, 'hexlance', H.energia);
  out.osma = wpis(I._osma, 'Gungnir', s.gungnir, G.przeladowanie, SUPERBRON.gungnir.zasieg, wybor === 'gungnir', s, 'gungnir', G.energia);
}
/** W ładowaniu strzału (`s.faza`) kafel i celownik odliczają do strzału, potem do końca przeładowania. */
function wpis(o, nazwa, sekundy, cykl, zasieg, wybrana, s, rodzaj, koszt) {
  const lad = s.faza === 'ladowanie' && (s.rodzaj || rodzaj) === rodzaj, t = SUPERBRON[rodzaj].karta?.chargeTime || 1;
  o.nazwa = nazwa; o.sekundy = lad ? Math.max(0.05, (1 - (s.u || 0)) * t) : sekundy || 0; o.cykl = lad ? t : cykl; o.zasieg = zasieg; o.wybrana = wybrana || lad; o.koszt = koszt || 0; return o;
}

/** Nad wieżyczką: podróż w toku z postępem albo wybrany cel przez kilka sekund po zmianie; odmowy napędu — komunikatem. */
function podroz(ctx, st, N, dt) {
  const kom = N?.komunikat || ''; if (kom !== I.komNapedu) { I.komNapedu = kom; if (kom) I.kokpit.pushAlert(komunikatNapedu(kom)); }
  const h = ctx.hak?.naped, P = N?.podroz, wybrany = h?.wybrany?.() || null;
  if (P?.cel) {
    const g = ctx.fiz.gracz?.model.bodies[0].pos, T = P.trasa || []; let zostalo = 0, x = g?.x || 0, y = g?.y || 0, z = g?.z || 0;
    for (let i = Math.max(0, P.i | 0); i < T.length; i++) { const q = T[i], a = q.x - x, b = q.y - y, c = (q.z || 0) - z; zostalo += Math.sqrt(a * a + b * b + c * c); x = q.x; y = q.y; z = q.z || 0; }
    const u = P.dystans > 0 ? Math.max(0, Math.min(1, 1 - zostalo / P.dystans)) : 0, k = Math.round(u * 100);
    if (I._pk !== k || I._pc !== P.cel.id) { I._pk = k; I._pc = P.cel.id; st.podroz = `${P.cel.nazwa} ${k}%`; }
    st.podrozUlamek = u; I.wybranyCel = wybrany; I.celDo = 0; return;
  }
  I._pk = -1; st.podrozUlamek = 0;
  if (wybrany !== I.wybranyCel) { const pierwszy = I.wybranyCel === null; I.wybranyCel = wybrany; I.celDo = pierwszy ? 0 : CEL_PODROZY_S; const c = I.cele?.find((q) => q.id === wybrany); st.podroz = c ? `Cel: ${c.nazwa}, ${tekstOdleglosci(c.odleglosc, c.id)}, Enter — leć` : ''; }
  I.celDo = Math.max(0, I.celDo - dt); if (!I.celDo) st.podroz = '';
}

/**
 * Namierzanie ciał w klatce: cele napędu (~10 Hz), rzuty kamerą tej klatki, kandydat pod kursorem (okręt pod kursorem,
 * pas, panele, kursor poza kanwą — brak), krok ładowania; naładowane ciało → wybrany cel podróży (jak N / B).
 * → dane rysunku (`I.ciala`) albo null (bez modułu napędu).
 */
function krokCial(ctx, t, naped, jest) {
  const h = ctx.hak?.naped;
  if (!h || typeof h.celeSwiata !== 'function') return null;
  if (t.teraz - I.tCele >= 100 || !I.cele) {
    I.tCele = t.teraz; I.cele = h.celeSwiata(); if (!I.przel) I.szukajPrzel?.();
    if (I.przyrzady.x1 || (ctx.fiz.atmosfera && (I.orbita?.alfa || I.orbita?.cel))) I.strefaLotu();
  }
  // nad lądowiskiem znacznik odległej planety przebijał się przez chmury nad sylwetką; podróż jest tu niedostępna
  if (!jest || ctx.fiz?.atmosfera?.h < ctx.lot21?.k.atm) { I.kandydat = null; krokNamiaruCial(I.nc, null, null, t.dtK || 0); return null; }
  const cam = ctx.kam.cam;
  rzutujCiala(I.cele, ctx.u, cam, I.rzutyCial, I.kokpit.wysokosc, I.nak.ekran.u, h.wybrany?.() || null);
  const m = ctx.S.mysz;
  // kursor nad kanwą; ładowanie stoi przy ogniu (LPM) i przeciąganiu kamery (ŚPM, PPM z ruchem) — kandydata wtedy nie ma
  const b = I.przyciski | 0, wm = I.wejMysz;
  wm.lewy = m.lewy || (b & 1) !== 0; wm.prawy = m.prawy || (b & 2) !== 0; wm.srodek = m.srodek || (b & 4) !== 0;
  const nad = I.mysz && I.nadKanwa && !warstwa() && !I.orbita?.czujka && !I.orbita?.nad && !ladowanieWstrzymane(wm, I.nc);
  const okretPod = nad ? encjaPodKursorem(I.widok, I.sw.npcs, m.x, m.y) : null;
  const kand = kandydatPodKursorem(I.rzutyCial, ctx.u, cam, m.x, m.y, I.nc.ladowany, nad, I.strefy, okretPod);
  I.kandydat = kand;
  const wybrany = h.wybrany?.() || null;
  const nal = krokNamiaruCial(I.nc, kand, wybrany, Math.min(0.1, t.dtK || 0));
  if (nal) h.wybierz?.(nal);
  const C = I.ciala;
  C.rzuty = I.rzutyCial; C.nc = I.nc; C.wybrany = nal || wybrany; C.kandydat = kand;
  C.lot = naped.cel ? (ctx.fiz?.napedStan?.podroz?.cel?.id || null) : null; C.podroz = !!ctx.fiz?.napedStan?.podroz;
  return C;
}
