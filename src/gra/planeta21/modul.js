import { SimClock } from '../../game/simClock.js';
import { bazaLotu, KRES, ORBITA } from '../../game/planeta21/uklad.js';
import { kwaternionBazy, zastosujKadr } from '../kamera.js';
import { getOutermostBeltEdgeAu } from '../../data/asteroidTypes.js';
import { ZAPAS_KUL } from '../naped/kule.js';

export const PRZELACZNIK_PLANETY = {
  id: 'planeta21', nazwa: 'Planeta 21', krotko: 'planeta 21', tryb: 'przeladuj', domyslna: 'wyl',
  opis: 'Dodatkowa planeta na liście celów podróży. Na orbicie Shift + F obniża lot, Shift + R wznosi. Puść, by zawisnąć.',
  opcje: [{ wartosc: 'wyl', etykieta: 'Wyłączona' }, { wartosc: 'sol', etykieta: 'Start przy Ziemi' },
    { wartosc: 'orbita', etykieta: 'Start nad Planetą 21' },
    { wartosc: 'ring', etykieta: 'Terra Nova · ring 350 km nad Planetą 21' }]
};

// Oddzielnie od uklad.planets, żeby initPlanets3D nie utworzył drugiej kuli.
// Umieszczenie za ostatnią orbitą także dla małych skal układu.
export function dodajPlanete(uklad, R, tryb) {
  const d = Math.max(getOutermostBeltEdgeAu()*uklad.auInWorldUnits,
    ...uklad.planets.map(p => p.orbitRadius)) + R + 1200000;
  uklad.planeta21 = { id: 'planeta21', nazwa: 'Planeta 21', R, atm: ORBITA,
    x: uklad.SUN.x - 0.8*d, y: uklad.SUN.y - 0.6*d, tryb };
}

function obroc(m, v) {
  const x = v[0], y = v[1], z = v[2];
  v[0] = m[0]*x + m[3]*y + m[6]*z;
  v[1] = m[1]*x + m[4]*y + m[7]*z;
  v[2] = m[2]*x + m[5]*y + m[8]*z;
}

export function ustawKamerePlanety(c, k, kule, m, o, pozycja, u) {
  const x = pozycja[0] + u.X, y = pozycja[1] + u.Y, z = pozycja[2];
  const dx = x - k.x, dy = y + k.y;
  if (dx*dx + dy*dy + z*z >= (k.R + KRES)**2) return;
  bazaLotu(dx, dy, z, k.R, m);
  o[0] = c.cel[0] - x; o[1] = c.cel[1] - y; o[2] = c.cel[2] - z;
  obroc(m, o);
  obroc(m, c.przod); obroc(m, c.prawo); obroc(m, c.gora);
  kwaternionBazy(c, c.quaternion);
  c.cel[0] = x + o[0]; c.cel[1] = y + o[1]; c.cel[2] = z + o[2];
  c.position.x = c.cel[0] - c.przod[0]*c.odleglosc;
  c.position.y = c.cel[1] - c.przod[1]*c.odleglosc;
  c.position.z = c.cel[2] - c.przod[2]*c.odleglosc;
  zastosujKadr(c, null, kule);
}

export const modulPlanety = {
  nazwa: 'planeta21',
  async start(ctx) {
    const k = ctx.uklad.planeta21;
    if (!k) return;
    const { zbudujObraz } = await import('./obraz.js');
    const { F, Core3D, u } = ctx;
    const lokalnie = { x: k.x - u.X, y: -k.y - u.Y, R: k.R, minSkok: k.atm + ZAPAS_KUL.planeta };
    const obraz = await zbudujObraz(Core3D, k);
    await F.zdalna.rozkaz('planeta21', lokalnie, obraz.pole);
    if (k.tryb === 'orbita') {
      await F.ustawGracza(lokalnie.x + k.R + ORBITA + 6000, lokalnie.y, 0, Math.PI/2);
      ctx.kam.zoom = ctx.kam.zoomCel = ctx.okno.H / 3200;
    }
    const panel = document.createElement('div');
    panel.id = 'lot-planetarny';
    panel.hidden = true;
    document.body.appendChild(panel);
    ctx.lot21 = { k, obraz, panel, m: new Float64Array(9), o: [0,0,0], predkosc: [0,0], ostatnio: -Infinity };
  },
  poKamerze(ctx, t) {
    const a = ctx.lot21;
    // Także podczas dolotu. Oddanie sterów przez autopilota nie może
    // zmienić pionu kamery w jednej klatce.
    if (!a) return;
    const gracz = ctx.okr3d.obrazGracza();
    if (gracz) ustawKamerePlanety(t.cam, a.k, ctx.kule, a.m, a.o, gracz.rama.pos, ctx.u);
  },
  przedRenderem(ctx, t) {
    const a = ctx.lot21;
    if (!a) return;
    // Osobny obraz globu nie przechodzi przez planet3d.assets. Do cienia
    // na orbicie potrzebujemy jego tarczy również wtedy, gdy jest za kamerą.
    if (a.k.tryb === 'ring') ctx.Core3D.pushShaftDiscWorld(a.k.x, a.k.y, a.k.R);
    a.obraz.ustaw(ctx.okr3d.kierunekSlonca, a.pomiar?.czas ?? SimClock.render, a.pomiar?.chmury ?? 1);
    if (t.teraz - a.ostatnio < 100) return;
    a.ostatnio = t.teraz;
    const s = ctx.fiz.atmosfera;
    a.panel.hidden = !s;
    if (!s) return;
    const nisko = s.h < 18000;
    const h = nisko ? s.nad : s.h;
    const wysokosc = h < 2000 ? Math.round(h) + ' m' : (h/1000).toFixed(1) + ' km';
    const stan = s.zapas < 5 ? 'Limit zniżania' : s.h > ORBITA ? 'Kosmos' : 'Atmosfera';
    a.panel.textContent = 'PLANETA 21   ·   ' + stan + '   ·   ' + wysokosc + (nisko ? ' nad gruntem' : ' n.p.m.') +
      '   ·   ' + (s.vz >= 0 ? '+' : '') + Math.round(s.vz) + ' m/s' +
      '\nR / F  wznoś / zniżaj     Shift  dopalacz     Alt  kamera';
  },
  hak(ctx) {
    return {
      stan: () => ctx.fiz.atmosfera ?? null,
      pomiar(opcje) { if (ctx.lot21) ctx.lot21.pomiar = opcje; }
    };
  }
};
