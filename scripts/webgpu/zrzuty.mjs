// Harness zrzutów PRAWDZIWEJ gry dla portu WebGPU: te same sceny na WebGL (baza) i WebGPU.
// Vite + headless Chrome (CDP, prawdziwe GPU); do strony PRZED jej skryptami trafia
// scripts/webgpu/harness-strona.js (zegar wirtualny, Math.random z ziarnem, CSS bez animacji),
// więc gra startuje w stojącym czasie, a sceny ustawiają świat i kroczą go o stałe klatki.
//
//   node scripts/webgpu/zrzuty.mjs [--backend webgl|webgpu|oba] [--sceny menu,hud,…] [--out katalog]
//        [--rozmiar 1920x1080] [--port 5340] [--baza katalog] [--powtorz N] [--wydajnosc] [--seed n]
//        [--bok 24] [--tylko-wydajnosc] ["--chrome=--flaga …"] [--root <drzewo gry> [--commit id]]
//
// --root:    gra podawana z innego drzewa (np. eksport `main` — pomiar „przed” tym samym harnessem, zadanie 11);
//            sceny i skrypt strony z tego repo, `--commit` trafia do podsumowania.
// --teren-ringu: w ring-z02 / ring-z1 / k7-hala dodatkowo wariant `<scena>__teren` — tylko siatka terenu ringu
//            (zadanie 07; reszta sceny Core3D ukryta). Dokłada klatki, więc porównuj z przebiegiem z tą samą opcją
//            (baza: ten sam skrypt w worktree z tagu webgl-baseline, --backend webgl).
// --czesci-ringu [nazwy]: jak --teren-ringu, ale wybrane części ringu (zadanie 08; domyślnie teren, konstrukcja
//            z górną ścianą FG, chmury i powłoka powietrza — nazwy siatek po przecinku) → wariant `<scena>__ring`,
//            a w scenach z warstwami także `__ring-tlo` (warstwa 1) i `__ring-fg` (warstwa 2). Też dokłada klatki.
// --reaktor: w `wybuch` i `stacja-rozpad` dodatkowo wariant `<scena>__reaktor` — sam wybuch reaktora na czarnym
//            tle (zadanie 20: tag — kanwa overlaya efektów, Core3D — siatki wybuchu). Dokłada klatki, więc
//            porównuj z przebiegiem z tą samą opcją (baza: ten sam skrypt w katalogu z tagu webgl-baseline).
//            Sesja „reaktor” (galeria faz wybuchu) ma ten wariant zawsze.
// --backend: nazywa katalog wyniku i dopisuje ?renderer=<backend> do adresu. Gra flagi NIE czyta (jedna ścieżka
//            renderu: tag webgl-baseline = WebGL, main od zadania 01 = WebGPU) — faktyczny renderer zapisuje się
//            w wyniki.json (pole `renderer`), więc pomyłka w etykiecie wychodzi od razu.
// --out:     domyślnie .tmp/webgpu/zrzuty/<data-godzina>; wynik: <out>/<backend>[/pN]/<scena>.png + wyniki.json
// --baza:    katalog bazy (np. .tmp/webgpu/baseline/webgl/p1) — po zrzutach porównanie (porownaj.mjs) z raportem;
//            osobne sesje w worktree podają bazę z głównego katalogu (tam jest .tmp/).
// --powtorz: N przebiegów (p1…pN) — do progu szumu bazy.
// --wydajnosc: dodatkowo bitwa w czasie rzeczywistym (CPU/GPU ms, draw calle) → <out>/<backend>/wydajnosc.json
// --losowania: licznik wywołań Math.random gry wg miejsca wywołania, od startu sceny do zrzutu (wyniki.json →
//            `losowania` sceny; zadanie 23 — wizualia losują z fxRandom). Ciąg liczb bez zmian, ale stos przy
//            każdym losowaniu spowalnia stronę — nie łączyć z pomiarem wydajności. `--losowania efekty` liczy
//            też generator efektów (fxRandom): `losowania` = { gra, efekty } — przesunięty ciąg efektów
//            (inna liczba losowań przed iskrą / strugą) zmienia zrzut, choć gra stoi w tym samym stanie.
// --uuid osobne|wspolne: skąd three bierze losowania na UUID. „osobne” — z własnego strumienia strony
//            (osobneLosowanieUuid w wspolne.mjs): liczba obiektów three (u WebGPU tysiące węzłów TSL) nie
//            przesuwa Math.random gry, więc WebGL i WebGPU generują ten sam świat (planety, wraki, warp).
//            „wspolne” — jak baza z Fazy 0 (UUID z Math.random gry). Domyślnie: tryb bazy z --baza (pole
//            `losowanieUuid` w jej wyniki.json; baza bez pola = „wspolne”), bez --baza „osobne”.
//            Tryb zapisuje się w wyniki.json (`losowanieUuid`); porównanie z bazą ma sens tylko w tym samym.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, writeJson, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';
import { compareDirs } from './porownaj.mjs';
import { BELT_SCENES, STORM_STAGE } from './asteroidy-gra.mjs';
import { MINING_STAGES } from './wydobycie-gra.mjs';

const args = parseArgs();
// --query a=b[&c=d]: dodatkowe parametry adresu gry w każdej sesji (np. szew=inline — migawka renderu RW-10 z flagą i bez).
const QUERY_EXTRA = args.query ? `&${args.query}` : '';
const backends = (args.backend || 'webgl') === 'oba' ? ['webgl', 'webgpu'] : [args.backend || 'webgl'];
const [W, H] = (args.rozmiar || '1920x1080').split('x').map(Number);
const port = Number(args.port || 5340);
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const outRoot = resolve(repo, args.out || `.tmp/webgpu/zrzuty/${stamp}`);
const repeats = Math.max(1, Number(args.powtorz || 1));
const seed = Number(args.seed || 0x5eed1234);
const extraArgs = args.chrome ? args.chrome.split(/\s+/).filter(Boolean) : [];
const onlyScenes = args.sceny ? new Set(args.sceny.split(',')) : null;
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
// „single” startuje domyślnie kampanię (intro w doku K-7, świat zamrożony) — __frameId nie rośnie i sesja pada na
// „gra nie ruszyła”. Sceny harnessu to gra swobodna bez samouczka (jak asteroidy-gra.mjs), ustawiona przed nawigacją.
const GRA_SWOBODNA = `try { localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0'); } catch (e) {}\n`;
// Losowanie UUID three (patrz --uuid w nagłówku): jawna flaga > tryb bazy > „osobne”.
const uuidMode = (() => {
  if (args.uuid) {
    if (args.uuid !== 'osobne' && args.uuid !== 'wspolne') throw new Error(`--uuid: osobne albo wspolne, nie „${args.uuid}”`);
    return args.uuid;
  }
  if (args.baza) {
    const f = join(resolve(repo, args.baza), 'wyniki.json');
    try { return JSON.parse(readFileSync(f, 'utf8')).losowanieUuid || 'wspolne'; } catch { return 'wspolne'; }
  }
  return 'osobne';
})();
// Przed Page.navigate: w trybie „osobne” podmiana generateUUID w odpowiedziach serwera.
const prepareUuid = (cdp) => (uuidMode === 'osobne' ? osobneLosowanieUuid(cdp) : null);
const checkUuid = (stat) => {
  if (stat && stat.podmienione < 1) throw new Error(`--uuid osobne: nie znaleziono generateUUID three w ${stat.skrypty} skryptach (zmienił się kod three?)`);
};
const PERF_SIDE = Math.max(2, Number(args.bok || 24));

// Punkt w próżni między Ziemią a Wenus (~500 tys. j. od obu, z dala od stacji i ruchu).
const DEEP = { x: 6210000, y: 5330000 };
// Galeria wybuchu reaktora (zadanie 20): pusta przestrzeń, statek gracza 40 tys. j. obok (poza kadrem).
const REAKTOR = { x: DEEP.x + 150000, y: DEEP.y - 350000 };
// Siatki wybuchu w scenie Core3D (od 2026-10-07 wybuchy WebGPU src/3d/explosions/ — dawniej reactorblow.js, zadanie 20):
// bryły gazu (za i przed płaszczyzną gry), żar, błyski, łby odłamków. Iskry, dym rakiet i odłamki broni to pule wspólne.
const REAKTOR_SIATKI = ['WybuchBack', 'WybuchFront', 'WybuchŻar', 'WybuchBłysk', 'WybuchOdłamki'];

// Kop kamery przy warpie (zadanie 22-B): zoom gracza = zoom startu dema „Nurt” (trip.zoom0 =
// min(W, 1,6·H) / 11 000 przy 1920×1080), więc kadr gry i dema jest porównywalny (--kop-zoom z:
// inny zoom gracza). Start sesji: statek w próżni, opcja kopu (off = wariant A/B bez kopu),
// ładowanie do 90%.
const KOP_ZOOM = Number(args['kop-zoom']) > 0 ? Number(args['kop-zoom']) : 0.157;
const kopSetup = (kick) => `DevScene.teleport(${DEEP.x - 250000}, ${DEEP.y + 150000}, -0.35); DevFlags.unlimitedWarp = true;
         OPTIONS.cameraWarpKick = '${kick}'; S.shipCam(${KOP_ZOOM}); DevScene.aimWarp(-0.35);
         for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
         H.reseed(0x22b1); await H.step(20); S.shipCam(${KOP_ZOOM}); warp.state = 'charging'; warp.charge = 0;
         while (warp.state === 'charging' && warp.charge < 0.72 - 1e-6) await H.step(1);
         window.__harnessDiag = S.kop();`;

// Warianty scen z jednym zestawem warstw Core3D (__harness.scene.isolate): 1 tło, 3/5/6 planety
// z halo i ring-planetami, 0/7 świat ortho z tarczami, 2 FG. Numery warstw zostają po porcie.
const PASS_VARIANTS = [
  ['tlo', [1]],
  ['planety', [3, 5, 6]],
  ['ortho', [0, 7]],
  ['fg', [2]]
];
// Sceny z terenem ringu Ziemi w kadrze (opcja --teren-ringu → wariant `__teren`, --czesci-ringu → `__ring`).
const TEREN_RINGU_SCENES = new Set(['ring-z02', 'ring-z1', 'k7-hala', 'ring-dach', 'ring-dach-z01', 'ring-habitat']);
// Części ringu przeniesione do zadania 08 (nazwy siatek w scenie Core3D).
const CZESCI_RINGU = args['czesci-ringu']
  ? (args['czesci-ringu'] === '1' ? ['HaloTerrain', 'HaloStructure', 'HaloStructure_topWall', 'HaloClouds', 'HaloAirShell'] : args['czesci-ringu'].split(','))
  : null;

// Pas asteroid (zadanie 21): miejsca i zoom scen dema dema/asteroidy-webgpu (world.js dema w stronie — pole
// dema = pole gry), wzory w BELT_SCENES (asteroidy-gra.mjs: te same sceny z diagnostyką, kolizją i wydajnością;
// asteroidy-demo.mjs: zrzuty dema w tych miejscach). W = world.js dema, B = pas gry.
const BELT_JS = (id, extra = '') => `const W = await import('/dema/asteroidy-webgpu/world.js'); const B = window.__asteroidBelt;
         ${BELT_SCENES[id].js}
         await H.step(2); S.cam(ship.pos.x, ship.pos.y, window.camera.zoom);${extra}`;

// ── Sceny ─────────────────────────────────────────────────────────────────────
// js: ciało funkcji async w stronie (S = pomocniki scen, H = zegar); hud: czy zostawić HUD DOM;
// warm: prawdziwe klatki przy stojącym czasie przed zrzutem (kompilacja, wgrywanie tekstur).
const SCENES = {
  'pas-pole': {
    opis: `Pas asteroid — ${BELT_SCENES.pole.opis}`,
    hud: false, warm: 30, warstwy: true,
    js: BELT_JS('pole')
  },
  'pas-noc': {
    opis: `Pas asteroid — ${BELT_SCENES.noc.opis}`,
    hud: false, warm: 30,
    js: BELT_JS('noc')
  },
  'pas-burza': {
    opis: `Pas asteroid — ${BELT_SCENES.burza.opis}; burza powtarzalna (STORM_STAGE: piorun przed dziobem, błysk w chmurach)`,
    hud: false, warm: 30, warstwy: true,
    js: BELT_JS('burza', `
         await H.step(40);
         { const sim = B.storm.sim, sx = ship.pos.x, sy = ship.pos.y, sa = ship.angle; const force = (x, y) => B.forceStrike(x, y);
           await (async () => { ${STORM_STAGE} })(); }
         await H.step(20);`)
  },
  'pas-olbrzym': {
    opis: `Pas asteroid — ${BELT_SCENES.olbrzym.opis} (siatka SDF z workerów — czekanie w czasie rzeczywistym)`,
    hud: false, warm: 30,
    js: BELT_JS('olbrzym', `
         for (let i = 0; i < 360 && !B.giants.entries.some((e) => e.id === 'warren' && (B.giantView ? B.giantView(e) : e.view)); i++) { await H.frames(2); await new Promise((r) => setTimeout(r, 500)); }`)
  },
  menu: {
    opis: 'Menu główne: Ziemia z ringiem w kamerze kinowej (MenuBackdrop3D), intro po 150 klatkach',
    hud: true, warm: 60,
    js: `await H.step(150);`
  },
  hud: {
    opis: 'Gra przy Ziemi: kamera nad statkiem (RTS — rig kamery statku przy stojącym czasie nie dojeżdża), HUD kokpitu nad 3D',
    hud: true, warm: 45,
    js: `S.cam(ship.pos.x, ship.pos.y, 1.0);`
  },
  'ring-z02': {
    opis: 'Ring Ziemi z zewnątrz (tło ringu + górna ściana FG), zoom 0,2',
    hud: false, warm: 45, warstwy: true,
    js: `S.cam(ship.pos.x, ship.pos.y, 0.2);`
  },
  'ring-z1': {
    opis: 'Przy ścianie ringu, zoom 1',
    hud: false, warm: 45,
    js: `S.cam(ship.pos.x, ship.pos.y, 1.0);`
  },
  'k7-hala': {
    opis: 'Hala K-7 (statek w hali: wycięcie dachu, lampy), zoom 0,35, 90 klatek na zanik dachu',
    hud: false, warm: 45, warstwy: true,
    js: `HaloRingDebug.goto('earth', 'hall'); S.cam(ship.pos.x, ship.pos.y, 0.35); H.reseed(0x4b7); await H.step(90); S.cam(ship.pos.x, ship.pos.y, 0.35);`
  },
  // Zadanie 08: widoki ringu Ziemi z dala od portu (osobna sesja — nie przesuwają scen sesji „ziemia”; baza z tagu
  // przez `baza.mjs --dopisz`). W scenach przy porcie konstrukcji i atmosfery prawie nie widać (dach nad halą
  // wycięty, przy zoomie 0,2 dach nad wąwozem schowany), tu: górna ściana z dachem w FG i habitat z boku.
  'ring-dach': {
    opis: 'Ring Ziemi z daleka (zoom 0,05), 0,3 rad od portu: górna ściana z dachem w FG (odcisk brył, pasy świateł), kadłub, chmury',
    hud: false, warm: 45, warstwy: true,
    js: `const pl = planets.find((p) => p.id === 'earth'); const st = stations.find((s) => s.ringPort === 'earth');
         const R = window.__haloRings.entries.find((e) => e.key === 'earth').ring.layout.radii;
         const a = st.angle + 0.3, r = 0.5 * (R.back + R.rim);
         S.cam(pl.x + Math.cos(a) * r, pl.y + Math.sin(a) * r, 0.05);`
  },
  'ring-dach-z01': {
    opis: 'Jak ring-dach, zoom 0,1: dach nad wąwozem w trakcie zaniku (przerzedzenie IGN górnej ściany w FG)',
    hud: false, warm: 45, warstwy: true,
    js: `const pl = planets.find((p) => p.id === 'earth'); const st = stations.find((s) => s.ringPort === 'earth');
         const R = window.__haloRings.entries.find((e) => e.key === 'earth').ring.layout.radii;
         const a = st.angle + 0.3, r = 0.5 * (R.back + R.rim);
         S.cam(pl.x + Math.cos(a) * r, pl.y + Math.sin(a) * r, 0.1);`
  },
  'ring-habitat': {
    opis: 'Habitat ringu Ziemi z kamery gry poza ringiem (zoom 0,34), 0,3 rad od portu: podłoga, ściany od środka, chmury, powietrze, krawędź dachu w FG',
    hud: false, warm: 45, warstwy: true,
    js: `const pl = planets.find((p) => p.id === 'earth'); const st = stations.find((s) => s.ringPort === 'earth');
         const R = window.__haloRings.entries.find((e) => e.key === 'earth').ring.layout.radii;
         const a = st.angle + 0.3, r = R.rim + 1800;
         S.cam(pl.x + Math.cos(a) * r, pl.y + Math.sin(a) * r, 0.34);`
  },
  'planeta-cien': {
    opis: 'Wenus: tarcza planety (dzień/noc, halo) i jej cień na tle (shadow shafts), zoom 0,05',
    hud: false, warm: 60, warstwy: true,
    js: `const v = planets.find((p) => p.id === 'venus'); const dx = v.x - SUN.x, dy = v.y - SUN.y, d = Math.hypot(dx, dy);
         S.cam(v.x + dx / d * 7000, v.y + dy / d * 7000, 0.05);`
  },
  rozgrzewka: {
    opis: 'Bez zrzutu: ta sama bitwa 300 tys. j. dalej, walka i zniszczenie — zasoby efektów (sprite\'y, tekstury wybuchów) wczytane przed scenami',
    capture: false, warm: 10,
    js: `DevScene.teleport(${DEEP.x + 300000}, ${DEEP.y}, 0);
         const s = ship; const at = (fx, fy) => ({ x: s.pos.x + fx, y: s.pos.y + fy });
         const made = [];
         const put = (k, mode, p, a) => { const r = spawnCallInShip(k, { mode, spawnPos: p, spawnAngle: a }); if (Array.isArray(r)) made.push(...r); else if (r) made.push(r); };
         put('destroyer', 'pirate', at(3000, -900), Math.PI); put('pirate_battleship', 'pirate', at(4000, 0), Math.PI);
         put('destroyer', 'friendly', at(600, -1200), 0); put('battleship', 'friendly', at(-300, 1100), 0);
         S.cam(s.pos.x + 1800, s.pos.y, 0.3);
         for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
         await H.step(150);
         for (const n of made) if (!n.dead) applyDamageToNPC(n, 1e9, 'harness');
         await H.step(90);
         for (let i = 0; i < 60; i++) { await H.frames(5); if (S.uploadsIdle()) break; }`
  },
  'mars-ring': {
    opis: 'Ring Marsa (archetyp ECUMENE) przy porcie K-7, zoom 0,2',
    hud: false, warm: 45, warstwy: true,
    js: `S.cam(ship.pos.x, ship.pos.y, 0.2);`
  },
  'jowisz-ring': {
    opis: 'Ring Jowisza (archetyp BUDOWA — ring w budowie) przy porcie K-7, zoom 0,2',
    hud: false, warm: 45, warstwy: true,
    js: `S.cam(ship.pos.x, ship.pos.y, 0.2);`
  },
  kalibracja: {
    opis: 'Kalibracja tolerancji portu: same wbudowane materiały three (Standard, Basic HDR, addytywny, tekstura-gradient) na warstwie 0 — wariant __ortho nie ma zamienników już po zadaniach 01–02',
    hud: false, warm: 30, warstwy: true,
    js: `DevScene.teleport(${DEEP.x}, ${DEEP.y + 60000}, 0);
         const rs = performance.getEntriesByType('resource').map((e) => e.name); const url = rs.find((n) => /\\/three\\.js(\\?|$)|three\\.module\\.js/.test(n)) || rs.find((n) => /three[._]webgpu\\.js(\\?|$)/.test(n));
         const T = window.THREE || await import(url);
         const root = new T.Group(); root.name = 'harness-kalibracja';
         const x0 = ship.pos.x, y0 = -ship.pos.y;
         const add = (mesh, dx, dy) => { mesh.position.set(x0 + dx, y0 + dy, 20); mesh.layers.set(0); root.add(mesh); };
         add(new T.Mesh(new T.SphereGeometry(160, 48, 24), new T.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.45, metalness: 0.3 })), -600, 150);
         add(new T.Mesh(new T.SphereGeometry(110, 48, 24), new T.MeshStandardMaterial({ color: 0x202020, emissive: new T.Color(1, 0.45, 0.1), emissiveIntensity: 4 })), -200, 150);
         const hdr = new T.MeshBasicMaterial(); hdr.color.setRGB(3.0, 1.5, 0.6);
         add(new T.Mesh(new T.PlaneGeometry(220, 60), hdr), 200, 180);
         const add2 = new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false }); add2.color.setRGB(0.2, 0.6, 1.2);
         add(new T.Mesh(new T.CircleGeometry(120, 48), add2), 260, 120);
         const W = 256, px = new Uint8Array(W * 4 * 4);
         for (let y = 0; y < 4; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; px[i] = x; px[i + 1] = y < 2 ? x : 255 - x; px[i + 2] = 128; px[i + 3] = 255; }
         const tex = new T.DataTexture(px, W, 4, T.RGBAFormat); tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true;
         add(new T.Mesh(new T.PlaneGeometry(900, 90), new T.MeshBasicMaterial({ map: tex })), -100, -200);
         const alfa = new T.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.5 });
         add(new T.Mesh(new T.PlaneGeometry(300, 160), alfa), 450, -120);
         Core3D.scene.add(root); root.updateMatrixWorld(true);
         window.__harnessKalibracja = root;
         S.cam(ship.pos.x, ship.pos.y, 1.0);`
  },
  'kalibracja-sprzatanie': {
    opis: 'Bez zrzutu: usunięcie obiektów kalibracji ze sceny',
    capture: false, warm: 2,
    js: `const r = window.__harnessKalibracja; if (r) { r.parent?.remove(r); r.traverse((o) => { o.geometry?.dispose?.(); o.material?.map?.dispose?.(); o.material?.dispose?.(); }); window.__harnessKalibracja = null; }`
  },
  slonce: {
    opis: 'Brzeg słońca (tarcza 200 tys. j. w płaszczyźnie gry: plazma, korona, płomienie, bloom HDR), zoom 0,035',
    hud: false, warm: 45,
    js: `S.cam(SUN.x + SUN.r + 9000, SUN.y, 0.035);`
  },
  bitwa: {
    opis: 'Bitwa w próżni: 3 piratów vs 2 Terra Nova, 180 klatek walki (pociski, wiązki, tarcze, dysze, bloom)',
    hud: false, warm: 45, warstwy: true,
    js: `DevScene.teleport(${DEEP.x}, ${DEEP.y}, 0);
         const s = ship; const at = (fx, fy) => ({ x: s.pos.x + fx, y: s.pos.y + fy });
         spawnCallInShip('destroyer', { mode: 'pirate', spawnPos: at(3000, -900), spawnAngle: Math.PI });
         spawnCallInShip('destroyer', { mode: 'pirate', spawnPos: at(3000, 900), spawnAngle: Math.PI });
         spawnCallInShip('pirate_battleship', { mode: 'pirate', spawnPos: at(4000, 0), spawnAngle: Math.PI });
         spawnCallInShip('destroyer', { mode: 'friendly', spawnPos: at(600, -1200), spawnAngle: 0 });
         spawnCallInShip('battleship', { mode: 'friendly', spawnPos: at(-300, 1100), spawnAngle: 0 });
         // kamera nad bitwą PRZED czekaniem: kadłuby NPC powstają w drawNPCPretty (NPC w kadrze)
         S.cam(s.pos.x + 1800, s.pos.y, 0.3);
         let it = 0; for (; it < 400 && !S.hullsReady(); it++) await H.frames(2);
         window.__harnessDiag = { czekanie: it, kadluby: S.hullsReady(), sumaPrzed: +npcs.reduce((a, n) => a + n.x + n.y, 0).toFixed(6) };
         H.reseed(0xb17a);
         await H.step(180);
         S.cam(s.pos.x + 1800, s.pos.y, 0.3);`
  },
  'bitwa-blisko': {
    opis: 'Największy pirat z bliska (zoom 1): kadłub, wieżyczki, trafienia w tarczę, lakier, cienie SDF',
    hud: false, warm: 30,
    js: `const e = npcs.filter((n) => !n.dead && !n.friendly).sort((a, b) => (b.radius || 0) - (a.radius || 0))[0];
         if (e) S.cam(e.x, e.y, 1.0);`
  },
  wybuch: {
    opis: 'Zniszczenie największego pirata: wybuch 15 klatek po (ładowanie wybuchu reaktora — do zadania 20 overlay3D, od 20 Core3D; iskry), zoom 0,5',
    hud: false, warm: 30, reaktorOpcja: true,
    js: `const e = npcs.filter((n) => !n.dead && !n.friendly).sort((a, b) => (b.radius || 0) - (a.radius || 0))[0];
         if (e) { window.__harnessCel = { x: e.x, y: e.y }; H.reseed(0x3a11); applyDamageToNPC(e, 1e9, 'harness'); await H.step(15); S.cam(e.x, e.y, 0.5); }`
  },
  wraki: {
    opis: 'Ten sam wrak 150 klatek po zniszczeniu: kadłub-wrak, szczątki, żar ran (błysk już zgasł), zoom 0,6',
    hud: false, warm: 30, warstwy: true,
    js: `const c = window.__harnessCel; await H.step(135); if (c) S.cam(c.x, c.y, 0.6);`
  },
  warp: {
    opis: 'Ładowanie skoku: plazma WARP z dysz MAIN (na WebGPU bez starej soczewki — porównanie tylko na WebGL)',
    hud: false, warm: 30,
    js: `H.reseed(0x3a2d); DevFlags.unlimitedWarp = true; warp.state = 'charging'; warp.charge = 0; await H.step(75); S.cam(ship.pos.x, ship.pos.y, 0.6);`
  },
  // Zadanie 19: galeria rakiet (efekty z dema rakiety-webgpu w Core3D). Cele: pirat-pancernik i dwa
  // niszczyciele bez AI (npc.ai = null — stoją, nie strzelają), tarcze wyłączone (DevFlags) poza
  // sceną tarczy; rakiety odpala wprost rocketSystem3D.fire (obrażenia 1 — kadłuby zostają).
  // Nowe efekty nie mają bazy w tagu — ocena obok zrzutów dema (`rakiety-demo.mjs`), potem
  // przebieg z main jako baza (PLAN §7).
  'galeria-rakiet': {
    opis: 'Salwa 12 rakiet manewrujących w trzy okręty (smugi oświetlone dyszami, samocień, pierwsze trafienia), zoom 0,3',
    hud: false, warm: 2,
    js: `DevFlags.globalShieldsOff = true;
         DevScene.teleport(${DEEP.x - 300000}, ${DEEP.y + 40000}, 0);
         // Czarna, NIEPRZEZROCZYSTA płyta pod sceną (warstwa 0, z = −900): tło gry to jeszcze zamiennik
         // (zadanie 05), a bez nieprzezroczystego tła kanwa premultiplied pokazuje blask efektów addytywnych
         // (rgb > alfa) ~2× jaśniej — obraz byłby nieporównywalny z demem (niebo dema jest nieprzezroczyste).
         { const rs = performance.getEntriesByType('resource').map((e) => e.name); const url = rs.find((n) => /\\/three\\.js(\\?|$)|three\\.module\\.js/.test(n)) || rs.find((n) => /three[._]webgpu\\.js(\\?|$)/.test(n));
           const T = window.THREE || await import(url);
           const bd = new T.Mesh(new T.PlaneGeometry(2000000, 2000000), new T.MeshBasicMaterial({ color: 0x000000 }));
           bd.position.set(ship.pos.x, -ship.pos.y, -900); bd.renderOrder = -1000; bd.layers.set(0); bd.name = 'harness-czern';
           Core3D.scene.add(bd); bd.updateMatrixWorld(true);
           // tryb worker (RW-44): ta sama płyta w scenie workera
           window.RenderWorkerHost?.dev({ eval: \`const bd = new THREE.Mesh(new THREE.PlaneGeometry(2000000, 2000000), new THREE.MeshBasicMaterial({ color: 0x000000 })); bd.position.set(${'$'}{ship.pos.x}, ${'$'}{-ship.pos.y}, -900); bd.renderOrder = -1000; bd.layers.set(0); bd.name = 'harness-czern'; Core3D.scene.add(bd); bd.updateMatrixWorld(true);\` }); }
         const s = ship; const at = (fx, fy) => ({ x: s.pos.x + fx, y: s.pos.y + fy });
         const made = [];
         const put = (k, x, y, a) => { const r = spawnCallInShip(k, { mode: 'pirate', spawnPos: at(x, y), spawnAngle: a }); for (const n of (Array.isArray(r) ? r : [r])) if (n) { n.ai = null; made.push(n); } };
         put('pirate_battleship', 4200, -150, Math.PI); put('destroyer', 3500, 950, Math.PI + 0.2); put('destroyer', 3700, -1250, Math.PI - 0.15);
         window.__rkGal = made;
         S.cam(s.pos.x + 2000, s.pos.y - 100, 0.3);
         for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
         H.reseed(0x51a1);
         const W = MASTER_WEAPONS.missile_rack;
         for (let i = 0; i < 12; i++) { rocketSystem3D.fire(s.pos.x + 250, s.pos.y + (i % 4 - 1.5) * 70, made[i % 3], 1, W, 'blue', 0, 0); await H.step(8); }
         await H.step(42);
         S.cam(s.pos.x + 2000, s.pos.y - 100, 0.3);`
  },
  'galeria-rakiet-trafienie': {
    opis: 'Trafienie z bliska (zoom 1,2): trzy rakiety w niszczyciel (z 3000 j. — w pełnym locie) — kula ognia na poszyciu, iskry, odłamki, przypalenie; ~0,12 s po pierwszym wybuchu',
    hud: false, warm: 2,
    js: `const t = window.__rkGal?.[1]; const W = MASTER_WEAPONS.missile_rack;
         // Czysta scena: poprzednie rakiety wybuchły, dym i efekty wygasły.
         for (let q = 0; q < 1800 && (rocketSystem3D.activeRockets > 0 || window.__rocketFx?.smoke.highWater > 0 || window.__rocketFx?.nebula.live || window.__rocketFx?.director.busy); q++) await H.step(1);
         if (t) {
           S.cam(t.x - 250, t.y, 1.2);
           H.reseed(0x51a2);
           for (let i = 0; i < 3; i++) { const a = Math.PI + 0.22 * (i - 1); rocketSystem3D.fire(t.x + Math.cos(a) * 3000, t.y + Math.sin(a) * 3000 - 150, t, 1, W, 'blue', 0, 0); await H.step(10); }
           for (let i = 0; i < 600 && rocketSystem3D.activeRockets >= 3; i++) await H.step(1);
           await H.step(7);
           S.cam(t.x - 250, t.y, 1.2);
         }`
  },
  'galeria-rakiet-supernowa': {
    opis: 'Supernowa w pancernik: błysk z linią anamorficzną i fala (refrakcja) ~0,1 s po implozji (0,33 s po wybuchu głowicy), zoom 0,45',
    hud: false, warm: 2,
    js: `const t = window.__rkGal?.[0]; const W = MASTER_WEAPONS.supernova_missile;
         for (let q = 0; q < 1800 && (rocketSystem3D.activeRockets > 0 || window.__rocketFx?.smoke.highWater > 0 || window.__rocketFx?.nebula.live || window.__rocketFx?.director.busy); q++) await H.step(1);
         if (t) {
           H.reseed(0x51a3);
           rocketSystem3D.fire(t.x - 2600, t.y - 500, t, 1, W, 'blue', 0, 0);
           for (let i = 0; i < 600 && rocketSystem3D.activeRockets > 0; i++) { await H.step(1); if (i % 10 === 0) S.cam(t.x - 700, t.y, 0.45); }
           await H.step(20);
           S.cam(t.x - 250, t.y, 0.45);
         }`
  },
  'galeria-rakiet-pozostalosc': {
    opis: 'Ta sama Supernowa 1,9 s po wybuchu głowicy: pozostałość z włókien (Hα, [O III], [S II]), stygnące jądro, zoom 0,25',
    hud: false, warm: 2,
    js: `const t = window.__rkGal?.[0]; await H.step(94); if (t) S.cam(t.x - 250, t.y, 0.25);`
  },
  'galeria-rakiet-tarcza': {
    opis: 'Propozycja receptury tarczy: dwie rakiety w niszczyciel z podniesioną tarczą (błysk w barwie pola, iskry stycznie po polu, fala, sadza na zewnątrz), zoom 0,9',
    hud: false, warm: 2,
    js: `const t = window.__rkGal?.[2]; const W = MASTER_WEAPONS.missile_rack;
         for (let q = 0; q < 1800 && (rocketSystem3D.activeRockets > 0 || window.__rocketFx?.smoke.highWater > 0 || window.__rocketFx?.nebula.live || window.__rocketFx?.director.busy); q++) await H.step(1);
         DevFlags.globalShieldsOff = false;
         if (t && t.shield) {
           t.shield.val = t.shield.max; t.shield.state = 'active'; t.shield.activationProgress = 1; t.shield.currentAlpha = 1;
           S.cam(t.x - 350, t.y, 0.9);
           H.reseed(0x51a4);
           for (let i = 0; i < 2; i++) { rocketSystem3D.fire(t.x - 3000, t.y + (i - 0.5) * 300, t, 1, W, 'blue', 0, 0); await H.step(10); }
           for (let i = 0; i < 600 && rocketSystem3D.activeRockets >= 2; i++) await H.step(1);
           await H.step(6);
           S.cam(t.x - 350, t.y, 0.9);
         }`
  },
  split: {
    opis: 'Podzielony ekran (dwa renderSingle + wycinki), obie kamery na statkach, zoom 0,5',
    hud: false, warm: 45,
    js: `for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
         S.cam(ship.pos.x, ship.pos.y, 0.5);
         const c2 = window.camera2, p2 = window.player2Ship;
         if (c2 && p2) { c2.transition = null; c2.x = c2.targetX = p2.pos.x; c2.y = c2.targetY = p2.pos.y; c2.zoom = c2.targetZoom = 0.5; }`
  },
  // ── Warp „Nurt” (zadanie 22) — osobna sesja (świeża strona: nie przesuwa scen innych sesji). Skok
  // gracza na automacie gry (ładowanie 0,8 s → skok → lot → wyjście), kamera statku zoom 0,1; przylot
  // i odlot NPC przez API WarpNurt (plan z wyprzedzeniem: zwiastun → szczelina → wyrzut), kamera RTS.
  // Nowe sceny — bez bazy w tagu (inny warp); zestawienie obok zrzutów dema: warp-demo-zrzuty.mjs.
  'warp-ladowanie': {
    opis: 'Warp „Nurt”: ładowanie gracza (75%) — płaty ośrodka (turkus z przodu, pomarańcz z tyłu), gwiazdy płasko, soczewka mgławicy, plazma WARP; zoom 0,1',
    hud: false, warm: 20,
    js: `DevScene.teleport(${DEEP.x - 250000}, ${DEEP.y + 150000}, -0.35); DevFlags.unlimitedWarp = true; S.shipCam(0.1); DevScene.aimWarp(-0.35);
         for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
         H.reseed(0x22a1); await H.step(20); warp.state = 'charging'; warp.charge = 0; await H.step(36); S.shipCam(0.1);`
  },
  'warp-skok': {
    opis: 'Warp „Nurt”: 0,2 s po kopnięciu — smugi gwiazd z przestrzałem, fala w punkcie skoku (refrakcja), błysk za rufą, ośrodek rusza',
    hud: false, warm: 20,
    js: `await H.step(24); S.shipCam(0.1);`
  },
  'warp-lot': {
    opis: 'Warp „Nurt”: podróż (1,5 s po skoku) — opływ bańki, strugi w talii, pomarańczowy warkocz, płaskie smugi gwiazd',
    hud: false, warm: 20,
    js: `await H.step(90); S.shipCam(0.1);`
  },
  'warp-wyjscie': {
    opis: 'Warp „Nurt”: wyjście (0,1 s) — front od dziobu: smugi gwiazd wracają do punktów, bańka zapada się, szew i żar brzegu, błysk przy dziobie, fala',
    hud: false, warm: 20,
    js: `DevScene.exitWarp(); await H.step(6); S.shipCam(0.1);`
  },
  'warp-po-wyjsciu': {
    opis: 'Warp „Nurt”: 0,75 s po wyjściu — biały → pomarańczowy żar brzegu kadłuba, ośrodek gaśnie',
    hud: false, warm: 20,
    js: `await H.step(39); S.shipCam(0.1);`
  },
  'warp-zwiastun': {
    opis: 'Przylot NPC tunelem (plan z wyprzedzeniem, WarpTraffic.planArrival — rejestr gry, RW-28): zwiastun 2,5 s — nić ośrodka do punktu wyjścia, punkt zbierania, szczelina się otwiera; kamera RTS 0,13',
    hud: false, warm: 20,
    js: `DevScene.teleport(${DEEP.x - 250000}, ${DEEP.y + 190000}, -0.35);
         const X = ${DEEP.x - 250000}, Y = ${DEEP.y + 190000};
         S.cam(X - 900, Y - 900, 0.13); H.reseed(0x22b2); await H.step(30);
         window.__warpRec = (window.WarpTraffic || WarpNurt).planArrival({ x: X - 2300, y: Y - 1700, angle: -0.5, hullLength: 1560, hullWidth: 620, palette: 'magenta', burstIn: 3.0 });
         await H.step(150); S.cam(X - 900, Y - 900, 0.13);`
  },
  'warp-przylot': {
    opis: 'Przylot NPC: wyrzut (0,15 s) — superkapitał wypada z szczeliny: odsłanianie od dziobu, szew, żar, smuga sylwetki, błysk i linia blasku w ujściu, fala, iskry ośrodka',
    hud: false, warm: 20,
    js: `const X = ${DEEP.x - 250000}, Y = ${DEEP.y + 190000};
         await H.step(30);
         const at = { x: X - 2300, y: Y - 1700 };
         const r = spawnCallInShip('supercapital', { mode: 'friendly', spawnPos: at, pos: at, spawnAngle: -0.5 });
         const npc = Array.isArray(r) ? r[0] : r; window.__warpNpc = npc;
         if (npc) { npc.angle = -0.5; npc.vx = 0; npc.vy = 0; npc.command = { type: 'hold', faceAngle: -0.5 }; (window.WarpTraffic || WarpNurt).attach(window.__warpRec, npc); }
         for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
         if (npc) (window.WarpTraffic || WarpNurt).attach(window.__warpRec, npc);
         await H.step(9); S.cam(X - 900, Y - 900, 0.13);`
  },
  'warp-odlot-ladowanie': {
    opis: 'Odlot NPC tunelem (WarpTraffic.depart): ładowanie — punkt skoku przed dziobem, ośrodek zbierany, szczelina otwiera się przed dziobem',
    hud: false, warm: 20,
    js: `const X = ${DEEP.x - 250000}, Y = ${DEEP.y + 190000};
         await H.step(150);
         const npc = window.__warpNpc; window.__warpDep = npc ? (window.WarpTraffic || WarpNurt).depart(npc, { drive: true }) : null;
         const d = window.__warpDep?.fx; const n = d ? Math.round((d.tDive - 0.15 - (window.WarpTraffic || WarpNurt).time) * 60) : 60;
         await H.step(Math.max(1, n)); S.cam(X - 900, Y - 900, 0.13);`
  },
  'warp-odlot': {
    opis: 'Odlot NPC: wejście w szczelinę (0,2 s) — kadłub znika od dziobu za płaszczyzną ujścia, smuga, błysk w ujściu, fala',
    hud: false, warm: 20,
    js: `const X = ${DEEP.x - 250000}, Y = ${DEEP.y + 190000};
         await H.step(21); S.cam(X - 900, Y - 900, 0.13);`
  },
  // ── Kop kamery przy warpie (zadanie 22-B) — osobna sesja „warp-kop”: sekwencja klatek wokół skoku
  // i wyjścia gracza, kamera statku z rigiem i sprężyną zoomu (zoom gracza KOP_ZOOM ustawiony RAZ na
  // starcie — bez S.shipCam między klatkami, kamera prowadzi się sama). Chwile liczone od klatki,
  // w której automat pokazał skok / wyjście (wiek 0 — jak efekty „Nurtu”); te same chwile dema:
  // warp-demo-zrzuty.mjs --kop. Stan kamery (zoom, offset riga, człon kopu) w wyniki.json → stan.diag.
  // Sesja „warp-kop-wyl” — te same chwile przy opcji „Kop kamery przy warpie: Wył.” (A/B).
  'kop-ladowanie': {
    opis: 'Kop warpa: ładowanie 90% — zoom ×0,56 zoomu gracza (lerp(1, 0,55, smoothstep)), drżenie ładowania',
    hud: false, warm: 20,
    js: kopSetup('on')
  },
  'kop-skok-005': {
    opis: 'Kop warpa: 0,05 s po skoku — statek wyrywa się do przodu (cofnięcie kamery ~79 px), zoom ×0,518 zoomu gracza',
    hud: false, warm: 20,
    js: `while (warp.state !== 'active') await H.step(1); await H.step(3); window.__harnessDiag = S.kop();`
  },
  'kop-skok-012': {
    opis: 'Kop warpa: 0,12 s po skoku — szczyt: statek ~96 px przed kamerą, zoom ×0,517 zoomu gracza',
    hud: false, warm: 20,
    js: `await H.step(4); window.__harnessDiag = S.kop();`
  },
  'kop-skok-025': {
    opis: 'Kop warpa: 0,25 s po skoku — kamera dogania statek',
    hud: false, warm: 20,
    js: `await H.step(8); window.__harnessDiag = S.kop();`
  },
  'kop-skok-05': {
    opis: 'Kop warpa: 0,5 s po skoku — cofnięcie 43 px, wyprzedzenie riga rośnie z prędkością',
    hud: false, warm: 20,
    js: `await H.step(15); window.__harnessDiag = S.kop();`
  },
  'kop-skok-1': {
    opis: 'Kop warpa: 1 s po skoku — kamera przed statkiem (wyprzedzenie riga), zoom ×0,55',
    hud: false, warm: 20,
    js: `await H.step(30); window.__harnessDiag = S.kop();`
  },
  'kop-lot': {
    opis: 'Kop warpa: 2 s lotu — zoom ×0,55 zoomu gracza, statek ~⅓ ekranu od tylnej krawędzi',
    hud: false, warm: 20,
    js: `await H.step(60); window.__harnessDiag = S.kop();`
  },
  'kop-wyjscie-003': {
    opis: 'Kop warpa: 0,03 s po wyjściu — impuls zoomu +10% na powrocie z ×0,55',
    hud: false, warm: 20,
    // Wyjście między klatkami: następna klatka jest klatką zdarzenia (wiek 0), potem 2 × 1/60 s.
    js: `DevScene.exitWarp(); await H.step(3); window.__harnessDiag = S.kop();`
  },
  'kop-wyjscie-007': {
    opis: 'Kop warpa: 0,07 s po wyjściu — szczyt impulsu, smugi gwiazd wróciły',
    hud: false, warm: 20,
    js: `await H.step(2); window.__harnessDiag = S.kop();`
  },
  'kop-wyjscie-02': {
    opis: 'Kop warpa: 0,2 s po wyjściu — zoom ×0,74 w drodze do zoomu gracza',
    hud: false, warm: 20,
    js: `await H.step(8); window.__harnessDiag = S.kop();`
  },
  'kop-wyjscie-05': {
    opis: 'Kop warpa: 0,5 s po wyjściu — zoom ×0,89',
    hud: false, warm: 20,
    js: `await H.step(18); window.__harnessDiag = S.kop();`
  },
  'kop-wyjscie-1': {
    opis: 'Kop warpa: 1 s po wyjściu — zoom ×0,99',
    hud: false, warm: 20,
    js: `await H.step(30); window.__harnessDiag = S.kop();`
  },
  'kop-wyjscie-16': {
    opis: `Kop warpa: 1,6 s po wyjściu — z powrotem zoom gracza (${KOP_ZOOM})`,
    hud: false, warm: 20,
    js: `await H.step(36); window.__harnessDiag = S.kop();`
  },
  // A/B: opcja „Wył.” — te same chwile (skok +0,12 / +0,5 s, lot, wyjście +0,07 s), kamera jak w zwykłym locie.
  'kopwyl-ladowanie': {
    opis: 'Bez kopu (opcja Wył.): ładowanie 90% — zoom gracza, bez drżenia',
    hud: false, warm: 20,
    js: kopSetup('off')
  },
  'kopwyl-skok-012': {
    opis: 'Bez kopu (opcja Wył.): 0,12 s po skoku',
    hud: false, warm: 20,
    js: `while (warp.state !== 'active') await H.step(1); await H.step(7); window.__harnessDiag = S.kop();`
  },
  'kopwyl-skok-05': {
    opis: 'Bez kopu (opcja Wył.): 0,5 s po skoku',
    hud: false, warm: 20,
    js: `await H.step(23); window.__harnessDiag = S.kop();`
  },
  'kopwyl-lot': {
    opis: 'Bez kopu (opcja Wył.): 2 s lotu',
    hud: false, warm: 20,
    js: `await H.step(90); window.__harnessDiag = S.kop();`
  },
  'kopwyl-wyjscie-007': {
    opis: 'Bez kopu (opcja Wył.): 0,07 s po wyjściu',
    hud: false, warm: 20,
    js: `DevScene.exitWarp(); await H.step(5); window.__harnessDiag = S.kop();`
  },
  // Zadanie 16: rozpad stacji planet (GLB). Sesja „stacja” — osobna, nie przesuwa innych scen; baza z tagu
  // przez `baza.mjs --dopisz`. Stacja planety spoza ringów (Wenus, Merkury, Saturn, Uran — model stacji Ziemi)
  // stoi w środku planety na warstwie FG; rozpad woła te same funkcje co gra (destroyStation3D z tej samej
  // instancji modułu, Destruction3D.detachChunk przy progach HP).
  'stacja-przygotowanie': {
    opis: 'Bez zrzutu: bryły stacji planet od nowa w znanej klatce (kąt obrotu, wypiek rozpadu z ziarnem sceny)',
    capture: false, warm: 2,
    // Bryły stacji powstają w pierwszej klatce gry po wczytaniu GLB (czas rzeczywisty) i od tej chwili obracają się
    // o 0,002 rad na klatkę; wypiek rozpadu (losowe kierunki trójkątów, próbki odłamków paneli — Math.random) idzie
    // przy tej samej klatce. Liczba klatek przed „hold” jest zmienna, więc: detachPlanetStations3D (rekordy i bryły
    // znikają), skasowany wypiek z geometrii szablonu, nowe ziarno i jedna klatka — updateStations3D składa bryły,
    // kąty i wypiek na nowo z tego samego stanu losowania w każdym przebiegu.
    js: `const glb = () => stations.filter((s) => !s.ringPort && !s.isPirate).every((s) => !!s._mesh3d);
         for (let i = 0; i < 900 && !glb(); i++) await H.frames(2);
         if (!glb()) throw new Error('bryły stacji planet nie powstały (GLB)');
         for (const s of stations) s._mesh3d?.traverse((o) => { const g = o.geometry; if (g) { delete g.__shatterBaked; delete g.__shardSpawnData; } });
         window.detachPlanetStations3D();
         H.reseed(0x57ac);
         await H.frames(1);
         if (!glb()) throw new Error('bryły stacji planet nie wróciły po detachPlanetStations3D');
         // Stała liczba klatek (każda obraca stacje): wgrywanie tekstur idzie w requestIdleCallback, bez klatek gry.
         await H.frames(10);
         for (let i = 0; i < 600 && !S.uploadsIdle(); i++) await new Promise((r) => setTimeout(r, 100));`
  },
  'stacja-rozpad': {
    opis: 'Rozpad stacji Wenus (destroyStation3D jak gra przy 0 HP): 4 klatki po — wygaszenie bryły (klony materiałów GLB, błysk emisji), odłamki paneli przy kadłubie, wybuch reaktora (do zadania 20 overlay, od 20 Core3D); zoom 0,5',
    hud: false, warm: 30, warstwy: true, bezOverlay: true, reaktorOpcja: true,
    js: `const st = stations.find((s) => s.id === 'venus');
         S.cam(st.x, st.y, 0.5);
         await H.frames(3);
         const { destroyStation3D } = await import('/src/3d/stations3D.js');
         H.reseed(0x16a1);
         st._destroyed3D = true;
         destroyStation3D(st, { shockwave: true });
         await H.step(4);
         S.cam(st.x, st.y, 0.5);`
  },
  'stacja-odlamki': {
    opis: 'Ta sama stacja 2,5 s po rozpadzie: odłamki paneli daleko, część gaśnie, zoom 0,5',
    hud: false, warm: 30, warstwy: true, bezOverlay: true,
    js: `const st = stations.find((s) => s.id === 'venus');
         await H.step(146);
         S.cam(st.x, st.y, 0.5);`
  },
  'stacja-trojkaty': {
    opis: 'Rozpad stacji Merkurego na trójkąty (debrisStyle „triangles” — materiał rozpadu w shaderze, droga zapasowa odłamków paneli) 0,5 s po, zoom 0,35',
    hud: false, warm: 30, warstwy: true, bezOverlay: true,
    js: `const st = stations.find((s) => s.id === 'mercury');
         S.cam(st.x, st.y, 0.35);
         await H.frames(3);
         const { destroyStation3D } = await import('/src/3d/stations3D.js');
         H.reseed(0x16a2);
         st._destroyed3D = true;
         destroyStation3D(st, { shockwave: true, debrisStyle: 'triangles' });
         await H.step(30);
         S.cam(st.x, st.y, 0.35);`
  },
  'stacja-implozja': {
    opis: 'Implozja stacji Saturna (mode „implode” — zapas przy wielu rozpadach naraz) 0,5 s po, zoom 0,5',
    hud: false, warm: 30, warstwy: true, bezOverlay: true,
    js: `const st = stations.find((s) => s.id === 'saturn');
         S.cam(st.x, st.y, 0.5);
         await H.frames(3);
         const { destroyStation3D } = await import('/src/3d/stations3D.js');
         H.reseed(0x16a3);
         st._destroyed3D = true;
         destroyStation3D(st, { shockwave: true, mode: 'implode' });
         await H.step(30);
         S.cam(st.x, st.y, 0.5);`
  },
  'stacja-ciecie': {
    opis: 'Odpadnięty fragment stacji Urana (detachChunk jak gra przy progu HP) po podziale na kawałki z płaszczyznami cięcia, 2 s po podziale, zoom 0,8',
    hud: false, warm: 30, warstwy: true, bezOverlay: true,
    // Fragment leci ~7 s, potem pęka (wybuchy łańcuchowe) i ~3 s później dzieli się na 2–6 kawałków — klony
    // z płaszczyznami cięcia (WebGL: material.clippingPlanes, WebGPU: ClippingGroup). Kroki co 30 klatek do
    // podziału (liczba kroków z ziarna — ta sama w każdym przebiegu), kamera na środku kawałków.
    js: `const st = stations.find((s) => s.id === 'uranus');
         S.cam(st.x, st.y, 0.8);
         await H.frames(3);
         H.reseed(0x16a4);
         Destruction3D.detachChunk(st._mesh3d);
         const pieces = () => Core3D.scene.children.filter((o) => /__piece\\d+$/.test(o.name) || o.children.some((c) => /__piece\\d+$/.test(c.name)));
         let k = 0;
         for (; k < 40 && !pieces().length; k++) await H.step(30);
         window.__harnessDiag = { krokiDoPodzialu: k * 30, kawalki: pieces().length };
         await H.step(120);
         const p = new Core3D.scene.position.constructor();
         const c = { x: 0, y: 0, n: 0 };
         for (const o of pieces()) { o.getWorldPosition(p); c.x += p.x; c.y -= p.y; c.n++; }
         if (c.n) S.cam(c.x / c.n, c.y / c.n, 0.8);`
  },
  // Zadanie 25a: stacja piracka (misja najemnika) — bryła 3D jak w grze (attachPirateStation3D z tej samej instancji
  // modułu; bez stacji 2D w `stations`, rozgrywka bez zmian), potem rozpad (destroyStation3D, preset „pirate”).
  // Sesja „piraci” — osobna, na końcu (nie przesuwa scen innych sesji). Pomiar: kompilacje przy pojawieniu się stacji
  // (światła latarni, materiały, cień) i przy jej rozpadzie; „przed” — ten sam harness z --root <eksport main>.
  'stacja-piracka': {
    opis: 'Stacja piracka (misja najemnika): pojawienie się bryły 3D w kadrze — latarnie, okna, strzałki, ekran, zoom 0,3',
    hud: false, warm: 30,
    js: `DevScene.teleport(${DEEP.x + 420000}, ${DEEP.y + 260000}, 0);
         const X = ${DEEP.x + 420000} + 4000, Y = ${DEEP.y + 260000};
         window.__piraci = { x: X, y: Y, r: 220, isPirate: true, type: 'pirate' };
         S.cam(X, Y, 0.3); await H.frames(3);
         const { attachPirateStation3D } = await import('/src/3d/world3d.js');
         H.reseed(0x25a1);
         attachPirateStation3D(null, window.__piraci);
         await H.step(30); S.cam(X, Y, 0.3);`
  },
  'stacja-piracka-rozpad': {
    opis: 'Rozpad stacji pirackiej (destroyStation3D, preset „pirate”) 0,5 s po — wygaszenie, odłamki paneli, wybuch; zoom 0,3',
    hud: false, warm: 30,
    js: `const st = window.__piraci;
         const { destroyStation3D } = await import('/src/3d/stations3D.js');
         H.reseed(0x25a2);
         st._destroyed3D = true;
         destroyStation3D(st, { preset: 'pirate', shockwave: true });
         await H.step(30); S.cam(st.x, st.y, 0.3);`
  },
  // Zadanie 20: galeria faz wybuchu reaktora (do zadania 20 kanwa overlaya — drugi WebGLRenderer z bloomem
  // 1,6 / 0,15 i składaniem `screen`; od 20 scena Core3D). Sesja „reaktor” — osobna (nie przesuwa scen innych
  // sesji); baza z tagu (baza.mjs --dopisz). Wybuch w próżni wywołany jak w grze (triggerReactorBlow3D), kamera
  // RTS na nim; każda scena ma wariant `__reaktor` — sam wybuch na czarnym tle. Ziarno tuż przed wybuchem
  // i przed fazą rozbłysku (kolce i iskry losują z Math.random gry w chwili rozbłysku).
  'reaktor-przygotowanie': {
    opis: 'Bez zrzutu: statek gracza 40 tys. j. od punktu wybuchu, kamera RTS na punkcie',
    capture: false, warm: 2,
    js: `DevScene.teleport(${REAKTOR.x + 40000}, ${REAKTOR.y}, 0); S.cam(${REAKTOR.x}, ${REAKTOR.y}, 0.5); await H.frames(20);`
  },
  'reaktor-ladowanie': {
    opis: 'Wybuch reaktora (profil capital, rozmiar 300): ładowanie 0,4 s po wywołaniu — rdzeń z linią anamorficzną, zoom 0,5',
    hud: false, warm: 2, reaktorSam: true,
    js: `S.cam(${REAKTOR.x}, ${REAKTOR.y}, 0.5); await H.frames(2);
         H.reseed(0x20a1); triggerReactorBlow3D(${REAKTOR.x}, ${REAKTOR.y}, 300, { profile: 'capital' });
         await H.step(24); S.cam(${REAKTOR.x}, ${REAKTOR.y}, 0.5);`
  },
  'reaktor-blysk': {
    opis: 'Ten sam wybuch 0,95 s po wywołaniu (0,15 s po rozbłysku): błysk, pierścień, ciemna fala, kolce, świeże iskry, zoom 0,25',
    hud: false, warm: 2, reaktorSam: true,
    js: `H.reseed(0x20a2); await H.step(33); S.cam(${REAKTOR.x}, ${REAKTOR.y}, 0.25);`
  },
  'reaktor-iskry': {
    opis: 'Ten sam wybuch 1,5 s po wywołaniu: gasnący błysk, rozlany pierścień i fala, iskry w locie, zoom 0,25',
    hud: false, warm: 2, reaktorSam: true,
    js: `await H.step(33); S.cam(${REAKTOR.x}, ${REAKTOR.y}, 0.25);`
  },
  'reaktor-gasnie': {
    opis: 'Ten sam wybuch 3 s po wywołaniu: dogasające iskry, zoom 0,25',
    hud: false, warm: 2, reaktorSam: true,
    js: `await H.step(90); S.cam(${REAKTOR.x}, ${REAKTOR.y}, 0.25);`
  },
  'reaktor-eskorta': {
    opis: 'Wybuch reaktora fregaty (profil escort, rozmiar 200) 0,45 s po wywołaniu (0,15 s po rozbłysku), zoom 0,5',
    hud: false, warm: 2, reaktorSam: true,
    js: `await H.step(90);
         const X = ${REAKTOR.x - 9000}, Y = ${REAKTOR.y + 6000};
         S.cam(X, Y, 0.5); await H.frames(2);
         H.reseed(0x20a5); triggerReactorBlow3D(X, Y, 200, { profile: 'escort' });
         await H.step(27); S.cam(X, Y, 0.5);`
  },
  'reaktor-lancuch': {
    opis: 'Wybuch łańcuchowy stacji (profil chain, rozmiar 160) 0,12 s po wywołaniu: błysk, pierścień, kolce, iskry, zoom 0,8',
    hud: false, warm: 2, reaktorSam: true,
    js: `await H.step(120);
         const X = ${REAKTOR.x + 9000}, Y = ${REAKTOR.y - 5000};
         S.cam(X, Y, 0.8); await H.frames(2);
         H.reseed(0x20a6); triggerReactorBlow3D(X, Y, 160, { profile: 'chain' });
         await H.step(7); S.cam(X, Y, 0.8);`
  },
  'reaktor-pozne': {
    opis: 'Wybuch reaktora (profil capital, rozmiar 300) 2 s po wywołaniu (1,2 s po rozbłysku): rzadkie iskry w locie — poświata pojedynczych iskier, zoom 0,6',
    hud: false, warm: 2, reaktorSam: true,
    js: `await H.step(60);
         const X = ${REAKTOR.x}, Y = ${REAKTOR.y + 12000};
         S.cam(X, Y, 0.6); await H.frames(2);
         H.reseed(0x20a7); triggerReactorBlow3D(X, Y, 300, { profile: 'capital' });
         await H.step(120); S.cam(X, Y, 0.6);`
  },
  'reaktor-pozne-blisko': {
    opis: 'Wybuch reaktora niszczyciela (profil cruiser, rozmiar 180) 1,6 s po wywołaniu, zoom 1,2 — iskry z bliska',
    hud: false, warm: 2, reaktorSam: true,
    js: `await H.step(150);
         const X = ${REAKTOR.x - 12000}, Y = ${REAKTOR.y - 9000};
         S.cam(X, Y, 1.2); await H.frames(2);
         H.reseed(0x20a8); triggerReactorBlow3D(X, Y, 180, { profile: 'cruiser' });
         await H.step(96); S.cam(X, Y, 1.2);`
  },
  'reaktor-duzy': {
    opis: 'Wybuch reaktora największego okrętu (profil capital, rozmiar 810 — śmierć pancernika pirackiego jak w „wraki”) 2,5 s po wywołaniu: duże rozlane iskry, zoom 0,6',
    hud: false, warm: 2, reaktorSam: true,
    js: `await H.step(60);
         const X = ${REAKTOR.x + 14000}, Y = ${REAKTOR.y + 10000};
         S.cam(X, Y, 0.6); await H.frames(2);
         H.reseed(0x20a9); triggerReactorBlow3D(X, Y, 810, { profile: 'capital' });
         await H.step(150); S.cam(X, Y, 0.6);`
  }
};

// ── Galeria broni (zadanie 17) ────────────────────────────────────────────────────────────────
// Efekty broni z dema bronie-webgpu w grze. Cel: pancernik (kadłub Iron Skull) bez AI — stoi;
// sojuszniczy, żeby gracz go nie namierzał (ramka namiaru w kadrze); bez tarczy (val i max = 0:
// wiązki kończą się na promieniu tarczy przy val > 0 także z DevFlags.globalShieldsOff — tak
// liczy resolveBeamWorldHit), wstrząs kamery wyłączony (stały kadr), HP przywracane przed zrzutem
// (bez paska). Działo = wroga platforma bez kadłuba (strzelec bez wieżyczek — wylot w punkcie
// lufy, jak u myśliwca) z obrażeniami × 1e-6, więc kadłub zostaje cały między ujęciami. Strzał
// idzie ścieżką NPC w grze: window.fireWeaponCore → szyna strzałów → WeaponFx; lot, trafienia
// i zapalnik flaku liczy gra. Ujęcie rodziny: kilka strzałów w odstępach i zrzut tuż po ostatnim
// (wylot, pociski w locie, smugi, trafienia) — przed nim czyste pule (WeaponFx.reset) i ziarno
// ujęcia. Hexlance — ścieżka superbroni gracza (Atlas: ładowanie, salwa).
// Obok: scripts/webgpu/bronie-demo.mjs --tryb zrzuty --bronie <te same bronie>.
// Ujęcia: [nazwa, broń, strzałów, odstęp (klatki 60 Hz), klatek po ostatnim, zoom].
const GALERIA_BRONI = [
  ['yamato', 'special_yamato_cannon', 2, 24, 3, 0.8],
  ['mjolnir', 'siege_railgun', 2, 24, 3, 0.8],
  ['valkyrie', 'special_valkyrie_railgun', 3, 16, 3, 0.8],
  ['goliath', 'special_goliath_autocannon', 6, 8, 2, 0.9],
  ['gatling-plazmowy', 'special_plasma_gatling', 9, 6, 2, 0.9],
  ['armata', 'armata_mk1', 3, 18, 3, 0.9],
  ['tempest', 'tempest_ion_l', 3, 16, 3, 0.9],
  ['helios', 'helios_laser', 4, 12, 2, 0.9],
  ['autokanon', 'heavy_autocannon', 5, 9, 2, 0.9],
  ['vulcan', 'vulcan_minigun', 12, 4, 2, 0.9],
  ['wiazka-ciagla', 'beam_continuous', 40, 1, 1, 0.9],
  ['wiazka-impuls', 'beam_pulse', 3, 14, 3, 0.9],
  ['ciws', 'ciws_mk1', 14, 4, 2, 0.9],
  ['laser-pd', 'laser_pd_mk1', 5, 11, 2, 0.9],
  ['flak', 'flak_m', 3, 22, 4, 0.9]
];
const GALERIA_POMOC = `const G = window.__galeria;
  const WFX = window.WeaponFx;
  const gun = (x, y) => ({ id: 'galeria-dzialo', x, y, pos: { x, y }, vel: { x: 0, y: 0 }, vx: 0, vy: 0, angle: 0, angVel: 0, friendly: false, modifiers: { damage: 1e-6 } });
  const noShield = () => { if (G.T.shield) { G.T.shield.val = 0; G.T.shield.max = 0; } };
  // aim — cel (encja) albo punkt na kadłubie; laser PD dostaje zawsze kadłub (szybka ścieżka PD).
  const fire = (g, id, aim, uid) => {
    noShield();
    const dx = aim.x - g.x, dy = aim.y - g.y, d = Math.hypot(dx, dy) || 1;
    const aux = MASTER_WEAPONS[id]?.mountType === 'aux';
    return window.fireWeaponCore(g, aim, id, { pos: { x: g.x, y: g.y }, dir: { x: dx / d, y: dy / d }, baseVel: { x: 0, y: 0 }, emitterUid: uid, pdTarget: aux ? G.T : null });
  };
  // Rany na kadłubie (mapa ran, 18-C) też od zera — jak „naprawa przy zmianie broni” w demie: obrażenia
  // × 1e-6 trzymają kadłub w całości, ale mapa stempluje każde trafienie, więc bez tego ujęcie pokazywałoby
  // rany wszystkich wcześniejszych rodzin w jednym miejscu.
  const clear = async () => { for (const b of window.bullets) b.life = -1; window.HullDamageMap?.heal(G.T.beamHull?.dmgKey, 1); await H.step(2); WFX?.reset(); window.RenderWorkerHost?.dev({ wfxReset: true }); noShield(); };
  const calm = () => { camera.shakeMag = 0; camera.shakeTime = 0; if (WFX) WFX.weaponShake = 0; if (window.WeaponShotShake) window.WeaponShotShake.mag = 0; G.T.hp = G.T.maxHp; };`;
for (const [i, [name, id, shots, gap, after, zoom]] of GALERIA_BRONI.entries()) {
  SCENES[`galeria-${name}`] = {
    opis: `Galeria broni: ${id} — ${shots} strz. co ${gap} kl. w pancernik z 1050 j., zrzut ${after} kl. po ostatnim, zoom ${zoom}`,
    hud: false, warm: 2,
    js: `${GALERIA_POMOC}
         await clear();
         const T = G.T; const g = gun(T.x - 1050, T.y);
         S.cam(T.x - 520, T.y, ${zoom});
         H.reseed(${0x6a1100 + i});
         for (let k = 0; k < ${shots}; k++) { fire(g, '${id}', T, 'galeria:${name}'); await H.step(k < ${shots - 1} ? ${gap} : ${after}); }
         calm(); S.cam(T.x - 520, T.y, ${zoom});`
  };
}
SCENES['galeria-przygotowanie'] = {
  opis: 'Bez zrzutu: cel galerii broni — pancernik bez AI i tarczy, wstrząs kamery wyłączony',
  capture: false, warm: 2,
  js: `DevFlags.globalShieldsOff = true; DevFlags.disableCameraShake = true;
       DevScene.teleport(${DEEP.x - 600000}, ${DEEP.y - 200000}, 0);
       const r = spawnCallInShip('pirate_battleship', { mode: 'friendly', spawnPos: { x: ship.pos.x + 5200, y: ship.pos.y }, spawnAngle: Math.PI });
       const T = Array.isArray(r) ? r[0] : r; T.ai = null;
       window.__galeria = { T };
       if (T.shield) { T.shield.val = 0; T.shield.max = 0; }
       // Kursor w rogu: pod kursorem na środku kadru rósł namiar SINGLE (ramka w zrzucie).
       document.getElementById('c')?.dispatchEvent(new MouseEvent('mousemove', { clientX: 24, clientY: 24, bubbles: true }));
       S.cam(T.x - 520, T.y, 0.42);
       for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
       await H.step(2);`
};
// Przegląd: 15 rodzin naraz z łuku 1250 j. wokół pancernika, każda w swój punkt kadłuba (elipsa wokół
// środka po stronie działa). Lekkie kończą serię w klatce zrzutu, ciężkie (Yamato, Mjolnir, Valkyrie,
// Armata, Tempest) wcześniej o `lag` klatek — ich rozbłysk wylotu (Mjolnir: ~1,3 tys. j.) zdążył zgasnąć
// i nie zalewa kadru, zostają trafienia i smugi. [broń, strzałów, odstęp, lag]
const GALERIA_PRZEGLAD = { yamato: [1, 1, 40], mjolnir: [1, 1, 50], valkyrie: [2, 16, 20], armata: [2, 18, 10], tempest: [2, 16, 6] };
SCENES['galeria-broni'] = {
  opis: 'Galeria broni: 15 rodzin naraz (działa Capital/L/M/S, wiązki, CIWS, laser PD, flak) z łuku wokół pancernika, zoom 0,42',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       await clear();
       const T = G.T;
       const L = ${JSON.stringify(GALERIA_BRONI.map(([name, id, shots, gap]) => {
         const o = GALERIA_PRZEGLAD[name];
         return o ? [name, id, o[0], o[1], o[2]] : [name, id, shots, gap, 0];
       }))};
       const ang = (i) => Math.PI * (0.6 + 0.8 * i / (L.length - 1));
       const guns = L.map((e, i) => gun(T.x + Math.cos(ang(i)) * 1250, T.y + Math.sin(ang(i)) * 1250));
       const aims = L.map((e, i) => ({ x: T.x + Math.cos(ang(i)) * 300, y: T.y + Math.sin(ang(i)) * 140 }));
       const end = Math.max(...L.map(([, , n, gap, lag]) => (n - 1) * gap + lag));
       S.cam(T.x - 380, T.y, 0.42);
       H.reseed(0x6a11ff);
       for (let f = 0; f <= end; f++) {
         L.forEach(([name, id, n, gap, lag], i) => { const k = f - (end - lag - (n - 1) * gap); if (k >= 0 && k <= (n - 1) * gap && k % gap === 0) fire(guns[i], id, aims[i], 'galeria-przeglad:' + name); });
         await H.step(1);
       }
       await H.step(1);
       calm(); S.cam(T.x - 380, T.y, 0.42);`
};
// Hexlance: superbroń gracza (Atlas) — dwa wciśnięcia (ładowanie 1,2 s, salwa 4 strzałów co 0,25 s).
SCENES['galeria-hexlance'] = {
  opis: 'Galeria broni: Hexlance gracza (ładowanie, salwa — lanca, smuga, igła, wejście w pancernik 5200 j. dalej), zoom 0,33',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       await clear();
       const T = G.T; const cx = ship.pos.x + 2900;
       S.cam(cx, T.y, 0.33);
       H.reseed(0x6a12ff);
       Superweapon.tryFireSuperweapon(ship);
       await H.step(80);
       Superweapon.tryFireSuperweapon(ship);
       await H.step(40);
       calm(); S.cam(cx, T.y, 0.33);`
};

// ── Mechanika broni z dema (zadanie 18-B) ─────────────────────────────────────────────────────
// Przebicia na wylot, zakleszczenie, rykoszety, seria trafień w jeden kadłub i ładowanie — sceny
// na końcu sesji `galeria` (wcześniejsze ujęcia bez zmian klatek). Strzelnica: kolumna fregata →
// niszczyciel → pancernik burtą do linii strzału, 2600 j. na południe od celu galerii; bez AI i
// tarcz, HP 1e6 (sufit strukturalny nie zabija okrętów z dziurami) — strzały z PEŁNYMI
// obrażeniami (kratery wejścia i wyjścia). Działa daleko przed kolumną: rozbłysk wylotu poza
// kadrem. Diagnostyka w stan.diag: zabite węzły i obrażenia HP na kadłub, liczniki WeaponFx.
// Obok dema: scripts/webgpu/bronie-demo.mjs --tryb zrzuty --bronie siege_railgun,special_valkyrie_railgun,vulcan_minigun.
const MECH_DIAG = `const wfx = () => ({ ...window.WeaponFx.stats });
  const dmg = () => ({ ...(window.HullDamageMap ? window.HullDamageMap.stats : {}) });
  const dmgDiff = (a, b) => ({ stemple: (b.stamps || 0) - (a.stamps || 0), receptury: (b.recipeStamps || 0) - (a.recipeStamps || 0),
    duplikaty: (b.recipeDup || 0) - (a.recipeDup || 0), poza: (b.offView || 0) - (a.offView || 0), przepadly: (b.droppedStamps || 0) - (a.droppedStamps || 0) });
  const nodes = (L) => L.map((e) => (e.beamHull ? e.beamHull.body.activeNodes : 0));`;
SCENES['galeria-strzelnica'] = {
  opis: 'Bez zrzutu: kolumna fregata, niszczyciel, pancernik (burtą do strzału) 2600 j. od celu galerii — cele przebić (18-B)',
  capture: false, warm: 2,
  // Kąt ustawiany wprost (spawnAngle obraca tylko przesunięcie spawnu) — kadłub powstaje w kadrze z kątem encji.
  js: `const T = window.__galeria.T; const y0 = T.y + 2600;
       const put = (k, dx) => {
         const r = spawnCallInShip(k, { mode: 'friendly', spawnPos: { x: T.x + dx, y: y0 } });
         const e = Array.isArray(r) ? r[0] : r;
         e.ai = null; e.hp = e.maxHp = 1e6; e.angle = Math.PI / 2; e.vx = 0; e.vy = 0;
         if (e.shield) { e.shield.val = 0; e.shield.max = 0; }
         return e;
       };
       window.__galeria.K = [put('frigate_pd', -700), put('destroyer', 0), put('pirate_battleship', 800)];
       S.cam(T.x, y0, 0.4);
       for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
       await H.step(2);`
};
// Mjolnir 25 000 j/s: działo 5000 j. przed fregatą — kolumna w 12.–16. klatce po strzale.
SCENES['galeria-przebicie'] = {
  opis: 'Mechanika 18-B: Mjolnir (pełne obrażenia) na wylot przez kolumnę fregata → niszczyciel → pancernik burtą — wejścia, rzaz, wyloty za burtami; 17 kl. po strzale (pocisk za pancernikiem), zoom 0,4',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       ${MECH_DIAG}
       await clear();
       const K = G.K; const y0 = K[1].y;
       const g = { ...gun(K[0].x - 5000, y0), modifiers: {} };
       S.cam(K[1].x, y0, 0.4);
       H.reseed(0x6a18b1);
       const n0 = nodes(K); const s0 = wfx(); const d0 = dmg();
       fire(g, 'siege_railgun', { x: K[2].x + 3000, y: y0 }, 'galeria:przebicie');
       await H.step(17);
       const s1 = wfx();
       window.__galeria.przebicie = { n0, s0 };
       window.__harnessDiag = { wezly: nodes(K).map((n, i) => n0[i] - n), wyjscia: s1.exits - s0.exits,
         zakleszczenia: s1.stuck - s0.stuck, rzazEfekty: s1.kerfs - s0.kerfs, wejscia: s1.impacts - s0.impacts, mapaRan: dmgDiff(d0, dmg()) };
       calm(); S.cam(K[1].x, y0, 0.4);`
};
SCENES['galeria-przebicie-po'] = {
  opis: 'Mechanika 18-B: ta sama kolumna ~1 s po strzale Mjolnira — rozbłyski zgasły: kratery wejścia i wyjścia w trzech kadłubach, odłamki, dym za burtami; zoom 0,4',
  hud: false, warm: 2,
  js: `${MECH_DIAG}
       const G = window.__galeria; const K = G.K; const y0 = K[1].y;
       await H.step(45);
       window.__harnessDiag = { wezly: nodes(K).map((n, i) => G.przebicie.n0[i] - n) };
       S.cam(K[1].x, y0, 0.4);`
};
// Valkyrie 15 000 j/s, 260 j. materiału: 70 j. obok linii Mjolnira; działo 3000 j. przed fregatą.
SCENES['galeria-przebicie-valkyrie'] = {
  opis: 'Mechanika 18-B: Valkyrie (pełne obrażenia, 260 j. materiału, hamowanie 0,35) w kolumnę 70 j. obok dziury Mjolnira — na wylot przez fregatę i niszczyciel, grzęźnie w pancerniku (wybuch w kadłubie); 20 kl. po strzale, zoom 0,4',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       ${MECH_DIAG}
       await clear();
       const K = G.K; const y0 = K[1].y + 70;
       const g = { ...gun(K[0].x - 3000, y0), modifiers: {} };
       S.cam(K[1].x, y0, 0.4);
       H.reseed(0x6a18b2);
       const n0 = nodes(K); const s0 = wfx(); const d0 = dmg();
       fire(g, 'special_valkyrie_railgun', { x: K[2].x + 3000, y: y0 }, 'galeria:przebicie-valkyrie');
       await H.step(20);
       const s1 = wfx();
       window.__harnessDiag = { wezly: nodes(K).map((n, i) => n0[i] - n), wyjscia: s1.exits - s0.exits,
         zakleszczenia: s1.stuck - s0.stuck, rzazEfekty: s1.kerfs - s0.kerfs, wejscia: s1.impacts - s0.impacts, mapaRan: dmgDiff(d0, dmg()) };
       calm(); S.cam(K[1].x, y0, 0.4);`
};
// Vulcan pod kątem ~5° do górnej burty (linia nad kolcami rufy, trafienie w krawędź pancerza
// ~165 j. nad osią): kąt od normalnej ~85° > 65° — rykoszetuje ~60% trafień w gładką burtę
// (hash numeru pocisku), reszta trafia.
SCENES['galeria-rykoszet'] = {
  opis: 'Mechanika 18-B: Vulcan pod płaskim kątem (~5°) w górną burtę pancernika — rykoszety z hasha numeru pocisku (obrażenia × 0,3, smugowce odbite), 30 strz. co 3 kl., zoom 0,9',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       ${MECH_DIAG}
       await clear();
       const T = G.T; const a = 5 * Math.PI / 180; const ax = T.x + 150, ay = T.y - 165;
       const g = gun(ax - 1600 * Math.cos(a), ay - 1600 * Math.sin(a));
       S.cam(T.x - 150, T.y - 200, 0.9);
       H.reseed(0x6a18b3);
       const s0 = wfx(); const d0 = dmg();
       for (let k = 0; k < 30; k++) { fire(g, 'vulcan_minigun', { x: ax, y: ay }, 'galeria:rykoszet'); await H.step(k < 29 ? 3 : 4); }
       const s1 = wfx();
       window.__harnessDiag = { rykoszety: s1.ricochets - s0.ricochets, trafienia: s1.impacts - s0.impacts, mapaRan: dmgDiff(d0, dmg()) };
       calm(); S.cam(T.x - 150, T.y - 200, 0.9);`
};
SCENES['galeria-seria'] = {
  opis: 'Mechanika 18-B: seria 8 pocisków armaty (pełne obrażenia) w jedno miejsce górnej burty pancernika — kratery narastają, płonące wyrwy; tuż po ostatnim trafieniu, zoom 0,9',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       ${MECH_DIAG}
       await clear();
       const T = G.T; const g = { ...gun(T.x - 200, T.y - 1400), modifiers: {} };
       S.cam(T.x - 200, T.y - 150, 0.9);
       H.reseed(0x6a18b4);
       const n0 = nodes([T]);
       for (let k = 0; k < 8; k++) { fire(g, 'armata_mk1', { x: T.x - 200, y: T.y - 80 }, 'galeria:seria'); await H.step(12); }
       await H.step(26);
       window.__harnessDiag = { wezly: n0[0] - nodes([T])[0] };
       calm(); S.cam(T.x - 200, T.y - 150, 0.9);`
};
SCENES['galeria-seria-po'] = {
  opis: 'Mechanika 18-B: ten sam kadłub 2,5 s po serii — kratery zostają, wyrwy dopalają się (stygnięcie ran na mapie — 18-C), zoom 0,9',
  hud: false, warm: 2,
  js: `const T = window.__galeria.T; await H.step(150); T.hp = T.maxHp; S.cam(T.x - 200, T.y - 150, 0.9);`
};
SCENES['galeria-ladowanie'] = {
  opis: 'Mechanika 18-B: Mjolnir na dwóch zaczepach special Atlasa — klawisz 2 (naciśnięcie), wieżyczki dochodzą do kursora, ładowanie 3 s na postoju (receptura ładowania); 60 kl. po starcie ładowania, zoom 0,6',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       await clear();
       DevScene.mountSpecial('siege_railgun', 2);
       S.cam(ship.pos.x - 250, ship.pos.y, 0.6);
       document.getElementById('c')?.dispatchEvent(new MouseEvent('mousemove', { clientX: 1900, clientY: 540, bubbles: true }));
       H.reseed(0x6a18b5);
       await H.step(2);
       DevScene.fireSpecial();
       let k = 0; for (; k < 180 && !DevScene.specialCharge().some((c) => c.charge >= 0); k++) await H.step(1);
       await H.step(60);
       window.__harnessDiag = { klatekDoStartu: k, ladowanie: DevScene.specialCharge() };
       S.cam(ship.pos.x - 250, ship.pos.y, 0.6);`
};
SCENES['galeria-ladowanie-strzal'] = {
  opis: 'Mechanika 18-B: ten sam Mjolnir po naładowaniu (3 s) — strzał, 3 kl. po wystrzale, zoom 0,35',
  hud: false, warm: 2,
  js: `let k = 0; for (; k < 400 && !DevScene.specialCharge().some((c) => c.cd > 0); k++) await H.step(1);
       await H.step(3);
       window.__harnessDiag = { klatekDoStrzalu: k, ladowanie: DevScene.specialCharge() };
       S.cam(ship.pos.x, ship.pos.y, 0.35);`
};
const GALERIA_MECHANIKA = ['galeria-strzelnica', 'galeria-przebicie', 'galeria-przebicie-po', 'galeria-przebicie-valkyrie',
  'galeria-rykoszet', 'galeria-seria', 'galeria-seria-po', 'galeria-ladowanie', 'galeria-ladowanie-strzal'];

// ── Kratery (zadanie 25c): rana z mapy ran obok prawdziwej dziury w belkach ────────────────────
// Cztery świeże pancerniki (kadłub Iron Skull) burtą do działa, bez AI i tarcz, HP 1e6 (sufit
// strukturalny nie zabija) — 2600 j. na południe od strzelnicy; broń z PEŁNYMI obrażeniami (krater
// jak w walce), działo 1050 j. nad górną burtą, celuje w środek kadłuba. Ujęcia: 0,6 s po ostatnim
// strzale (rana żarzy się) i 6 s po (rana zimna: osmalenie, lej, dziura w geometrii belek).
// Na końcu sesji `galeria` — wcześniejsze ujęcia bez zmian klatek. Diagnostyka: zabite i odcięte
// węzły celu, nowe wraki (odłamy), stemple mapy ran.
// [nazwa, broń, strzałów, odstęp (klatki 60 Hz), rozstaw luf w x (salwa Yamato: 3 lufy)]
const GALERIA_KRATERY = [
  ['yamato', 'special_yamato_cannon', 3, 5, 14],
  ['mjolnir', 'siege_railgun', 1, 1, 0],
  ['goliath', 'special_goliath_autocannon', 6, 19, 0],
  ['armata', 'armata_mk1', 3, 18, 0]
];
SCENES['galeria-kratery'] = {
  opis: 'Bez zrzutu: cztery świeże pancerniki burtą do działa (cele kraterów 25c), 5200 j. na południe od celu galerii',
  capture: false, warm: 2,
  js: `const T = window.__galeria.T; const y0 = T.y + 5200;
       const put = (dx) => {
         const r = spawnCallInShip('pirate_battleship', { mode: 'friendly', spawnPos: { x: T.x + dx, y: y0 } });
         const e = Array.isArray(r) ? r[0] : r;
         e.ai = null; e.hp = e.maxHp = 1e6; e.angle = 0; e.vx = 0; e.vy = 0;
         if (e.shield) { e.shield.val = 0; e.shield.max = 0; }
         return e;
       };
       window.__galeria.KR = ${JSON.stringify(GALERIA_KRATERY.map((_, i) => (i - 1.5) * 1500))}.map(put);
       S.cam(T.x, y0, 0.3);
       for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
       await H.step(2);`
};
for (const [i, [name, id, shots, gap, pitch]] of GALERIA_KRATERY.entries()) {
  SCENES[`galeria-krater-${name}`] = {
    opis: `Kratery 25c: ${id} (pełne obrażenia, ${shots} strz.) w burtę pancernika — rana z mapy obok prawdziwej dziury, 0,6 s po ostatnim strzale, zoom 1,3`,
    hud: false, warm: 2,
    js: `${GALERIA_POMOC}
         ${MECH_DIAG}
         await clear();
         const e = G.KR[${i}];
         S.cam(e.x, e.y - 90, 1.3);
         H.reseed(${0x6a25c0 + i});
         const n0 = e.beamHull.body.activeNodes; const w0 = window.wrecks.length; const d0 = dmg();
         for (let k = 0; k < ${shots}; k++) {
           const g = { ...gun(e.x + (k - ${(shots - 1) / 2}) * ${pitch}, e.y - 1050), modifiers: {} };
           fire(g, '${id}', { x: e.x + (k - ${(shots - 1) / 2}) * ${pitch}, y: e.y }, 'galeria:krater-${name}');
           await H.step(k < ${shots - 1} ? ${gap} : 36);
         }
         window.__galeria['krater-${name}'] = { n0, w0 };
         window.__harnessDiag = { wezly: n0 - (e.beamHull ? e.beamHull.body.activeNodes : 0), wraki: window.wrecks.length - w0, mapaRan: dmgDiff(d0, dmg()) };
         calm(); S.cam(e.x, e.y - 90, 1.3);`
  };
  SCENES[`galeria-krater-${name}-zimna`] = {
    opis: `Kratery 25c: ${id} — ta sama rana 6 s po ostatnim strzale (zimna: osmalenie, lej, dziura w belkach), zoom 1,3`,
    hud: false, warm: 2,
    js: `const G = window.__galeria; const e = G.KR[${i}]; const d = G['krater-${name}'];
         await H.step(324);
         window.__harnessDiag = { wezly: d.n0 - (e.beamHull ? e.beamHull.body.activeNodes : 0), wraki: window.wrecks.length - d.w0 };
         S.cam(e.x, e.y - 90, 1.3);`
  };
}
// Rozdarcia po zderzeniu (2026-09-29): taran — pancernik pchany dziobem w burtę drugiego (obróconego o 90°),
// 8200 j. na południe od celu galerii. Rozdarcia: stemple mapy ran z haka HullBodies.onNodeLost (węzły
// zniszczone poza bronią) i poszarpany brzeg dziur skóry (rozdarcie narożników). Ujęcia: 0,6 s po końcu
// pchania i 6 s później (zimne). Diagnostyka: zabite węzły obu kadłubów, stemple rozdarć.
SCENES['galeria-taran'] = {
  opis: 'Rozdarcia 2026-09-29: taran 420 j/s — pancernik dziobem w burtę drugiego, 0,6 s po końcu pchania (zgniot, dziury z poszarpanym, osmalonym brzegiem), zoom 1,1',
  hud: false, warm: 2,
  js: `const G = window.__galeria; const y1 = G.T.y + 8200;
       const put = (dx, angle) => {
         const r = spawnCallInShip('pirate_battleship', { mode: 'friendly', spawnPos: { x: G.T.x + dx, y: y1 } });
         const e = Array.isArray(r) ? r[0] : r;
         e.ai = null; e.hp = e.maxHp = 1e6; e.angle = angle; e.vx = 0; e.vy = 0; e.angVel = 0;
         if (e.shield) { e.shield.val = 0; e.shield.max = 0; }
         return e;
       };
       const B = put(0, Math.PI / 2); const A = put(-1300, 0);
       S.cam(B.x - 200, y1, 0.45);
       for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
       await H.step(2);
       H.reseed(0x6a29a0);
       const nA = A.beamHull.body.activeNodes, nB = B.beamHull.body.activeNodes;
       const t0 = { ...window.HullDamageMap.stats };
       const push = () => { A.vx = 420; A.vy = 0; A.angle = 0; A.angVel = 0; };
       let k = 0; for (; k < 400 && !HullBodies.hasContact(A, B); k++) { push(); await H.step(1); }
       for (let j = 0; j < 24; j++) { push(); await H.step(1); }
       await H.step(36);
       const t1 = window.HullDamageMap.stats;
       G.taran = { A, B, nA, nB };
       window.__harnessDiag = { klatekDoStyku: k, wezlyA: nA - A.beamHull.body.activeNodes, wezlyB: nB - B.beamHull.body.activeNodes,
         rozdarcia: t1.tearStamps - t0.tearStamps, polaczone: t1.tearMerged - t0.tearMerged, limit: t1.tearCapped - t0.tearCapped };
       camera.shakeMag = 0; camera.shakeTime = 0;
       S.cam(B.x - 260, y1, 1.1);`
};
SCENES['galeria-taran-zimna'] = {
  opis: 'Rozdarcia 2026-09-29: ten sam taran 6 s później (zimne rozdarcia: osmalenie, ciemny poszarpany brzeg), zoom 1,1',
  hud: false, warm: 2,
  js: `const G = window.__galeria; const { A, B, nA, nB } = G.taran;
       await H.step(324);
       window.__harnessDiag = { wezlyA: nA - A.beamHull.body.activeNodes, wezlyB: nB - B.beamHull.body.activeNodes };
       camera.shakeMag = 0; camera.shakeTime = 0;
       S.cam(B.x - 260, B.y, 1.1);`
};
// Rzaz Hexlance'a z pędem (2026-09-29): świeży pancernik w poprzek toru, 3000 j. przed Atlasem, środek 260 j. obok
// linii strzału — rzaz odcina koniec kadłuba. Ujęcia 0,4 s i 2 s po trafieniu: odłamki i odcięta część lecą
// wzdłuż toru (dawniej wisiały w miejscu). Diagnostyka: prędkość celu i nowych wraków.
SCENES['galeria-hexlance-rozpad'] = {
  opis: 'Rzaz Hexlance z pędem: pancernik w poprzek toru, ~0,4 s po trafieniu — odłamki i odcięta część lecą wzdłuż toru, zoom 0,45',
  hud: false, warm: 2,
  js: `${GALERIA_POMOC}
       await clear();
       const r = spawnCallInShip('pirate_battleship', { mode: 'friendly', spawnPos: { x: ship.pos.x + 3000, y: ship.pos.y - 260 } });
       const e = Array.isArray(r) ? r[0] : r;
       e.ai = null; e.hp = e.maxHp = 1e6; e.angle = Math.PI / 2; e.vx = 0; e.vy = 0; e.angVel = 0;
       if (e.shield) { e.shield.val = 0; e.shield.max = 0; }
       S.cam(e.x, e.y, 0.45);
       for (let i = 0; i < 400 && !S.hullsReady(); i++) await H.frames(2);
       await H.step(2);
       H.reseed(0x6a29b0);
       const w0 = window.wrecks.length; const n0 = e.beamHull.body.activeNodes;
       Superweapon.tryFireSuperweapon(ship);
       await H.step(80);
       Superweapon.tryFireSuperweapon(ship);
       let k = 0; for (; k < 120 && e.beamHull.body.activeNodes === n0; k++) await H.step(1);
       await H.step(24);
       G.hexRozpad = { e, w0, n0 };
       const nowe = window.wrecks.slice(w0);
       window.__harnessDiag = { klatekDoTrafienia: k, wezly: n0 - e.beamHull.body.activeNodes, cel: { vx: +e.vx.toFixed(1), vy: +e.vy.toFixed(1), w: +(e.angVel || 0).toFixed(3) },
         wraki: nowe.map((w) => ({ n: w.beamHull?.body?.activeNodes || 0, vx: +(w.vx || 0).toFixed(1), vy: +(w.vy || 0).toFixed(1) })) };
       calm(); S.cam(e.x, e.y, 0.45);`
};
SCENES['galeria-hexlance-rozpad-po'] = {
  opis: 'Rzaz Hexlance z pędem: ten sam cel 2 s później — odcięta część odpłynęła wzdłuż toru, zoom 0,45',
  hud: false, warm: 2,
  js: `const G = window.__galeria; const { e, w0 } = G.hexRozpad;
       await H.step(96);
       const nowe = window.wrecks.slice(w0);
       window.__harnessDiag = { cel: { x: +e.x.toFixed(0), y: +e.y.toFixed(0), vx: +e.vx.toFixed(1), vy: +e.vy.toFixed(1) },
         wraki: nowe.map((w) => ({ n: w.beamHull?.body?.activeNodes || 0, x: +w.x.toFixed(0), y: +w.y.toFixed(0), vx: +(w.vx || 0).toFixed(1), vy: +(w.vy || 0).toFixed(1) })) };
       camera.shakeMag = 0; camera.shakeTime = 0;
       S.cam(e.x, e.y, 0.45);`
};
const GALERIA_KRATERY_SCENY = ['galeria-kratery', ...GALERIA_KRATERY.flatMap(([name]) => [`galeria-krater-${name}`, `galeria-krater-${name}-zimna`]),
  'galeria-taran', 'galeria-taran-zimna', 'galeria-hexlance-rozpad', 'galeria-hexlance-rozpad-po'];

// Wydobycie skał (zadanie 21b): etapy z wydobycie-gra.mjs (skała testowa jak scena „Kopalnia”
// dema → lasery → piła → ładunek + detonacja → wiązka), po kolei w jednej sesji.
for (const [id, st] of Object.entries(MINING_STAGES)) {
  SCENES[`wydobycie-${id}`] = { opis: `Wydobycie — ${st.opis}`, hud: false, warm: 10, js: st.js };
}

// Sesje = jedno wczytanie strony; sceny w sesji idą po kolei (kolejność ma znaczenie).
const SESSIONS = [
  { id: 'menu', query: 'dev=1', start: null, scenes: ['menu'] },
  { id: 'ziemia', query: 'dev=1&haloTest=earth&haloAt=port', start: 'single', ring: 'earth', scenes: ['hud', 'ring-z02', 'ring-z1', 'k7-hala', 'planeta-cien', 'slonce'] },
  { id: 'ziemia-ring', query: 'dev=1&haloTest=earth&haloAt=port', start: 'single', ring: 'earth', scenes: ['ring-dach', 'ring-dach-z01', 'ring-habitat'] },
  { id: 'mars', query: 'dev=1&haloTest=mars&haloAt=port', start: 'single', ring: 'mars', scenes: ['mars-ring'] },
  { id: 'jowisz', query: 'dev=1&haloTest=jupiter&haloAt=port', start: 'single', ring: 'jupiter', scenes: ['jowisz-ring'] },
  { id: 'kosmos', query: 'dev=1', start: 'single', sprites: true, scenes: ['kalibracja', 'kalibracja-sprzatanie', 'bitwa', 'bitwa-blisko', 'wybuch', 'wraki', 'warp'] },
  // Zadanie 19: osobna sesja — nie przesuwa scen sesji „kosmos” (baza z tagu).
  { id: 'rakiety', query: 'dev=1', start: 'single', sprites: true, scenes: ['galeria-rakiet', 'galeria-rakiet-trafienie', 'galeria-rakiet-supernowa', 'galeria-rakiet-pozostalosc', 'galeria-rakiet-tarcza'] },
  { id: 'split', query: 'dev=1', start: 'split', sprites: true, scenes: ['split'] },
  { id: 'stacja', query: 'dev=1', start: 'single', scenes: ['stacja-przygotowanie', 'stacja-rozpad', 'stacja-odlamki', 'stacja-trojkaty', 'stacja-implozja', 'stacja-ciecie'] },
  // Zadanie 20: galeria faz wybuchu reaktora (osobna sesja — nie przesuwa scen innych sesji; baza z tagu).
  { id: 'reaktor', query: 'dev=1', start: 'single', scenes: ['reaktor-przygotowanie', 'reaktor-ladowanie', 'reaktor-blysk', 'reaktor-iskry', 'reaktor-gasnie', 'reaktor-eskorta', 'reaktor-lancuch', 'reaktor-pozne', 'reaktor-pozne-blisko', 'reaktor-duzy'] },
  { id: 'warp', query: 'dev=1', start: 'single', sprites: true, scenes: ['warp-ladowanie', 'warp-skok', 'warp-lot', 'warp-wyjscie', 'warp-po-wyjsciu', 'warp-zwiastun', 'warp-przylot', 'warp-odlot-ladowanie', 'warp-odlot'] },
  // Kop kamery przy warpie (zadanie 22-B): sekwencja klatek wokół skoku i wyjścia gracza.
  { id: 'warp-kop', query: 'dev=1', start: 'single', sprites: true,
    scenes: ['kop-ladowanie', 'kop-skok-005', 'kop-skok-012', 'kop-skok-025', 'kop-skok-05', 'kop-skok-1', 'kop-lot',
      'kop-wyjscie-003', 'kop-wyjscie-007', 'kop-wyjscie-02', 'kop-wyjscie-05', 'kop-wyjscie-1', 'kop-wyjscie-16'] },
  { id: 'warp-kop-wyl', query: 'dev=1', start: 'single', sprites: true,
    scenes: ['kopwyl-ladowanie', 'kopwyl-skok-012', 'kopwyl-skok-05', 'kopwyl-lot', 'kopwyl-wyjscie-007'] },
  // Galeria broni (zadanie 17): własna sesja — sceny bitwy w „kosmos” zostają bez zmian klatek.
  // Mechanika z dema (18-B) na końcu sesji: przebicia, rykoszety, seria, ładowanie.
  { id: 'galeria', query: 'dev=1', start: 'single', sprites: true,
    scenes: ['galeria-przygotowanie', 'galeria-broni', ...GALERIA_BRONI.map(([name]) => `galeria-${name}`), 'galeria-hexlance', ...GALERIA_MECHANIKA,
      ...GALERIA_KRATERY_SCENY] },
  // Zadanie 21: pas asteroid z dema WebGPU (osobna sesja — nie przesuwa scen pozostałych; bazy WebGL brak: stare pole
  // było wyłączone, porównanie ze zrzutami dema — asteroidy-demo.mjs).
  { id: 'pas', query: 'dev=1', start: 'single', belt: true, scenes: ['pas-pole', 'pas-noc', 'pas-burza', 'pas-olbrzym'] },
  // Zadanie 21b: wydobycie w polu (osobna sesja; bazy WebGL brak — porównanie ze sceną Kopalnia
  // dema: wydobycie-gra.mjs --demo).
  { id: 'wydobycie', query: 'dev=1', start: 'single', belt: true, scenes: Object.keys(MINING_STAGES).map((id) => `wydobycie-${id}`) },
  // Zadanie 25a: stacja piracka — pojawienie się i rozpad (osobna sesja na końcu; bazy WebGL brak).
  { id: 'piraci', query: 'dev=1', start: 'single', scenes: ['stacja-piracka', 'stacja-piracka-rozpad'] }
];

// Ostrzeżenia/błędy bez znaczenia dla portu (środowisko headless, zasoby spoza renderu).
const IGNORE = [/favicon\.ico/, /AudioSys/, /Unable to decode audio data/, /powerPreference option is currently ignored/,
  /\[vite\]/, /DevTools/, /GPU stall due to ReadPixels/];

function gitInfo() {
  const git = (...a) => { try { return execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim(); } catch { return null; } };
  return { commit: git('rev-parse', '--short', 'HEAD'), dirty: !!git('status', '--porcelain', '--untracked-files=no') };
}

// Dane startu sesji (zadanie 11): chwile startu i przestoje klatek przed scenami — wyniki.json → `sesje`.
const sessionInfos = [];

// Błędy i ostrzeżenia z dziennika konsoli od wczytania strony do pierwszej sceny sesji (zadanie 23) —
// wyniki.json → `sesje[].bledy` / `ostrzezenia`; podsumowanie liczy sesję z błędami startu jak scenę z błędami.
function captureSessionLogs(info, logs) {
  const all = logs.all().filter((l) => !IGNORE.some((re) => re.test(l)));
  info.bledy = logs.errors().filter((l) => !IGNORE.some((re) => re.test(l))).slice(0, 40);
  info.ostrzezenia = all.filter((l) => /^\[(warning|log:warning)\]/.test(l)).slice(0, 40);
}

async function runSession(session, backend, outDir, base) {
  const chrome = await startChrome({ width: W, height: H, extraArgs });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 180000) => evaluate(cdp, e, t);
  const results = [];
  const t0 = Date.now();
  const sessionInfo = { sesja: session.id, backend };
  sessionInfos.push(sessionInfo);
  try {
    const uuidStat = await prepareUuid(cdp);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `${session.start ? GRA_SWOBODNA : ''}window.__HARNESS_SEED__ = ${seed};\n${INJECT}` });
    await cdp.send('Page.navigate', { url: `${base}/index.html?${session.query}${QUERY_EXTRA}&renderer=${backend}` });
    // gpuReady: na WebGPU urządzenie powstaje w tle po Core3D.init() (na tagu pola nie ma — undefined).
    if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && (window.Core3D.gpuReady !== false || !!window.RenderWorkerHost) && window.ship && window.__harness)', 240000, 400)) throw new Error('gra nie wstała (Core3D/ship/urządzenie)');
    checkUuid(uuidStat);
    const rendererKind = await ev('(() => { const r = window.Core3D.renderer; return r?.isWebGPURenderer ? (r.backend?.isWebGPUBackend ? "webgpu" : "webgpu-webgl2") : "webgl"; })()');
    // Zadanie 11: przestoje (> 50 ms) w klatkach startu — tło menu od wczytania do gotowości, gra od kliknięcia
    // (wszystkie klatki i same klatki gry) — oraz chwile startu (prawdziwy czas od nawigacji, __harness.marks).
    const frameN = () => ev('window.__harness.frameLog?.n ?? 0');
    const statsFrom = (f0, onlyGame = false) => ev(`(() => { const H = window.__harness; if (!H.frameStats) return null;
      let k = ${f0}; if (${onlyGame}) { const L = H.frameLog; while (k < L.n && L.game[k % L.start.length] < 1) k++; }
      return H.frameStats(k); })()`);
    if (!session.start) {
      if (!await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready)', 240000, 400)) throw new Error('tło menu nie gotowe');
      sessionInfo.menu = await statsFrom(0);
    } else {
      const f0 = await frameN();
      if (session.start === 'single') await ev(`(() => { document.getElementById('btn-mode-single')?.click(); return true; })()`);
      else if (session.start === 'split') await ev(`(() => { window.DevScene.startSplit(); return true; })()`);
      if (!await waitFor(cdp, '(window.__frameId || 0) > 30', 300000, 400)) throw new Error('gra nie ruszyła (__frameId)');
      // Ring buduje się leniwie, gdy środek kadru jest bliżej planety niż 420 tys. j. — przy stojącym
      // czasie kamera nie dojedzie do statku sama (Mars, Jowisz; ring Ziemi piecze się już w menu).
      if (session.ring) await ev('(() => { window.__harness.scene.cam(window.ship.pos.x, window.ship.pos.y, 0.2); return true; })()');
      // tryb worker (RW-44): ring buduje worker — przygotowanie sceny przy statku (ringi w promieniu aktywacji, rozgrzewka)
      if (session.ring && await ev('!!window.RenderWorkerHost')) {
        if (!await ev('window.RenderWorkerHost.prepare(window.ship.pos.x, window.ship.pos.y, 240000)', 250000)) throw new Error(`ring ${session.ring} (worker) bez przygotowania`);
      } else if (session.ring && !await waitFor(cdp, `window.__harness.scene.ringReady('${session.ring}')`, 240000, 400)) throw new Error(`ring ${session.ring} bez map`);
      if (session.sprites && !await waitFor(cdp, 'window.DevScene.preloadHullSprites()', 120000, 250)) throw new Error('nie wczytano sprite’ów kadłubów');
      if (session.belt && !await waitFor(cdp, '!!(window.__asteroidBelt && window.__asteroidBelt.ready)', 180000, 400)) throw new Error('pas asteroid nie gotowy');
      sessionInfo.start = await statsFrom(f0);
      sessionInfo.startGra = await statsFrom(f0, true);
    }
    sessionInfo.czasy = await ev('({ ...(window.__harness.marks || {}) })');
    // Zadanie 23: błędy i ostrzeżenia STARTU sesji (od wczytania do pierwszej sceny — tło menu, ekran ładowania,
    // pierwsze klatki gry). Sceny czyszczą dziennik na swoim starcie (logs.clear), więc bez tego błąd pipeline'u
    // z pierwszej klatki gry ginął (zadanie 13: płomień SIDE z 12 buforami wierzchołków).
    captureSessionLogs(sessionInfo, logs);
    console.log(`  sesja ${session.id}: ${JSON.stringify(sessionInfo.czasy)}`
      + ` | przestoje ${['menu', 'start', 'startGra'].filter((k) => sessionInfo[k]).map((k) => `${k} ${sessionInfo[k].przestoje}/${sessionInfo[k].klatki} (maks ${sessionInfo[k].maksMs} ms${sessionInfo[k].pipeline ? `, pipeline'y sync ${sessionInfo[k].pipeline.sync}, budowy w klatkach ${sessionInfo[k].pipeline.budowy ?? '-'}` : ''})`).join(', ')}`
      + (sessionInfo.bledy.length ? ` | BŁĘDY STARTU (${sessionInfo.bledy.length}): ${sessionInfo.bledy.slice(0, 3).join(' ; ')}` : '')
      + (sessionInfo.ostrzezenia.length ? ` | ostrzeżenia startu: ${sessionInfo.ostrzezenia.length}` : ''));
    // Od tej chwili strona dostaje klatki tylko na żądanie (step/frames) — powtarzalna liczba klatek.
    if (!args['bez-hold']) await ev('window.__harness.hold(true)');
    for (const id of session.scenes) {
      const sc = SCENES[id];
      // sceny bez zrzutu (rozgrzewka) idą zawsze, gdy sesja jest w użyciu
      if (onlyScenes && !onlyScenes.has(id) && sc.capture !== false) continue;
      logs.clear();
      const ts = Date.now();
      const sceneFrame0 = await frameN();
      let error = null;
      try {
        // Ziarno na starcie sceny (skrót nazwy): spawny losują rozrzut, a wcześniejsze klatki
        // (ładowanie, czekanie na gotowość) zużywają losowania w zmiennej liczbie.
        const sceneSeed = [...id].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
        await ev(`(async () => { const S = window.__harness.scene, H = window.__harness; window.__harnessDiag = null; H.reseed(${sceneSeed});${args.losowania ? ` H.losowania.start(${args.losowania === 'efekty'});` : ''} S.hideHud(${!sc.hud});\n${sc.js}\n return true; })()`, 300000);
        await ev(`window.__harness.frames(${sc.warm || 30})`);
        await waitFor(cdp, 'window.__harness.scene.uploadsIdle()', 60000, 250);
        await ev('window.__harness.frames(10)');
      } catch (err) {
        error = String(err?.message || err).slice(0, 500);
      }
      if (sc.capture === false) { console.log(`  ${id.padEnd(14)} ${error ? 'BŁĄD ' + error : '(bez zrzutu)'}`); continue; }
      const png = join(outDir, `${id}.png`);
      // Tryb `?renderWorker=1` (RW-44): bariera „narysowano k” — zrzut dopiero, gdy na ekranie jest złożona klatka
      // workera z ostatnią opublikowaną stroną (inaczej pierwsza scena sesji łapała kanwę strony).
      try {
        await waitFor(cdp, '!window.RenderWorkerHost || window.RenderWorkerHost.ring.lastComposed >= window.RenderWorkerHost.lastPostedK', 60000, 100);
      } catch (err) {
        error = error || `worker: brak złożonej klatki (${String(err?.message || err).slice(0, 120)})`;
      }
      await screenshotPng(cdp, png);
      // --losowania (zadanie 23): kto wołał Math.random gry od startu sceny do zrzutu (plik:linia funkcja → liczba).
      let losowania = null;
      if (args.losowania) { try { losowania = await ev('window.__harness.losowania.stop()'); } catch { /* strona bez licznika */ } }
      // Przestoje w klatkach sceny do zrzutu (pierwsze użycie materiałów w kadrze — zadanie 11) i pipeline'y
      // utworzone w tych klatkach (`pipeline.sync` / `syncLista`: materiały bez rozgrzewki).
      let stalls = null;
      try { stalls = await statsFrom(sceneFrame0); } catch { /* strona bez dziennika klatek */ }
      let census = null;
      try { census = await ev('window.__harness.scene.census()'); } catch (err) { census = { error: String(err?.message || err) }; }
      // Warianty „jeden pass Core3D” (tło / planety / ortho / FG) — zadania portu sprawdzają swój pass,
      // zanim cała scena przestanie mieć zamienniki. Zawsze te same klatki (bez opcji wyłączenia),
      // bo liczba klatek wpływa na kolejne sceny sesji.
      if (sc.warstwy) {
        for (const [nazwa, layers] of PASS_VARIANTS) {
          await ev(`window.__harness.scene.isolate(${JSON.stringify(layers)})`);
          await ev('window.__harness.frames(3)');
          await screenshotPng(cdp, join(outDir, `${id}__${nazwa}.png`));
        }
        await ev('window.__harness.scene.isolate(null)');
        await ev('window.__harness.frames(3)');
      }
      // Warianty bez wybuchu reaktora (zadanie 16): wybuch (do zadania 20 kanwa `canvas.overlay3d` — własny
      // WebGLRenderer nad grą; od 20 siatki ReactorBlow:* w scenie Core3D) zalewa kadr rozpadu — `__3d` (cała klatka
      // Core3D) i `__fg-3d` (sama warstwa FG: bryły stacji, odłamki, kawałki, cień słońca na łapaczu FG) pokazują
      // materiały zadania. Ukrycie kanwy to tylko CSS (overlay dalej liczy), siatki Core3D — widoczność na czas zrzutu.
      // W `__fg-3d` także bez passów planet (perfToggles.planetPass): quad poświaty planet idzie poza kamerami passów,
      // więc izolacja warstw go nie zdejmuje (poświata = zadanie 05).
      if (sc.bezOverlay) {
        await ev(`(() => { for (const c of document.querySelectorAll('canvas.overlay3d')) c.style.visibility = 'hidden'; window.__harness.scene.hideNamed(${JSON.stringify(REAKTOR_SIATKI)}); return true; })()`);
        await ev('window.__harness.frames(3)');
        await screenshotPng(cdp, join(outDir, `${id}__3d.png`));
        await ev('window.__harness.scene.isolate([2])');
        await ev('(() => { window.Core3D.setPerfToggles({ planetPass: false }); return true; })()');
        await ev('window.__harness.frames(3)');
        await screenshotPng(cdp, join(outDir, `${id}__fg-3d.png`));
        await ev('(() => { window.Core3D.setPerfToggles({ planetPass: true }); return true; })()');
        await ev('window.__harness.scene.isolate(null)');
        await ev(`(() => { for (const c of document.querySelectorAll('canvas.overlay3d')) c.style.visibility = ''; window.__harness.scene.hideNamed(null); return true; })()`);
        await ev('window.__harness.frames(3)');
      }
      // Zadanie 20: sam wybuch reaktora na czarnym tle (`__reaktor`) — sesja „reaktor” zawsze, `wybuch` i
      // `stacja-rozpad` z opcją --reaktor. Tag (WebGL): kanwa overlaya (składana `screen`) nad czarnym tłem
      // #game-root, kanwy gry (#c, warstwa 3D) ukryte. Core3D: tylko siatki wybuchu i czarna NIEPRZEZROCZYSTA płyta
      // pod nimi (warstwa 0 — bez niej kanwa premultiplied pokazuje blask addytywny ~2× jaśniej), kanwa 2D ukryta.
      if (sc.reaktorSam || (sc.reaktorOpcja && args.reaktor)) {
        await ev(`(async () => {
          const root = document.getElementById('game-root');
          window.__harnessRootBg = root.style.background;
          root.style.background = '#000';
          document.getElementById('c').style.visibility = 'hidden';
          if (document.querySelector('canvas.overlay3d')) { document.getElementById('webgl-layer').style.visibility = 'hidden'; return 'overlay'; }
          let plate = window.__harnessCzern;
          if (!plate) {
            const rs = performance.getEntriesByType('resource').map((e) => e.name); const url = rs.find((n) => /\\/three\\.js(\\?|$)|three\\.module\\.js/.test(n)) || rs.find((n) => /three[._]webgpu\\.js(\\?|$)/.test(n));
            const T = window.THREE || await import(url);
            plate = new T.Mesh(new T.PlaneGeometry(4000000, 4000000), new T.MeshBasicMaterial({ color: 0x000000 }));
            plate.name = 'harness-czern'; plate.renderOrder = -1000; plate.layers.set(0); plate.frustumCulled = false;
            window.__harnessCzern = plate;
          }
          plate.position.set(window.camera.x, -window.camera.y, -900);
          window.Core3D.scene.add(plate); plate.updateMatrixWorld(true);
          window.__harness.scene.onlyNamed(${JSON.stringify([...REAKTOR_SIATKI, 'harness-czern'])});
          return 'core3d'; })()`);
        await ev('window.__harness.frames(3)');
        await screenshotPng(cdp, join(outDir, `${id}__reaktor.png`));
        await ev(`(() => {
          window.__harness.scene.onlyNamed(null);
          window.__harnessCzern?.parent?.remove(window.__harnessCzern);
          document.getElementById('game-root').style.background = window.__harnessRootBg || '';
          document.getElementById('c').style.visibility = '';
          document.getElementById('webgl-layer').style.visibility = '';
          return true; })()`);
        await ev('window.__harness.frames(3)');
      }
      // --teren-ringu (zadanie 07): wariant `__teren` — tylko siatka terenu ringu Ziemi (reszta sceny
      // Core3D ukryta), w worktree z tagu tak samo; dodatkowe klatki przesuwają kolejne sceny sesji,
      // więc porównuj tylko z przebiegiem z tą samą opcją.
      if (args['teren-ringu'] && TEREN_RINGU_SCENES.has(id)) {
        const n = await ev(`window.__harness.scene.onlyNamed(['HaloTerrain'])`);
        await ev('window.__harness.frames(3)');
        await screenshotPng(cdp, join(outDir, `${id}__teren.png`));
        await ev('window.__harness.scene.onlyNamed(null)');
        await ev('window.__harness.frames(3)');
        if (!n) console.log(`  ${id}: brak siatki HaloTerrain w scenie`);
      }
      // --czesci-ringu (zadanie 08): wybrane części ringu, cała klatka i (sceny z warstwami) tło / FG osobno.
      if (CZESCI_RINGU && TEREN_RINGU_SCENES.has(id)) {
        const n = await ev(`window.__harness.scene.onlyNamed(${JSON.stringify(CZESCI_RINGU)})`);
        await ev('window.__harness.frames(3)');
        await screenshotPng(cdp, join(outDir, `${id}__ring.png`));
        if (sc.warstwy) {
          for (const [nazwa, layers] of [['tlo', [1]], ['fg', [2]]]) {
            await ev(`window.__harness.scene.isolate(${JSON.stringify(layers)})`);
            await ev('window.__harness.frames(3)');
            await screenshotPng(cdp, join(outDir, `${id}__ring-${nazwa}.png`));
          }
          await ev('window.__harness.scene.isolate(null)');
        }
        await ev('window.__harness.scene.onlyNamed(null)');
        await ev('window.__harness.frames(3)');
        if (!n) console.log(`  ${id}: brak części ringu ${CZESCI_RINGU.join(', ')} w scenie`);
      }
      let perf = null; let hdr = null; let state = null;
      try { perf = await ev('window.__harness.scene.perf(60)'); } catch (err) { perf = { error: String(err?.message || err) }; }
      try { hdr = await ev('window.__harness.scene.hdr(3)'); } catch (err) { hdr = { error: String(err?.message || err) }; }
      try {
        state = await ev(`(() => ({ t: +window.__harness.clock.t.toFixed(3), kroki: window.__harness.clock.steppedFrames,
          npc: (window.npcs || []).filter((n) => !n.dead).length, wraki: (window.wrecks || []).length, pociski: (window.bullets || []).length,
          kamera: [Math.round(window.camera.x), Math.round(window.camera.y), +window.camera.zoom.toFixed(4), window.camera.mode],
          hud: getComputedStyle(document.getElementById('cockpit-ui-host') || document.body).opacity,
          diag: window.__harnessDiag || null,
          kadluby: window.__harness.scene.hullsReady(), bezKadluba: (window.npcs || []).filter((n) => !n.dead && !n.fighter && !n.beamHull).length,
          suma: +((window.npcs || []).reduce((a, n) => a + (n.dead ? 0 : n.x + n.y), 0) % 100000).toFixed(4) }))()`);
      } catch { /* */ }
      const all = logs.all().filter((l) => !IGNORE.some((re) => re.test(l)));
      const errors = logs.errors().filter((l) => !IGNORE.some((re) => re.test(l)));
      const warnings = all.filter((l) => /^\[(warning|log:warning)\]/.test(l));
      const row = { scena: id, opis: sc.opis, sesja: session.id, backend, renderer: rendererKind, png: png.replace(repo + '\\', '').split('\\').join('/'),
        sekundy: +((Date.now() - ts) / 1000).toFixed(1), blad: error, perf, hdr, stan: state, spis: census, przestoje: stalls, bledy: errors, ostrzezenia: warnings, ...(losowania ? { losowania } : {}) };
      results.push(row);
      const tag = error || errors.length ? 'BŁĄD' : 'ok';
      console.log(`  ${id.padEnd(14)} ${tag.padEnd(5)} ${rendererKind} | ${perf?.drawCalls ?? '?'} dc, ${perf?.coreRenderMs ?? '?'} ms CPU, GPU ${perf?.gpuMs ?? '?'} ms | HDR max ${hdr?.max ?? '?'} >0,9 ${hdr?.overFraction ?? '?'} NaN ${hdr?.nanOrInf ?? '?'}${stalls ? ` | przestoje ${stalls.przestoje}/${stalls.klatki} (maks ${stalls.maksMs} ms${stalls.pipeline?.sync ? `, pipeline'y sync ${stalls.pipeline.sync}` : ''}${stalls.pipeline?.budowy ? `, budowy ${stalls.pipeline.budowy}` : ''})` : ''}${error ? ' | ' + error : ''}${errors.length ? ' | ' + errors.slice(0, 3).join(' ; ') : ''}`);
    }
  } catch (err) {
    console.log(`  sesja ${session.id}: BŁĄD ${err.message}`);
    // Start sesji padł przed pierwszą sceną — jego dziennik też do `sesje` (zadanie 23).
    if (!sessionInfo.bledy) captureSessionLogs(sessionInfo, logs);
    results.push({ sesja: session.id, backend, blad: String(err.message), bledy: logs.errors().filter((l) => !IGNORE.some((re) => re.test(l))).slice(0, 20) });
  } finally {
    await chrome.close();
  }
  console.log(`  (sesja ${session.id}: ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  return results;
}

// Bitwa w czasie rzeczywistym: PerfHUD (klatka, fizyka, rysowanie) + Core3D (CPU renderu, GPU, draw calle).
async function runPerf(backend, outDir, base) {
  const chrome = await startChrome({ width: W, height: H, extraArgs });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (e, t = 180000) => evaluate(cdp, e, t);
  try {
    const uuidStat = await prepareUuid(cdp);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `${GRA_SWOBODNA}window.__HARNESS_SEED__ = ${seed};\n${INJECT}` });
    await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1&renderer=${backend}` });
    if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && (window.Core3D.gpuReady !== false || !!window.RenderWorkerHost) && window.ship && window.__harness)', 240000, 400)) throw new Error('gra nie wstała');
    checkUuid(uuidStat);
    await ev(`(() => { document.getElementById('btn-mode-single')?.click(); return true; })()`);
    if (!await waitFor(cdp, '(window.__frameId || 0) > 30', 300000, 400)) throw new Error('gra nie ruszyła');
    await ev(`(async () => { const m = await import('/src/ui/perfHud.js'); window.__PH = m.PerfHUD; if (!m.PerfHUD.visible) m.PerfHUD.toggle(); return true; })()`);
    const spawned = await ev(`(async () => { const S = window.__harness.scene, H = window.__harness; S.hideHud(true);
      DevScene.teleport(${DEEP.x}, ${DEEP.y}, 0);
      const s = ship; let n = 0; const put = (k, mode, x, y, a) => { const r = spawnCallInShip(k, { mode, spawnPos: { x: s.pos.x + x, y: s.pos.y + y }, spawnAngle: a }); n += Array.isArray(r) ? r.length : (r ? 1 : 0); };
      // ${PERF_SIDE} okrętów na stronę: 17% pancerników, reszta niszczyciele (jak profil-bitwy.mjs)
      const side = ${PERF_SIDE}, nb = Math.max(1, Math.round(side * 0.17)), nd = side - nb;
      for (let i = 0; i < nd; i++) put('destroyer', 'pirate', 6000 + (i % 3) * 900, -((nd / 3) * 700) + Math.floor(i / 3) * 1400, Math.PI);
      for (let i = 0; i < nb; i++) put('pirate_battleship', 'pirate', 9000, -(nb * 1300) + i * 2600, Math.PI);
      for (let i = 0; i < nd; i++) put('destroyer', 'friendly', 800 - (i % 3) * 900, -((nd / 3) * 700) + Math.floor(i / 3) * 1400, 0);
      for (let i = 0; i < nb; i++) put('battleship', 'friendly', -2600, -(nb * 1300) + i * 2600, 0);
      S.cam(s.pos.x + 3500, s.pos.y, 0.12);
      for (let i = 0; i < 900 && !S.hullsReady(); i++) await H.frames(2);
      H.clock.mode = 'real';
      return n; })()`, 300000);
    await sleep(6000);
    const samples = [];
    for (let i = 0; i < 12; i++) {
      await sleep(1000);
      samples.push(await ev(`(() => { const d = window.__PH?.display || {}; const C = window.Core3D; const r = window.__rendererInfo || {};
        return { fps: d.fps, klatka: d.frameMs, p95: d.frameP95, fizyka: d.physicsTime, rysowanie: d.drawTime, uHex: d.render3dHexUpdateTime,
          coreRender: d.render3dCoreRenderTime, coreRenderTotal: C.lastFramePerf?.renderTotalMs, gpu: C.gpuFrameMs, drawCalls: r.calls, trojkaty: r.triangles,
          fxMs: C.fxStats?.cpuMs, gpuCompute: C.gpuComputeMs,
          rakiety: window.rocketSystem3D?.activeRockets, rakietyFxMs: window.__rocketFx?.stats?.cpuMs, dym: window.__rocketFx?.smoke?.highWater,
          npc: (window.npcs || []).filter((n) => !n.dead).length, pociski: (window.bullets || []).length, wraki: (window.wrecks || []).length,
          // Mapa ran (zadanie 18-C): zajęte sloty, wątki kernela w klatce, stemple od startu.
          ranySloty: window.HullDamageMap ? window.HullDamageMap.stats.slotsL + window.HullDamageMap.stats.slotsM + window.HullDamageMap.stats.slotsS : null,
          ranyWatki: window.HullDamageMap?.stats.threads ?? null, ranyStemple: window.HullDamageMap?.stats.stamps ?? null }; })()`));
    }
    const med = (k) => { const v = samples.map((s) => Number(s[k])).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? +v[Math.floor(v.length / 2)].toFixed(3) : null; };
    const summary = Object.fromEntries(['fps', 'klatka', 'p95', 'fizyka', 'rysowanie', 'uHex', 'coreRender', 'coreRenderTotal', 'gpu', 'fxMs', 'gpuCompute', 'drawCalls', 'trojkaty', 'rakiety', 'rakietyFxMs', 'dym', 'npc', 'pociski', 'wraki', 'ranySloty', 'ranyWatki', 'ranyStemple'].map((k) => [k, med(k)]));
    const res = { backend, spawned, mediana: summary, probki: samples, bledy: logs.errors().filter((l) => !IGNORE.some((re) => re.test(l))).slice(0, 20) };
    writeJson(join(outDir, 'wydajnosc.json'), res);
    console.log(`  wydajność ${backend}: ${JSON.stringify(summary)}`);
    return res;
  } finally {
    await chrome.close();
  }
}

// ── Przebieg ──────────────────────────────────────────────────────────────────
// --root: gra z innego drzewa (np. eksport `main` do pomiaru „przed” tym samym harnessem); sceny i skrypt
// strony z tego repo.
const serveRoot = args.root ? resolve(args.root) : repo;
async function startServer() {
  if (serveRoot === repo) return startVite(port);
  const { createServer } = await import('vite');
  const srv = await createServer({ root: serveRoot, logLevel: 'error', server: { port, strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
  await srv.listen();
  return { server: srv, base: `http://localhost:${srv.httpServer.address().port}` };
}
const { server, base } = await startServer();
const env = { when: new Date().toISOString(), ...(serveRoot === repo ? gitInfo() : { root: serveRoot, commit: args.commit || null }), rozmiar: `${W}x${H}`, seed, losowanieUuid: uuidMode, chrome: extraArgs };
console.log(`losowanie UUID three: ${uuidMode}${args.uuid ? '' : args.baza ? ' (jak baza)' : ' (domyślne)'}`);
const summary = {};
try {
  for (const backend of backends) {
    for (let rep = 1; rep <= repeats; rep++) {
      const outDir = repeats > 1 ? join(outRoot, backend, `p${rep}`) : join(outRoot, backend);
      mkdirSync(outDir, { recursive: true });
      console.log(`== ${backend}${repeats > 1 ? ` przebieg ${rep}/${repeats}` : ''} → ${outDir}`);
      const rows = [];
      sessionInfos.length = 0;
      for (const session of SESSIONS) {
        if (args['tylko-wydajnosc']) break;
        if (onlyScenes && !session.scenes.some((s) => onlyScenes.has(s))) continue;
        rows.push(...await runSession(session, backend, outDir, base));
      }
      writeJson(join(outDir, 'wyniki.json'), { ...env, backend, sceny: rows, sesje: [...sessionInfos] });
      summary[`${backend}${repeats > 1 ? `/p${rep}` : ''}`] = {
        outDir,
        bledy: rows.filter((r) => r.blad || r.bledy?.length).map((r) => r.scena || r.sesja),
        // Zadanie 23: sesje z błędami na starcie (przed pierwszą sceną).
        bledyStartu: sessionInfos.filter((s) => s.bledy?.length).map((s) => `${s.sesja} (${s.bledy.length})`)
      };
      const startErr = summary[`${backend}${repeats > 1 ? `/p${rep}` : ''}`].bledyStartu;
      if (startErr.length) console.log(`UWAGA: błędy na starcie sesji: ${startErr.join(', ')} — wyniki.json → sesje[].bledy`);
    }
    if (args.wydajnosc) await runPerf(backend, join(outRoot, backend), base);
  }
} finally {
  await server.close();
}

// Porównania: powtórzenia między sobą (szum) i z bazą.
if (repeats > 1) {
  for (const backend of backends) {
    const rep = compareDirs(join(outRoot, backend, 'p1'), join(outRoot, backend, 'p2'), join(outRoot, backend, 'szum-p1-p2'));
    console.log(`szum ${backend} p1↔p2: ${rep.md}`);
  }
}
if (args.baza) {
  const bazaDir = resolve(repo, args.baza);
  let bazaUuid = 'wspolne';
  try { bazaUuid = JSON.parse(readFileSync(join(bazaDir, 'wyniki.json'), 'utf8')).losowanieUuid || 'wspolne'; } catch { /* baza bez wyniki.json */ }
  if (bazaUuid !== uuidMode) console.log(`UWAGA: baza ma losowanie UUID „${bazaUuid}”, przebieg „${uuidMode}” — świat (planety, wraki, warp) inny, porównanie tylko orientacyjne`);
  for (const backend of backends) {
    const dir = repeats > 1 ? join(outRoot, backend, 'p1') : join(outRoot, backend);
    if (!existsSync(bazaDir)) { console.log(`brak bazy ${bazaDir}`); break; }
    const rep = compareDirs(bazaDir, dir, join(outRoot, backend, 'porownanie-z-baza'), { progi: join(repo, 'docs/webgpu/baseline.json') });
    console.log(`porównanie ${backend} z bazą: ${rep.md}`);
  }
}
writeFileSync(join(outRoot, 'podsumowanie.json'), JSON.stringify({ ...env, summary }, null, 2) + '\n');
console.log('gotowe:', outRoot);
process.exit(0);
