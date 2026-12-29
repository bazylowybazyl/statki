// NOWA GRA — PAMIĘĆ STRONY. V8 liczy do swojego pułapu tablice wierzchołków i obrazy, które three trzyma po wysłaniu na kartę. Przy 3,0–3,3 GB gra
// stała tuż pod nim i odśmiecała bez przerwy, a co kilkanaście klatek jedna trwała 12 ms zamiast 4. Tu jest spis wielkich nieruchomych
// siatek bez własnego modułu pamięci. Okręty oddają kopie same (`SwiatOkretow3D.poWczytaniu`), miasto rozrywki swoimi częściami
// (`modul.js: zwolnijKopie`), tekstury zaraz po wysłaniu (`oddajDanePoWyslaniu`). Warunki i funkcje: `src/3d/tsl/kopiaCpu.js`.
//
// Dwa przejścia: pod kurtyną (przy okazji na kartę idzie to, czego pierwsza klatka nie rysuje, więc pierwszy widok miasta B czy
// Ziemi nie wysyła dziesiątek MB) i co kilka sekund w grze, bo zmiana gryzu Ziemi buduje swoje siatki od nowa.
//
// AGENT: nowa siatka na liście: najpierw sprawdź, że nikt nie czyta jej tablic po wczytaniu, także po zmianie przełącznika na żywo.
// Atrybutów egzemplarzy (`osadzenie`, `miejsceTN`…) lista nie rusza: zapisuje je każda przebudowa.
import { stanKopiiCpu, wyslijGeometrie, zwolnijGeometrie } from '../3d/tsl/kopiaCpu.js';
import { modulDworca } from './dworzec/modul.js';

/** [wzorzec nazwy siatki, atrybuty, które procesor czyta w biegu]. */
export const NIERUCHOME = Object.freeze([
  [/^Ziemia — (bryły Terra Novy|roboty gryzu|wnętrze gryzu)$/, []],
  // cień architektury portu liczy się od nowa, gdy zmieni się kierunek światła Słońca (F2, zejście ku Lunie): `mapyStoczni.js: mapaCieniaTN`
  [/^RingStocznia:R01(:kanal|:tunel)?$/, ['position', 'index']],
  [/^RingStocznia:(korpus|H02|M03|M03:przeladunek)$/, []],
  // modele przęseł, pasaży, domów i statków. Wieże i pierzeje czyta tylko budowa cieni (`bibliotekaCienia21`), jeszcze pod kurtyną. Skorupę
  // miasta (`nawierzchnia21.js`) i pokład lewej strony (`lewa21/poklad.js`) strona składa od nowa przy każdej zmianie sektora, więc zostają.
  [/^RingStocznia:21:(?!Skorupa miasta$|lewa:pokład$)/, []],
  [/^(SunMesh|SlonceNoweTarcza|AtmosferaPlanety)$/, []]
]);

const egzemplarza = (a) => a.isInstancedBufferAttribute === true || a.data?.isInstancedInterleavedBuffer === true;
/** Pozycja listy dla siatki albo null. */
export const wpisPamieci = (nazwa) => NIERUCHOME.find(([w]) => w.test(nazwa)) ?? null;

/** Oddaje kopie siatek z listy, które są na karcie; `wyslij` — najpierw wysyła te, których nikt jeszcze nie rysował. → bajty */
export function oddajNieruchome(renderer, korzen, wyslij = false) {
  const byly = new Set(); let bajty = 0;
  korzen?.traverse?.((m) => {
    const g = m.geometry, w = g && m.name ? wpisPamieci(m.name) : null;
    if (!w || byly.has(g)) return;
    byly.add(g);
    if (wyslij) wyslijGeometrie(renderer, g);
    const zostaw = [...w[1]]; for (const k of Object.keys(g.attributes)) if (egzemplarza(g.attributes[k])) zostaw.push(k);
    bajty += zwolnijGeometrie(renderer, g, zostaw);
  });
  return bajty;
}

/** Co ile klatek przegląd w grze i klatka pierwszego. */
const RYTM = 600, PIERWSZY = 240;

/**
 * Śmieci z ładowania to ok. 1,75 GB tablic. V8 sprząta je, gdy przybywa nowych, a gra od three r188 prawie ich nie robi: strona trzymała je kilka minut.
 * Pomiar pamięci przeglądarki zaczyna się od sprzątania (w tle, do 20 s), więc strona oddaje je od razu. Wymaga izolacji strony (COOP / COEP — serwer i Electron ją dają).
 */
const sprzatnijPoWczytaniu = () => { try { performance.measureUserAgentSpecificMemory?.().catch(() => {}); } catch { /* strona bez izolacji: sprzątnie V8 */ } };

/** Pamięć gry: `poWczytaniu()` pod kurtyną, po rozgrzewce, potem `klatka()` raz na klatkę. */
export function utworzPamiec(ctx) {
  const { Core3D } = ctx, stan = { siatkiMB: 0, modulyMB: 0, ms: 0 }; let n = 0;
  const przejdz = (wyslij) => {
    stan.siatkiMB += oddajNieruchome(Core3D.renderer, Core3D.scene, wyslij) / 1e6;
    // moduły, które trzymają modele z plików we własnych zestawach (dworce, tor): oddają je razem z atrybutami
    for (const O of [modulDworca.obraz, ctx.tor?.obraz]) if (O?.oddajKopie) try { stan.modulyMB += O.oddajKopie(Core3D.renderer, wyslij) / 1e6; } catch (e) { O.oddajKopie = null; ctx.zglos?.('pamięć: ' + (e?.stack ?? e)); }
  };
  const P = {
    /** Oddane megabajty według właścicieli (`window.__gra.pamiec`). */
    stan: () => ({ ...stan, okretyMB: ctx.okr3d?.stat.oddaneMB ?? 0, teksturyMB: stanKopiiCpu.oddaneBajty / 1e6 }),
    poWczytaniu() { const t0 = performance.now(); ctx.okr3d?.poWczytaniu?.(); przejdz(true); stan.ms = Math.round(performance.now() - t0); },
    klatka() { if (++n % RYTM === PIERWSZY) przejdz(false); if (n === PIERWSZY) sprzatnijPoWczytaniu(); }
  };
  if (ctx.hak) ctx.hak.pamiec = P;
  return P;
}
