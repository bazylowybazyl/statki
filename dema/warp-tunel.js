// Demo WARPA „TUNEL” (2026-12-04) — motyw 2 z 2 do porównania nowego efektu skoku pod rzut izometryczny bez obrotu
// kadru: WIJĄCY SIĘ TUNEL (src/3d/warp/tunnelFx.js — obraz, src/3d/warp/tunnelPath.js — czyste funkcje). W próżni pełna
// niebiesko-czarna ściana zakrywa świat; przy planetach, gdzie skok i tak zwalnia (`warpFlybySlowdown` gry), ściana
// rzednie i przez okno widać prawdziwą planetę w prawdziwej skali (BEZ soczewki). Scena (Core3D, planety, Atlas
// z Blendera, fizyka skoku z warpDrive.js, kamera, trasy, panel) — dema/warp-iso/scena.js, wspólna z motywem 1
// („Kilwater”). Gry nie zmienia. Opis: docs/DEMO-WARP-TUNEL.md.
//
// Serwowanie: `npm run dev` → /dema/warp-tunel.html   ?trasa=nad|jowisz|proznia (domyślnie nad)   ?kurs=gora|prawo|dol|skos
//   ?naped=mk1|mk2|mk3   ?izo=0 (kamera z góry)   ?kadr=srodek   ?sciana=okna|pelna|pol   ?zakrety=plynie|przypiety|prosty
//   ?clean=1   ?test=1 (klatki tylko z __warpIso.runFrames — harness: scripts/webgpu/warp-tunel-demo.mjs)
import { startWarpIsoScene } from './warp-iso/scena.js';
import { TunnelFx } from '../src/3d/warp/tunnelFx.js';
import { tunnelWindowOpen, TUNNEL_WALL_MODES, TUNNEL_WIND_MODES } from '../src/3d/warp/tunnelPath.js';
import { warpFlybySlowdown, WARP_FLYBY_DEFAULTS } from '../src/game/warpDrive.js';

const params = new URLSearchParams(location.search);
if (TUNNEL_WALL_MODES.includes(params.get('sciana'))) TunnelFx.opts.wall = params.get('sciana');
if (TUNNEL_WIND_MODES.includes(params.get('zakrety'))) TunnelFx.opts.wind = params.get('zakrety');
window.TunnelFx = TunnelFx;

// ---------------------------------------------------------------------------------------------------------------------
// Okno: ta sama funkcja zwolnienia przy ciałach co fizyka skoku (gra / scena — `S.flyby` sceny), ciała zwolnienia sceny
// (`fr.flyBodies`: planety bez startu i celu), kadr kamery tej klatki.
const view = { cx: 0, cy: 0, hw: 1, hh: 1 };
const ship = { x: 0, y: 0, ux: 1, uy: 0, v: 0 };
const win = { open: 0, body: -1, depth: 0, inView: 0 };

// Pomiar: ile sekund (zegar sceny) ciało jest w kadrze w tym skoku — HUD i harness.
const meter = new Map();
function meterStep(fr, bodies) {
  const dt = Math.max(0, Math.min(0.1, Number(fr.dt) || 0));
  if (fr.jump?.mode === 'charge') meter.clear();
  if (!(dt > 0) || fr.jump?.mode === 'idle') return;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const dx = Math.max(0, Math.abs(b.x - view.cx) - view.hw);
    const dy = Math.max(0, Math.abs(b.y - view.cy) - view.hh);
    if (Math.sqrt(dx * dx + dy * dy) <= b.r) meter.set(b.id, (meter.get(b.id) || 0) + dt);
  }
}

let scene = null;
const effect = {
  init() { TunnelFx.init(); },
  setFrame(fr) {
    const bodies = fr.flyBodies || [];
    const zoom = Math.max(1e-9, fr.zoom);
    view.cx = fr.camX; view.cy = fr.camY;
    view.hw = fr.viewW * 0.5 / zoom;
    view.hh = fr.viewH * 0.5 / zoom / Math.max(0.2, Math.cos(fr.tilt || 0));
    ship.x = fr.x; ship.y = fr.y; ship.ux = fr.ux; ship.uy = fr.uy; ship.v = fr.speed;
    const flying = fr.jump && (fr.jump.mode === 'flight' || fr.jump.mode === 'exit');
    if (flying) tunnelWindowOpen(view, ship, bodies, bodies.length, warpFlybySlowdown, scene?.S?.flyby || WARP_FLYBY_DEFAULTS, TunnelFx.tune, win);
    else { win.open = 0; win.body = -1; win.inView = 0; }
    fr.window = win.open;
    meterStep(fr, bodies);
    TunnelFx.setFrame(fr);
  }
};

const WALL_LABEL = { okna: 'pełna z oknami', pelna: 'pełna bez okien', pol: 'półprzezroczysta' };
const WIND_LABEL = { plynie: 'wije się, statek płynie zakrętami', przypiety: 'wije się, statek prosto', prosty: 'prosty' };
const wallBtn = (key, label, small, kbd) => ({ label, small, kbd, on: () => TunnelFx.opts.wall === key, click: () => { TunnelFx.opts.wall = key; } });
const windBtn = (key, label, small, kbd) => ({ label, small, kbd, on: () => TunnelFx.opts.wind === key, click: () => { TunnelFx.opts.wind = key; } });

scene = await startWarpIsoScene({
  title: 'Warp „Tunel” · rzut izometryczny',
  hint: 'Kadr się nie obraca — statek leci w dowolną stronę ekranu. W próżni wijący się tunel zakrywa świat; przy planetach, gdzie skok zwalnia, ściana rzednie i widać prawdziwą planetę w prawdziwej skali. Skok leci w pętli.',
  panelTitle: 'WARP — TUNEL',
  panelSub: 'Motyw 2 z 2: tunel bez soczewki, okna przy planetach (src/3d/warp/tunnelFx.js, tunnelPath.js; scena dema/warp-iso/scena.js).',
  ariaLabel: 'Demo warpa: skok Atlasa w rzucie izometrycznym — wijący się tunel, który przy planetach rzednie',
  route: 'nad',
  effect,
  groups: [
    {
      title: 'Ściana tunelu', cols: 1, buttons: [
        wallBtn('okna', 'Pełna z oknami', 'w próżni zakrywa świat, przy planecie rzednie', 'O'),
        wallBtn('pelna', 'Pełna bez okien', 'świat schowany przez cały skok'),
        wallBtn('pol', 'Półprzezroczysta cały czas', 'świat prześwituje zawsze')
      ]
    },
    {
      title: 'Zakręty', cols: 1, buttons: [
        windBtn('plynie', 'Wije się, statek płynie zakrętami', 'obraz modelu odchyla się i przechyla; fizyka prosto', 'Z'),
        windBtn('przypiety', 'Wije się, statek prosto', 'tunel prostuje się przy statku'),
        windBtn('prosty', 'Prosty', 'bez zakrętów')
      ]
    }
  ],
  shipImage(fr, out) { TunnelFx.shipImageOut(fr, out); },
  hudLines(lines) {
    const st = TunnelFx.stats;
    const im = TunnelFx.shipImage;
    lines.push(`tunel      ${WALL_LABEL[TunnelFx.opts.wall]} · ${WIND_LABEL[TunnelFx.opts.wind]}${st.show ? '' : ' · (ukryty)'}`);
    const bodies = scene?.frameRecord?.flyBodies || [];
    const wb = win.body >= 0 ? bodies[win.body]?.label || bodies[win.body]?.id || '' : '';
    lines.push(`okno       ${(st.window * 100).toFixed(0)}%${wb ? ` · ${wb}${win.inView ? ' w kadrze' : ' tuż obok'}` : ''} · zakręty ${(st.wind * 100).toFixed(0)}% · statek ${(im.dl / Math.max(1, st.W) * 100).toFixed(0)}% W, przechył ${(im.bank * 57.3).toFixed(0)}°`);
    const parts = [];
    for (const [id, t] of meter) parts.push(`${id} ${t.toFixed(2)} s`);
    if (parts.length) lines.push(`w kadrze   ${parts.join(' · ')}`);
  }
});

// Klawisze tunelu (scena trzyma resztę: spacja, 1–4, J / M / P, K, F, Esc, T, H)
addEventListener('keydown', (e) => {
  if (e.repeat || (e.target && e.target.tagName === 'INPUT')) return;
  const k = e.key.toLowerCase();
  const cycle = (list, cur) => list[(list.indexOf(cur) + 1) % list.length];
  if (k === 'o') { TunnelFx.opts.wall = cycle(TUNNEL_WALL_MODES, TunnelFx.opts.wall); scene?.api?.syncPanel?.(); e.preventDefault(); }
  if (k === 'z') { TunnelFx.opts.wind = cycle(['plynie', 'przypiety', 'prosty'], TunnelFx.opts.wind); scene?.api?.syncPanel?.(); e.preventDefault(); }
});
if (scene && !scene.error) {
  scene.tunnel = {
    wall(mode) { if (TUNNEL_WALL_MODES.includes(mode)) TunnelFx.opts.wall = mode; scene.api.syncPanel(); return TunnelFx.opts.wall; },
    wind(mode) { if (TUNNEL_WIND_MODES.includes(mode)) TunnelFx.opts.wind = mode; scene.api.syncPanel(); return TunnelFx.opts.wind; },
    meter: () => Object.fromEntries(meter),
    window: () => ({ ...win })
  };
}
