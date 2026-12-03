// HUTA — wtyczka dzielnicy ringu Ziemi, WARIANT BATERII TRZECH PIECÓW (etap 4b-b; kontrakt dzielnic:
// dema/ring-dzielnice/README.md). Wariant domyślny wtyczki (`huta/index.js` wybiera go stałą `HUTA_BATERIA_DOMYSLNIE`
// i adresem: `?bateria=0` — kompleks z jednym kotłem jak dotąd).
//
// Układ dzielnicy: `buildHutaDistrictLayout({ bateria: true })` (`dzielnica.js`: rzędy z bramami, bryły baterii
// `batterySolids`, trzy stanowiska statków rudy, zatoki pod posadzkami składów i przy koszu złomu, przystanek kolei, kominy
// H-1…H-3 w dymie ringu). Bateria pracuje tym samym montażem co strona `dema/huta-bateria.html`
// (`kompleks/montazBaterii.js` `createBatteryMount`); wtyczka wkłada go w scenę gospodarza (ramka dzielnicy w złożeniu:
// x dzielnicy = x kompleksu − 5 260, z = z, bez obrotu względem dzielnicy), daje mu kamerę klatki i krok z zegara gospodarza,
// a statki rudy (pozy z modelu stanowisk) pokazuje jako proxy ruchu gospodarza i jako RUCHOME BRYŁY w kolizjach Atlasa.
// TRYBY: `?d=huta` — bateria NA ŻYWO (`?hutaZywa=0` — scena stała); całe złożenie ringu — SCENA STAŁA montażu baterii
// (ta sama co `dema/huta-bateria.html?zywa=0`: bryły, wnętrza komór w spoczynku, statki w pozach podglądu; `?hutaZywa=1` —
// na żywo także w złożeniu; wtedy kłęby zestawu dymu dla H-1…H-3 są wyłączone — `kit/dym3d.js` — i dymi własna smuga).
import { PB_FX, PB_MAT, newScene, sceneOf, xzTools } from '../kit/sceny.js';
import { RING_V, yardToArc } from '../kit/uklad.js';
import { buildHutaRowsScene } from './sceny.js';
import { HUTA_DZIELNICA_BATERIA, TRUCK, buildHutaDistrictLayout } from './dzielnica.js';
import { KADRY_B, MAG_R, OBJETOSCI_B, SRODEK_ZAKLADU_X, STATEK, ramkaWidoku } from './kompleks/ukladBaterii.js';

const DEG = Math.PI / 180;
const M = PB_MAT;
const DT = 1 / 60;

export const BATERIA_SUB = 'Bateria trzech pieców za rzędem zewnętrznym: trzy statki rudy od strony kosmosu (pas dokowy) → ssawy → trzy kopce → trzy taśmy pod górę → kotły glinu, stali i miedzi leją po kolei gałęziami rur do kolektora → struga → rękaw pola → walcownia → nóż i zwijarki → magazyn trzech metali (skład kaset K przy drodze, skład kręgów R od przestrzeni, kosz złomu); ciężarówki odbierają wyroby spod posadzek składów.';
export const BATERIA_NOTE = 'Bateria to ta sama symulacja i ten sam obraz co strona /dema/huta-bateria.html (wspólny moduł montażu). Księga masy całości liczona po każdym kroku. Zatoki ciężarówek stoją pod posadzkami składów i przy koszu złomu — ciężarówek, ulic i wind jeszcze nie ma (transport buduje inna sesja). Porównanie z jednym kotłem: ?bateria=0.';

function sunDirAt(sun, at, elDeg, rot) {
  const az = Math.atan2(-(sun.y - at.y), sun.x - at.x) - rot;
  const el = elDeg * DEG;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)];
}

/**
 * ZATOKI CIĘŻARÓWEK baterii (pasy pod posadzkami składów K i R, pas przy koszu złomu na pokładzie): jezdnia na poziomie
 * pasa (`level` K-7), krawędzie, światła naprowadzania, napis. Pas jednego składu jest jeden (dwa postoje) — rysunek od
 * najgłębszego postoju do windy. Układ DZIELNICY (x pasów już z przesunięciem kompleksu).
 */
function buildBaysSceneB(layout, style) {
  const { f, plates, labels, lamps } = newScene();
  const Q = xzTools(f, plates, labels);
  const groups = new Map();
  for (const L of layout.huta.truck.lanes) {
    if (!L.ok) continue;
    const key = `${L.bay}:${L.z}`;
    const g = groups.get(key);
    if (!g) groups.set(key, { L, x0: L.lane[0], x1: L.lane[2], ids: [L.id] });
    else { g.x0 = Math.min(g.x0, L.lane[0]); g.x1 = Math.max(g.x1, L.lane[2]); g.ids.push(L.id); }
  }
  for (const { L, x0, x1, ids } of groups.values()) {
    const z = L.z;
    const y = L.level;
    const w = TRUCK.width;
    Q.box([(x0 + x1) / 2, z], y - 6, x1 - x0, 12, w + 40, M.dark);
    for (const sz of [-1, 1]) Q.seg([x0, z + sz * (w / 2 + 12)], [x1, z + sz * (w / 2 + 12)], y + 1, 3, 8, M.yellow);
    const n = 8;
    for (let k = 0; k < n; k++) Q.lamp([x0 + ((x1 - x0) * (k + 0.5)) / n, z - w / 2 - 22], y + 4, 10, M.warm, 1.1, PB_FX.chase, k / n, 0.6);
    const what = L.bay === 'Z' ? 'CIĘŻARÓWKA Z HAKIEM · KOSZ ZŁOMU' : 'CIĘŻARÓWKA · POD POSADZKĄ';
    Q.label(`ZATOKA ${ids.join(' / ')}`, [(x0 + x1) / 2, z + w / 2 + 50], Math.min((x1 - x0) * 0.6, 520), 44, style.labels.berthLead, what, y + 2, 'bg');
  }
  return sceneOf(f, plates, labels, lamps);
}

/**
 * (K2-W, wada W9 krytyka) RAMKI WIDOKÓW WTYCZKI [x0, z0, x1, z1] w układzie KOMPLEKSU (wtyczka przesuwa je o DX) — z objętości
 * treści `OBJETOSCI_B` (`ramkaWidoku`). STRONA RUDY: całe zasieki z taśmami pod górę, pirsy i pas dokowy z okręgami obrotu
 * statków; ramka wyśrodkowana na zakładzie (`SRODEK_ZAKLADU_X`) — przy 32:9 kadr ogranicza wysokość ramki, a po bokach widać
 * zakład z kotłami i linią zamiast pustej przestrzeni na zachód od dzielnicy (dawniej pusta lewa połowa i ucięte zasieki).
 * Kotły i magazyny: obrys treści z marginesem (bez obrotu kadru — gospodarz nie obraca kamery). STROJENIE: `margin`.
 */
export const RAMKI_WIDOKOW_B = Object.freeze({
  ruda: Object.freeze(ramkaWidoku([...OBJETOSCI_B.zasieki, ...OBJETOSCI_B.tasmy, ...OBJETOSCI_B.stanowiska, ...OBJETOSCI_B.pas], { margin: 250, srodekX: SRODEK_ZAKLADU_X })),
  kotly: Object.freeze(ramkaWidoku(KADRY_B[2].vol, { margin: 150 })),
  magazyny: Object.freeze(ramkaWidoku(KADRY_B[3].vol, { margin: 150 }))
});
const RAMKI = RAMKI_WIDOKOW_B;

/** Wynik `build()` wtyczki dla baterii (opis kontraktu: `huta/index.js`). */
export function buildBatteryPlugin({ style, whole = false, params = new URLSearchParams() }) {
  const layout = buildHutaDistrictLayout({ bateria: true });
  const Hd = layout.huta;
  const DX = Hd.DX;
  const q = params.get('hutaZywa');
  const live = whole ? q === '1' : q !== '0';
  const shot = params.get('shot') === '1';
  const occupied = new Set();
  let X = null;
  let api0 = null;
  let running = false;
  let acc = 0;
  let warmShip = 0;
  let evMatch = null;
  const local = (x, z, out) => { out[0] = x + DX; out[1] = z; return out; };
  const kx = (x) => x + DX;
  const arcAt = (x, z) => { const a = yardToArc(x, z, {}); return [a.s, a.v]; };
  const frameOf = (r, m = 0) => [[kx(r[0]) - m, r[1] - m], [kx(r[2]) + m, r[3] + m]];
  const box = Hd.complexBoxPas;
  const HB = HUTA_DZIELNICA_BATERIA;
  const views = [
    { name: 'Bateria trzech pieców', sub: 'od rzędów przy drodze po pas dokowy statków rudy', caption: 'Rzędy przy drodze, bramy ciężarówek, za rzędem bateria: trzy kotły, linia, magazyny K i R; trzy stanowiska rudy i pas dokowy od strony kosmosu', frame: [[box[0] - 300, RING_V.outer0 - 200], [box[2] + 300, box[3] + 200]] },
    // (K2-W, W9) ramki z objętości treści (`RAMKI_WIDOKOW_B`): całe zasieki z taśmami pod górę i pas z okręgami obrotu
    // w kadrze, zakład w środku kadru
    { name: 'Strona rudy i pas dokowy', sub: 'trzy pirsy, ssawy, kopce, okręgi obrotu', caption: 'Statki rudy wchodzą pasem dokowym od węzła autostrady, obracają się nad osią pirsu i podchodzą dziobem do nabrzeża', frame: frameOf(RAMKI.ruda) },
    { name: 'Rząd kotłów i kolektor', sub: 'trzy kotły nad płaszczyzną gry, gałęzie rur, kolektor', caption: 'Kotły glinu, stali i miedzi leją po kolei gałęziami rur pola do kolektora; linia walcowania pod płaszczyzną gry', frame: frameOf(RAMKI.kotly) },
    { name: 'Magazyny K i R, kosz złomu', sub: 'składy kaset i kręgów, strefy metali', caption: 'Skład kaset K przy rzędzie, skład kręgów R od przestrzeni, kosz złomu przy wylocie przetopu; zatoki ciężarówek pod posadzkami', frame: frameOf(RAMKI.magazyny) },
    { name: 'Bramy i ulice', sub: 'bramy przez rząd zewnętrzny, wolny pas na wschód od zakładu', caption: 'Brama WJAZD i WYJAZD przez rząd zewnętrzny, ulice wolnym pasem na wschód od zakładu do wind ciężarówek (do zbudowania przez transport)', frame: [[HB.gates[0].x - 1500, RING_V.outer0 - 200], [HB.gates[1].x + 1500, MAG_R.rows[2] + 500]] },
    // postój Atlasa jak na stronie baterii: na wschód od pasa dokowego, za okręgiem obrotu S-C, dziobem na zachód
    { name: 'Atlas przy pasie dokowym', sub: 'teleport Atlasa na pas dokowy', caption: 'Atlas w płaszczyźnie gry przy pasie dokowym — kotły, składy, kominy, stanowiska rudy i statki rudy w ruchu to bryły kolizji', at: arcAt(kx(5300), 12950), heading: Math.PI, zoom: 0.3 }
  ];

  // --- statki rudy: proxy gospodarza i ruchome bryły kolizji (bez alokacji w klatce)
  const shipList = [];
  const proxyOpts = { opacity: 1, vx: 0, vz: 0, throttle: 0 };
  const WARM = Object.freeze({ vx: 0, vy: 0, throttle: 0.5 });
  const shipSolids = [];
  const poly = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const HL = STATEK.length / 2;
  const HW = STATEK.width / 2;
  const CORNERS = [[HL, HW], [-HL, HW], [-HL, -HW], [HL, -HW]];
  const berths = layout.berths.filter((b) => b.kind === 'ore');
  /** Obrys statku (jak `shipPoly` układu baterii) w układzie dzielnicy — do `poly`. */
  function shipOutline(x, z, h) {
    const c = Math.cos(h);
    const s = Math.sin(h);
    for (let k = 0; k < 4; k++) { const u = CORNERS[k][0]; const v = CORNERS[k][1]; poly[k][0] = x + c * u - s * v; poly[k][1] = z + s * u + c * v; }
    return poly;
  }
  const viewB = { mode: 'top', cam: null, persp: null, cineDist: 0, W: 1, H: 1, fov: 35, pxScale: 1, realDt: 0, simDt: 0, stepLive: false, heatOn: true };

  const out = {
    layout,
    bateria: true,
    note: BATERIA_NOTE,
    hulls: (b) => (b.kind === 'ore' ? null : b.kind === 'drydock' ? 'heavy_freighter' : undefined),
    buildings: [
      { name: 'Huta: rzędy przy drodze', scene: buildHutaRowsScene(layout, style, { occupied }) },
      { name: 'Huta: zatoki ciężarówek', scene: buildBaysSceneB(layout, style) }
    ],
    views,
    lintelSkip: [],
    init(api) { api0 = api; },
    /** Montaż baterii w scenie gospodarza: ramka dzielnicy (złożenie obraca ją wokół środka ringu), rozgrzewka, rozbieg. */
    async prepare(api) {
      // montaż (three, Core3D, workery rudy) ładowany dopiero w przeglądarce — układ i bryły wtyczka buduje także w Node (testy)
      const [{ createBatteryMount }, { eventMatcher }, { PORT_SPACE_LIGHT }] = await Promise.all([
        import('./kompleks/montazBaterii.js'), import('./kompleks/rudaBaterii.js'), import('../../../src/3d/portBuildings/portBuildings3D.js')
      ]);
      evMatch = eventMatcher;
      const { THREE, host, part: p, P0 } = api;
      const root = new THREE.Group();
      root.name = 'Bateria huty (dzielnica)';
      const w = p.toWorld(DX, 0, [0, 0]);
      root.position.set(w[0], -w[1], 0);
      root.rotation.z = p.theta;
      host.add(root);
      root.updateMatrixWorld(true);
      const at = { x: P0.x, y: P0.y };
      const el = PORT_SPACE_LIGHT.sunElevationDeg;
      const sunOpts = { sun: window.SUN, at };
      // kierunek słońca w układzie kompleksu (ramka dzielnicy obrócona w złożeniu o `theta`)
      const sunLocal = () => sunDirAt(window.SUN, at, el, p.theta);
      const gq = params.get('gazJakosc');
      X = createBatteryMount({
        root, style, zywa: live, worker: params.get('worker') !== '0',
        gasOn: params.get('gaz') !== '0', gasPreset: gq === null ? 1 : Math.max(0, Math.min(2, Number(gq) | 0)),
        heatOn: params.get('drganie') !== '0', pyl: params.get('pyl') !== '0', interiors: true,
        // (etap 8) rozkład kroku na klatki i scalone budowle stanowisk (A/B: ?rozklad=0, ?scal=0)
        rozklad: params.get('rozklad') !== '0', scal: params.get('scal') !== '0',
        // (K2) obraz rudy i linia poza klatką końca kroku (A/B: ?rudaBufor=0, ?liniaWczesniej=0), kopce z daleka (?kopceGora=1, ?kopceDal=1)
        rudaBufor: params.get('rudaBufor') !== '0', liniaWczesniej: params.get('liniaWczesniej') !== '0',
        kopceGora: params.get('kopceGora') === '1', kopceDal: params.get('kopceDal') === '1',
        toWorld: (x, z, o) => { p.toWorld(x + DX, z, o); o[0] += P0.x; o[1] += P0.y; return o; },
        toLocal: (gx, gy, o) => { p.toLocal(gx - P0.x, gy - P0.y, o); o[0] -= DX; return o; },
        sunChamber: sunLocal, sunStation: sunLocal, sunOpts, oreSunOpts: sunOpts, layers: { bg: 1, fg: 2 },
        onError: (t) => api.reportError(`Huta: ${t}`),
        onProgress: (t) => api.progress(`Huta: ${t}`)
      });
      api.progress('Huta: budowa baterii…');
      await X.build();
      if (live) await X.runUp();
      // statki rudy w kolizjach Atlasa: ruchome bryły gospodarza (pozy co klatkę)
      if (api.movingSolid) for (let i = 0; i < berths.length; i++) shipSolids.push(api.movingSolid(`HUTA statek rudy ${i + 1}`, 4));
      const v = api.view && api.view.cam ? api.view : { mode: 'top', cam: api.state.cam, W: innerWidth, H: innerHeight, fov: 35, pxScale: 1 };
      frameMount(v);
    },
    layers(bg, fg) { if (X && X.setLayers) X.setLayers(bg, fg); },
    /** Klatki rozgrzewki gospodarza: kule rysowane także przy pustej komorze, statki z ciągiem dysz. */
    warm(on) {
      if (!X) return;
      for (const c of X.wnetrza) c.w.forceBall = !!on;
      warmShip = on ? 1 : 0;
    },
    started() { if (X && live) { running = !shot; acc = 0; } },
    step(dt) { if (X && running) acc = Math.min(acc + dt, 8 * DT); },
    frame(api) {
      if (!X) return;
      frameMount(api.view);
      // statki rudy: proxy ruchu gospodarza (układ dzielnicy) i ruchome bryły kolizji
      X.ships(local, shipList);
      for (const b of berths) occupied.delete(b.id);
      let k = 0;
      for (const s of shipList) {
        const o = warmShip ? WARM : s.opts;
        if (o) { proxyOpts.vx = o.vx; proxyOpts.vz = o.vy; proxyOpts.throttle = o.throttle; }
        api.proxy(s.id, s.hull, s.x, s.y, s.angle, o ? proxyOpts : null);
        if (k < shipSolids.length) shipSolids[k++].set(shipOutline(s.x, s.y, s.angle));
        for (const b of berths) if (Math.abs(s.x - b.x) < 60 && Math.abs(s.y - b.z) < 60) occupied.add(b.id);
      }
      for (; k < shipSolids.length; k++) shipSolids[k].off();
      for (const b of berths) { if (occupied.has(b.id)) api.occupied.add(b.id); else api.occupied.delete(b.id); }
    },
    hud() {
      if (!X) return '<b>huta</b> budowa…';
      if (!live) return '<b>huta</b> bateria trzech pieców · bryły bez symulacji';
      const b = X.bat;
      const a = X.ledger;
      const K = ['K-N', 'K-S', 'K-P'];
      return `<b>huta</b> bateria · ${b.runUp ? 'rozbieg' : b.pouring >= 0 ? `leje ${K[b.pouring]}` : `następny ${K[b.next]}`} · krok ${X.timing.stepMs.toFixed(2)} ms · złych kroków księgi ${a.bad}`;
    },
    stats() {
      if (!X) return { ready: false, bateria: true };
      if (!live) return { ready: true, bateria: true, live: false, liveNow: false, statki: shipList.length };
      const b = X.bat;
      const a = b.audit();
      return {
        ready: true, bateria: true, live, liveNow: running, time: b.time, steps: b.steps, runUp: b.runUp,
        leje: b.pouring >= 0 ? ['K-N', 'K-S', 'K-P'][b.pouring] : null,
        kotly: [0, 1, 2].map((i) => ({ faza: b.phaseName(i), leje: b.pouring === i })),
        ksiega: { ok: a.ok, bilans: a.balance, zlychKrokow: X.ledger.bad, krokow: X.ledger.steps, najgorszyBilans: X.ledger.worst },
        sim: { stepMs: X.timing.stepMs, stepMax: X.timing.stepMax, steps: X.timing.steps, runUpMs: X.timing.runUpMs, tailMs: X.timing.tailMs, stalls: X.timing.stalls },
        statki: shipList.map((s) => ({ id: s.id, x: +s.x.toFixed(1), z: +s.y.toFixed(1), kurs: +s.angle.toFixed(3), stan: s.stan }))
      };
    },
    /** Montaż baterii (harness: `__dzielnica.part('huta').mount()`). */
    mount: () => X,
    /** `seconds` symulacji baterii bez zegara ściany (zrzuty); migawki rudy z ostatnich kroków. */
    async stepAsync(seconds) {
      if (!X || !live) return { steps: 0 };
      running = false;
      const t0 = performance.now();
      const done = await X.stepN(Math.max(0, Math.round(seconds / DT)), 8);
      return { steps: done, ms: performance.now() - t0, stepMs: X.timing.stepMs, czas: X.bat.time };
    },
    resume() { if (X && live) { running = true; acc = 0; } },
    /**
     * Krokuje (po `krok` s) do pierwszego NOWEGO zdarzenia baterii ('zrzut:K-P', 'warga', 'zmiana-metalu',
     * 'statek-obrot:S-A', 'statek-przy-pirsie:S-B', …) — jak `__bateria.until` strony baterii.
     */
    async until(cond, max = 400, krok = 0.1) {
      if (!X || !live) return { ok: false };
      running = false;
      const match = evMatch(cond);
      const from = X.ev.n;
      let t = 0;
      let hit = X.ev.since(from, match);
      while (!hit && t < max) {
        await X.stepN(Math.max(1, Math.round(krok / DT)), 0);
        t += krok;
        hit = X.ev.since(from, match);
      }
      await X.stepN(X.ore ? X.ore.B.L + 2 : 1, 8);
      return { ok: !!hit, czekano: +t.toFixed(2), czas: +X.bat.time.toFixed(2), zdarzenie: hit || null };
    },
    /** Statki rudy tej klatki (układ dzielnicy) i stan ich brył kolizji. */
    ships: () => ({ statki: shipList.map((s) => ({ id: s.id, x: s.x, z: s.y, kurs: s.angle, stan: s.stan })), bryly: shipSolids.map((q) => ({ id: q.item.id, off: !!q.item.off, punkty: q.item.polygon.map((pt) => [+pt.x.toFixed(1), +pt.z.toFixed(1)]) })) }),
    get api() { return api0; }
  };

  /** Klatka montażu: kamera gospodarza, krok na żywo z zegara gospodarza (suma `step(dt)` od poprzedniej klatki). */
  function frameMount(v) {
    viewB.mode = v.mode === 'cine' ? 'cine' : 'top';
    viewB.cam = v.cam;
    viewB.persp = v.persp || null;
    viewB.cineDist = v.cineDist || 0;
    viewB.W = v.W;
    viewB.H = v.H;
    viewB.fov = v.fov;
    viewB.pxScale = v.pxScale || 1;
    viewB.realDt = v.realDt || 0;
    viewB.heatOn = v.heatOn !== false;
    viewB.stepLive = live && running;
    viewB.simDt = viewB.stepLive ? acc : 0;
    acc = 0;
    X.frame(viewB);
  }
  return out;
}
