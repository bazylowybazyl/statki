// Demo WARPA „KILWATER” (2026-12-04) — motyw 1 z 2 do porównania nowego efektu skoku pod rzut izometryczny bez obrotu
// kadru: KILWATER NA TAFLI (src/3d/warp/wakeFx.js — elipsy ładowania, fala kopu, V za rufą z refrakcją i lekką poświatą,
// spiętrzenie przed dziobem, wyjście „kilwater dogania statek”, strugi na trzech wysokościach) i SOCZEWKA OSIOWA świata
// (src/3d/warp/axialLens.js — tory ciał proste i równoległe do kursu, bez punktu zbiegu; obraz ciał przez hak BODY_IMAGE
// planet3d.assets.js). Scena (Core3D, planety, Atlas z Blendera, fizyka skoku z warpDrive.js, kamera, trasy, panel) —
// dema/warp-iso/scena.js, wspólna z drugim motywem. Gry nie zmienia.
//
// Serwowanie: `npm run dev` → /dema/warp-kilwater.html   ?trasa=jowisz|nad|proznia   ?kurs=gora|prawo|dol|skos
//   ?naped=mk1|mk2|mk3   ?tryb=hiper (hipercruise: ten sam kilwater w małej skali, bez soczewki)
//   ?izo=0 (kamera z góry)   ?soczewka=0   ?kadr=srodek   ?clean=1 (bez paneli)
//   ?test=1 (klatki tylko z __warpIso.runFrames — harness zrzutów: scripts/webgpu/warp-kilwater-demo.mjs)
import { startWarpIsoScene } from './warp-iso/scena.js';
import { WakeFx } from '../src/3d/warp/wakeFx.js';
import { AxialLens } from '../src/3d/warp/axialLens.js';

const lens = new AxialLens();
window.WakeFx = WakeFx;
window.AxialLens = lens;

const L = WakeFx.layers;
const layer = (key, label, small) => ({ label, small, on: () => L[key], click: () => { L[key] = !L[key]; } });

startWarpIsoScene({
  title: 'Warp „Kilwater” · rzut izometryczny',
  hint: 'Kadr się nie obraca — statek leci w dowolną stronę ekranu. Kilwater leży na płaszczyźnie gry, świat w soczewce osiowej: tory ciał proste, równoległe do kursu. Skok leci w pętli.',
  panelTitle: 'WARP — KILWATER NA TAFLI',
  panelSub: 'Motyw 1 z 2: kilwater + soczewka osiowa (src/3d/warp/wakeFx.js, axialLens.js; scena dema/warp-iso/scena.js).',
  effect: WakeFx,
  lens,
  lensSmall: 'osiowa: daleko mała, w trawersie duża',
  hyper: true,
  groups: [{
    title: 'Warstwy efektu', cols: 2, buttons: [
      layer('charge', 'Ładowanie', 'elipsy zbiegają się'),
      layer('kick', 'Kop', 'błysk i fala'),
      layer('flight', 'Kilwater', 'V za rufą w locie'),
      layer('bow', 'Spiętrzenie', 'przed dziobem'),
      layer('exit', 'Wyjście', 'kilwater dogania statek'),
      layer('streaks', 'Strugi', 'pod / na / nad'),
      layer('dist', 'Refrakcja', 'warstwa DIST'),
      layer('mist', 'Poświata', 'materia dla refrakcji')
    ]
  }],
  hudLines(lines) {
    const st = lens.stats;
    const e = WakeFx.stats.env;
    if (st.bodies) lines.push(`soczewka   ciała ${st.bodies} · ruchem ${st.move} · wynurzeniem ${st.fade}`);
    lines.push(`kilwater   ramiona ${e.arms.toFixed(2)} · wierzchołek ${e.apex.toFixed(1)} hl · kąt ${e.theta.toFixed(0)}° · strugi ${e.streaks.toFixed(2)}${WakeFx.stats.dist ? ' · DIST' : ''}`);
  }
});
