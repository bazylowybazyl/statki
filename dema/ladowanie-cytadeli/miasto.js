// Miasto na lądowisku: wczytywanie w tle, wejście do budowy i powrót na mapę bez przeładowania strony.
// Obraz i narzędzia miasta to strona budowy (`../budowa-miasta.js`) uruchomiona u gospodarza (`../budowa-miasta/naPlanecie.js`).
import { MathUtils, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { utworzGospodarza } from '../budowa-miasta/naPlanecie.js';
import { smooth } from '../planeta-seamless/pole.js';
import { SLONCE_LADOWISKA } from './skaner.js';
import { AGENCI } from '../../src/game/cityBuilder/agenciLiczby.js';

/** Najazd z kamery lądowania na kamerę budowy [s] i czas, w którym rozchodzi się ławica nad lądowiskiem. */
const NAJAZD = 1.9;
export const ROZPOGODZENIE = 7;
/** Po tylu klatkach mapy zaczyna się wczytywanie, żeby pierwsze sekundy zostały płynne. */
const START_PO = 45;

export function utworzMiastoLadowiska({ stan, hud, kadr, wstrzymaj = false, ...reszta }) {
  const G = utworzGospodarza({ kadr, ...reszta });
  const widok = new PerspectiveCamera(), skad = new PerspectiveCamera(), kierunek = new Vector3(...SLONCE_LADOWISKA).normalize();
  const sloncePomiar = new Vector3();
  let hak = null, zlecone = null, najazd = 1, klatek = 0;
  stan.miasto = { zalozone: null, gotowe: false, postep: 0, blad: null };

  // Wczytywanie ma etapy bez wspólnej miary, więc postęp to numer etapu, a ostatnia część to kompilacja materiałów.
  const ETAPY = ['cytadela', 'budynki', 'budowle', 'las', 'kompilacja', 'miasto'];
  function postep() {
    const tekst = window.__budowa?.postep ?? '';
    const i = ETAPY.findIndex(e => tekst.startsWith(e)), proc = /(\d+)%/.exec(tekst), ile = /(\d+) \/ (\d+)/.exec(tekst);
    if (i < 0) return;
    const w = proc ? proc[1] / 100 : ile ? ile[1] / ile[2] : 0;
    stan.miasto.postep = Math.max(stan.miasto.postep, Math.min(0.99, (i + w) / ETAPY.length));
  }
  async function wczytaj() {
    const { wstawStrone } = await import('../budowa-miasta/ui/strona.js');
    document.body.classList.add('tryb-lot');
    wstawStrone({ kurtyna: false });
    const { uruchomBudowe } = await import('../budowa-miasta.js');
    await uruchomBudowe(G);
    hak = window.__budowa;
    if (hak.error || !hak.klatka) throw Error(hak.error || 'budowa nie wystartowała');
    await import('../budowa-miasta/ui/pasek.js');
    stan.miasto.gotowe = true;
  }
  /** Co klatkę poza budową: rusza wczytywanie i podaje postęp. */
  function wTle() {
    if (stan.miasto.zalozone) G.poza(stan.przyMiescie ?? 0);
    if (wstrzymaj) return;
    if (!zlecone) {
      if (++klatek < START_PO) return;
      zlecone = wczytaj().catch(e => { console.error('[miasto]', e); stan.miasto.blad = e.message || String(e); });
    } else if (!stan.miasto.gotowe) postep();
  }

  function wejdz(zNajazdem) {
    stan.obserwator = false;
    kadr.wMiescie(skad);
    najazd = zNajazdem ? 0 : 1;
    G.wejdz(zNajazdem ? kierunek : null);
    stan.doba = G.doba;
    hak.wejdz(G.teren, { az: MathUtils.radToDeg(Math.atan2(kierunek.y, kierunek.x)), el: MathUtils.radToDeg(Math.asin(kierunek.z)) });
    stan.tryb = 'budowa';
    hud.hidden = true;
    document.body.classList.remove('tryb-lot');
    document.activeElement?.blur?.();
  }
  function zaloz() {
    if (!stan.miasto.gotowe) return;
    G.ustawMiejsce(stan.cel);
    stan.miasto.zalozone = stan.cel;
    stan.lawica = false;
    wejdz(true);
  }
  function wyjdz() {
    G.wyjdz();
    hud.hidden = false;
    document.body.classList.add('tryb-lot');
  }

  function klatka(czas, dt) {
    hak.klatka();
    const cel = hak.kamera();
    if (najazd < 1) {
      najazd = Math.min(1, najazd + dt / NAJAZD);
      const w = smooth(0, 1, najazd);
      widok.position.lerpVectors(skad.position, cel.position, w);
      // Oko nie przecina wzgórz ani cytadeli: po drodze jest wyżej niż na obu końcach.
      widok.position.z += 60 * Math.sin(Math.PI * w);
      widok.quaternion.slerpQuaternions(skad.quaternion, cel.quaternion, w);
      widok.fov = MathUtils.lerp(skad.fov, cel.fov, w);
      widok.near = Math.min(1, cel.near);
    } else { widok.position.copy(cel.position); widok.quaternion.copy(cel.quaternion); widok.fov = cel.fov; widok.near = cel.near; }
    const wys = G.klatka(widok, stan, czas, dt);
    sloncePomiar.copy(G.slonce);
    return wys;
  }

  return { G, wTle, zaloz, wyjdz, klatka, krok: G.krokChmur, wroc: () => wejdz(false), slonce: sloncePomiar,
    /** Pożary budynków (`budowa-miasta/ogienMiasta.js`), gdy strona budowy je ma. */
    get ogien() { return hak?.ogien ?? null; },
    /** Prędkość czasu miasta: 0 (pauza), 1, 3. */
    get predkosc() { return hak?.czas?.().predkosc ?? 1; },
    /** Ile dób czasu gry miasto już stoi: po pierwszej na pogorzelisku wschodzi trawa. */
    get dni() { return stan.miasto.zalozone ? (hak?.wnetrze?.gosp?.czas ?? 0) / AGENCI.doba : 0; },
    get zalozone() { return stan.miasto.zalozone; }, get noc() { return G.noc; } };
}
