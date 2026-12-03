// HUTA — wtyczka dzielnicy ringu Ziemi z KOMPLEKSEM HUTY (runda 3, etap 2 „Huta na ringu”; kontrakt:
// dema/ring-dzielnice/README.md). Zastępuje zakład-makietę „widoczny proces” (ocena użytkownika: „wszystko bez smaku”;
// jego moduły `uklad.js`, `proces.js`, `sceny.js` zostają — rzędy przy drodze z bramami rysuje dalej `buildHutaRowsScene`).
//
// Układ dzielnicy: `dzielnica.js` (rzędy, bramy, kompleks za rzędem zewnętrznym, bryły kolizji z `kompleks/kolizje.js`,
// stanowisko statku rudy od strony kosmosu, zatoki ciężarówek pod posadzkami składów, przystanek kolei). Kompleks pracuje
// tym samym kodem co strona `dema/huta.html` — wspólny moduł montażu `kompleks/montaz.js` (symulacja, obraz, rozgrzewka,
// rozbieg); wtyczka tylko wkłada go w scenę gospodarza (ramka dzielnicy w złożeniu) i przekazuje kamerę klatki.
// TRYBY: `?d=huta` — kompleks NA ŻYWO (`?hutaZywa=0` — bryły bez symulacji); całe złożenie ringu (strona bez `?d`) —
// BRYŁY BEZ SYMULACJI (`?hutaZywa=1` — na żywo także w złożeniu): pracujący kompleks kosztuje krok strony ~2–3 ms i rozbieg
// 8–10 s pod kurtyną, a z kadru całego ringu (zoom ~0,01) nie widać ani ziaren, ani linii.
//
// (etap 4b-b baterii, D-1) WARIANT DOMYŚLNY to BATERIA TRZECH PIECÓW (`HUTA_BATERIA_DOMYSLNIE` w `dzielnica.js`; wtyczka
// baterii: `wtyczkaBaterii.js`, montaż `kompleks/montazBaterii.js`); `?bateria=0` — kompleks z jednym kotłem (kod niżej,
// bez zmian), `?bateria=1` — bateria niezależnie od stałej. Te same tryby (`?hutaZywa`) w obu wariantach.
import { PB_FX, PB_MAT, newScene, sceneOf, xzTools } from '../kit/sceny.js';
import { RING_V } from '../kit/uklad.js';
import { buildHutaRowsScene } from './sceny.js';
import { HUTA_BATERIA_DOMYSLNIE, HUTA_DZIELNICA, TRUCK, buildHutaDistrictLayout } from './dzielnica.js';
import { BATERIA_SUB, buildBatteryPlugin } from './wtyczkaBaterii.js';
import { KOMPLEKS, MAGAZYN, OBRYS, HALA_K } from './kompleks/uklad.js';
import { PHASE_NAMES, STAN } from './wytop/komora.js';
import { ML } from './kompleks/magazyn.js';
import { RUN_CN } from './ruda/ruda.worker.js';
import { SHIP_STATES, STATE as RS } from './ruda/stanowisko.js';

const DEG = Math.PI / 180;
const M = PB_MAT;
const DT = KOMPLEKS.DT;

function sunDir(sun, at, elDeg) {
  const az = Math.atan2(-(sun.y - at.y), sun.x - at.x);
  const el = elDeg * DEG;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)];
}

/**
 * ZATOKI CIĘŻARÓWEK pod posadzkami składów (deklaracje `layout.truckBays` z `inner`; dojazd: `dzielnica.js` truckAccess):
 * jezdnia na poziomie pasa (K-7 `TRUCK.lane`) pod szybami stanowisk wydawania, pasy krawędzi, światła naprowadzania
 * (bursztynowe — odbiór; czerwone — dojazd zamknięty), napis. Transportu (ulicy, windy, ciężarówek) wtyczka nie buduje.
 */
function buildBaysScene(layout, style) {
  const { f, plates, labels, lamps } = newScene();
  const Q = xzTools(f, plates, labels);
  const DX = layout.huta.DX;
  for (const L of layout.huta.truck.lanes) {
    const len = L.trailer + TRUCK.cab;
    const x0 = L.x - L.trailer / 2 + DX;
    const x1 = L.x + L.trailer / 2 + TRUCK.cab + DX;
    const z = L.z;
    const y = TRUCK.lane;
    const w = TRUCK.width;
    Q.box([(x0 + x1) / 2, z], y - 6, x1 - x0, 12, w + 40, M.dark);
    for (const sz of [-1, 1]) Q.seg([x0, z + sz * (w / 2 + 12)], [x1, z + sz * (w / 2 + 12)], y + 1, 3, 8, L.ok ? M.yellow : M.red);
    const n = 6;
    for (let k = 0; k < n; k++) Q.lamp([x0 + ((x1 - x0) * (k + 0.5)) / n, z - w / 2 - 22], y + 4, 10, L.ok ? M.warm : M.red, 1.1, PB_FX.chase, k / n, 0.6);
    Q.label(`ZATOKA ${L.id}`, [(x0 + x1) / 2, z + w / 2 + 50], Math.min(len * 0.8, 420), 44, style.labels.berthLead, L.ok ? 'CIĘŻARÓWKA · POD POSADZKĄ' : 'DOJAZD ZAMKNIĘTY', y + 2, 'bg');
  }
  return sceneOf(f, plates, labels, lamps);
}

/** Wariant wtyczki z adresu: `?bateria=0` — jeden kocioł, `?bateria=1` — bateria, bez parametru — `HUTA_BATERIA_DOMYSLNIE`. */
export function hutaBateriaZAdresu(params) {
  const b = params ? params.get('bateria') : null;
  return b === '0' ? false : b === '1' ? true : HUTA_BATERIA_DOMYSLNIE;
}
const SUB_JEDEN = 'Kompleks huty za rzędem zewnętrznym: statek rudy od strony kosmosu → ssawa → kopiec → taśma estakadą pod górę → kocioł z kulą metalu → struga → rękaw pola → walcownia → nóż i zwijarki → magazyn wyrobów (skład kaset K przy drodze, skład kręgów R od przestrzeni); ciężarówki odbierają wyroby spod posadzek składów.';
const pageParams = () => (typeof location !== 'undefined' && location.search !== undefined ? new URLSearchParams(location.search) : null);

export default {
  id: 'huta',
  name: 'Huta',
  /** Opis dzielnicy w panelu gospodarza: wariant z adresu strony (w Node — wariant domyślny). */
  get sub() { return hutaBateriaZAdresu(pageParams()) ? BATERIA_SUB : SUB_JEDEN; },
  note: 'Kompleks to ta sama symulacja i ten sam obraz co strona /dema/huta.html (wspólny moduł montażu). Bilans masy całości jest liczony po każdym kroku. Zatoki ciężarówek stoją pod posadzkami składów — ciężarówek, ulicy za rzędem i windy jeszcze nie ma (transport buduje inna sesja).',
  build({ style, whole = false, params = new URLSearchParams() }) {
    if (hutaBateriaZAdresu(params)) return buildBatteryPlugin({ style, whole, params });
    const layout = buildHutaDistrictLayout({ bateria: false });
    const Hd = layout.huta;
    const DX = Hd.DX;
    const q = params.get('hutaZywa');
    const live = whole ? q === '1' : q !== '0';
    const shot = params.get('shot') === '1';
    const occupied = new Set();
    let X = null;
    let api0 = null;
    const ship = { show: false, id: '', hull: '', x: 0, y: 0, angle: 0, opts: null };
    const shipOpts = { opacity: 1, vx: 0, vz: 0, throttle: 0 };
    const _w = [0, 0];
    const local = (x, z, out) => { out[0] = x + DX; out[1] = z; return out; };
    const ident = (h) => h;
    const box = Hd.complexBox;
    const K = MAGAZYN.K;
    const kx = (x) => x + DX;
    const views = [
      { name: 'Kompleks huty', sub: 'od rzędów przy drodze po statek rudy przy pirsie', caption: 'Rzędy przy drodze, bramy ciężarówek, za rzędem kompleks: kocioł, linia, magazyn wyrobów; ruda od strony kosmosu', frame: [[box[0] - 300, 0], [box[2] + 300, box[3] + 200]] },
      { name: 'Kocioł i linia', sub: 'kocioł nad płaszczyzną gry, linia pod nią', caption: 'Kocioł z kulą metalu wystaje nad płaszczyznę gry, linia walcowania leży pod nią na otwartym pokładzie', frame: [[kx(HALA_K.x0 - 200), HALA_K.z0 - 300], [kx(HALA_K.x1 + 200), HALA_K.z1 + 300]] },
      { name: 'Magazyn K i zatoki', sub: 'skład kaset od strony drogi, zatoki ciężarówek pod posadzką', caption: 'Skład kaset K: suwnice, miejsca, stanowiska wydawania; ciężarówka staje pod posadzką (zatoka K-E od wschodu)', frame: [[kx(K.x0 - 400), RING_V.outer1 - 300], [kx(K.x1 + 700), K.rails[1] + 300]] },
      { name: 'Statek rudy', sub: 'pirs, ssawa, zasiek z kopcem', caption: 'Statek rudy staje przy pirsie dziobem ku ringowi; ssawa wysysa ładownię do zasieku', frame: [[kx(-1400), 9600], [kx(1400), 13700]] },
      { name: 'Brama i ulica', sub: 'brama wjazdowa przez rząd, ulica za rzędem', caption: 'Brama wjazdowa w rzędzie zewnętrznym i ulica za rzędem do windy ciężarówek przy składzie K (do zbudowania przez transport)', frame: [[HUTA_DZIELNICA.gates[0].x - 1800, RING_V.outer0 - 200], [HUTA_DZIELNICA.gates[0].x + 1800, OBRYS[1] + 600]] },
      { name: 'Atlas przy kotle', sub: 'teleport Atlasa przed pomost kotła', caption: 'Atlas w płaszczyźnie gry przed kotłem — kocioł, pomost, estakada i magazyny to bryły kolizji', at: [0, 7300], heading: 0, zoom: 0.35 }
    ];
    // „Atlas przy kotle”: łuk s i v punktu przed pomostem kotła od strony drogi (x kompleksu XC − 400, z 7 300)
    {
      const R0 = 43752;
      const x = KOMPLEKS.XC - 400 + DX;
      const z = 7300;
      const r = Math.hypot(x, z + R0);
      views[5].at = [R0 * Math.atan2(x, z + R0), r - R0];
    }

    return {
      layout,
      hulls: (b) => (b.kind === 'ore' ? null : b.kind === 'drydock' ? 'heavy_freighter' : undefined),
      buildings: [
        { name: 'Huta: rzędy przy drodze', scene: buildHutaRowsScene(layout, style, { occupied }) },
        { name: 'Huta: zatoki ciężarówek', scene: buildBaysScene(layout, style) }
      ],
      views,
      lintelSkip: [],
      init(api) { api0 = api; },
      /** Montaż kompleksu w scenie gospodarza: ramka dzielnicy (złożenie obraca ją wokół środka ringu), rozgrzewka, rozbieg. */
      async prepare(api) {
        // montaż (three, Core3D, worker rudy) ładowany dopiero w przeglądarce — wtyczka buduje układ i bryły także w Node (testy)
        const [{ createComplexMount }, { PORT_SPACE_LIGHT }] = await Promise.all([import('./kompleks/montaz.js'), import('../../../src/3d/portBuildings/portBuildings3D.js')]);
        const { THREE, host, part: p, P0 } = api;
        const root = new THREE.Group();
        root.name = 'Kompleks huty (dzielnica)';
        p.toWorld(DX, 0, _w);
        root.position.set(_w[0], -_w[1], 0);
        root.rotation.z = p.theta;
        host.add(root);
        root.updateMatrixWorld(true);
        const at = { x: P0.x, y: P0.y };
        const el = PORT_SPACE_LIGHT.sunElevationDeg;
        const sunOpts = { sun: window.SUN, at };
        X = createComplexMount({
          root, style, metal: Math.max(0, Math.min(1, Number(params.get('metal')) | 0)), live,
          worker: params.get('worker') !== '0', gas: params.get('gaz') !== '0', plume: params.get('smuga') !== '0',
          // (runda 4) wysokości w konwencji gry (× 0,42 nad płaszczyzną) — także w złożeniu ringu; `?wysokosc=1` — porównanie 1:1
          heightVariant: params.get('wysokosc'),
          toWorld: (x, z, out) => { p.toWorld(x + DX, z, out); out[0] += P0.x; out[1] += P0.y; return out; },
          toLocal: (gx, gy, out) => { p.toLocal(gx - P0.x, gy - P0.y, out); out[0] -= DX; return out; },
          heading: (h) => p.heading(h), angle: -p.theta,
          sunChamber: () => sunDir(window.SUN, at, el), sunStation: () => sunDir(window.SUN, at, el),
          sunOpts, oreSunOpts: sunOpts,
          layers: { bg: 1, fg: 2 },
          onError: (t) => api.reportError(`Huta: ${t}`),
          onProgress: (t) => api.progress(`Huta: ${t}`)
        });
        api.progress('Huta: budowa kompleksu…');
        await X.build();
        if (live) {
          await X.runUp();
          X.timing.runUpSteps = X.K.steps;
        }
        // obraz z jednego stanu (bryły bez symulacji) albo pierwsza klatka po rozbiegu
        X.pump();
        X.frame(api.view.cam ? api.view : { mode: 'top', cam: api.state.cam, W: innerWidth, H: innerHeight, fov: 35, pxScale: 1 });
      },
      layers(bg, fg) { if (X) X.setLayers(bg, fg); },
      warm(on) {
        if (!X || !X.wobraz) return;
        X.wobraz.forceBall = !!on;
        X.warmShip = on && live ? 1 : 0;
      },
      started() { if (X && live) { X.live = !shot; X.acc = 0; } },
      step(dt) { if (X && X.live) X.advance(dt); },
      frame(api) {
        if (!X) return;
        if (live || X.warmShip) {
          X.pump();
          X.frame(api.view);
        }
        // statek rudy: proxy ruchu gospodarza (układ dzielnicy)
        X.shipPose(ship, api.view.simDt, local, ident);
        if (ship.show) {
          if (ship.opts) { shipOpts.vx = ship.opts.vx; shipOpts.vz = ship.opts.vy; shipOpts.throttle = ship.opts.throttle; }
          api.proxy(ship.id, ship.hull, ship.x, ship.y, ship.angle, ship.opts ? shipOpts : null);
          occupied.add('HK-R1');
        } else occupied.delete('HK-R1');
        for (const id of occupied) api.occupied.add(id);
        if (!ship.show) api.occupied.delete('HK-R1');
      },
      hud() {
        if (!X) return '<b>huta</b> budowa…';
        const S = X.S;
        const G = X.K.magazyn;
        const a = X.K.audit();
        return `<b>huta</b> ${live ? (X.K.runUp ? 'rozbieg' : PHASE_NAMES[S[STAN.phase]]) : 'bryły bez symulacji'} · obieg ${S[STAN.cycle]}${G ? ` · kasety ${G.stock(0)}/${G.capacity(0)} · kręgi ${G.stock(1)}/${G.capacity(1)} · wydane ${G.view.l[ML.nWydK]} + ${G.view.l[ML.nWydR]}` : ''} · krok ${X.timing.stepMs.toFixed(2)} ms · bilans ${a.ok ? 0 : a.balance}`;
      },
      stats() {
        if (!X) return { ready: false };
        const a = X.K.audit();
        const G = X.K.magazyn;
        return {
          ready: true, live, liveNow: X.live, time: X.K.time, steps: X.K.steps, runUp: X.K.runUp,
          phase: PHASE_NAMES[X.S[STAN.phase]], cycle: X.S[STAN.cycle],
          magazyn: G ? { kasety: G.stock(0), kregi: G.stock(1), wydaneK: G.view.l[ML.nWydK], wydaneR: G.view.l[ML.nWydR] } : null,
          ruda: { statek: X.cur.has ? SHIP_STATES[X.curS[RS.ship] | 0] : null, kopiecT: X.K.cn[RUN_CN.bunker] / 128, msKroku: X.sim.stepMs },
          ksiega: { ok: a.ok, bilans: a.balance, zlychKrokow: X.timing.bad },
          sim: { stepMs: X.timing.stepMs, stepMax: X.timing.stepMax, steps: X.timing.steps, stalls: X.timing.stalls, runUpMs: X.timing.runUpMs },
          ship: { show: ship.show, x: ship.x, z: ship.y }
        };
      },
      /** Montaż kompleksu (harness: `__dzielnica.part('huta').mount()`). */
      mount: () => X,
      /** `seconds` symulacji kompleksu bez zegara ściany (zrzuty). */
      async stepAsync(seconds) {
        if (!X || !live) return { steps: 0 };
        X.live = false;
        const n = Math.max(0, Math.round(seconds / DT));
        const t0 = performance.now();
        const done = await X.stepN(n, 3);
        return { steps: done, ms: performance.now() - t0, stepMs: X.timing.stepMs };
      },
      resume() { if (X && live) { X.live = true; X.acc = 0; } },
      get api() { return api0; }
    };
  }
};
