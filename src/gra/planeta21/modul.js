import { SimClock } from '../../game/simClock.js';
import { wskaznikiLotu } from './wskazniki.js';
import { obroc, widokZGruntu } from './widokZGruntu.js';
import { bazaLotu, osieGlobu, KRES, ORBITA } from '../../game/planeta21/uklad.js';
import { kwaternionBazy, przelaczTryb, zastosujKadr } from '../kamera.js';
import { getOutermostBeltEdgeAu } from '../../data/asteroidTypes.js';
import { ZAPAS_KUL } from '../naped/kule.js';

export const PRZELACZNIK_PLANETY = {
  id: 'planeta21', nazwa: 'Planeta 21', krotko: 'planeta 21', tryb: 'przeladuj', domyslna: 'wyl',
  opis: 'Po TRAVEL TO wciśnij W, aby zanurkować, albo Spację, aby wyrównać. L przełącza lot ręczny i zawis. W locie R/F sterują dziobem, K wysuwa klapy, S hamuje. W zawisie F ląduje, R startuje. Y pokazuje niebo z ziemi.',
  opcje: [{ wartosc: 'wyl', etykieta: 'Wyłączona' }, { wartosc: 'sol', etykieta: 'Start przy Ziemi' },
    { wartosc: 'orbita', etykieta: 'Start nad Planetą 21' },
    { wartosc: 'lawica', etykieta: 'Nad ławicą chmur · 14 km' },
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

export function ustawKamerePlanety(c, k, kule, m, o, pozycja, u) {
  const x = pozycja[0] + u.X, y = pozycja[1] + u.Y, z = pozycja[2];
  const dx = x - k.x, dy = y + k.y;
  if (dx*dx + dy*dy + z*z >= (k.R + KRES)**2) return;
  bazaLotu(dx, dy, z, k.R, m);
  o[0] = c.cel[0] - x; o[1] = c.cel[1] - y; o[2] = c.cel[2] - z;
  // Po zatonięciu wraku śledź miejsce na powierzchni oceanu.
  o[2]+=Math.max(0,k.R-Math.sqrt(dx*dx+dy*dy+z*z));
  obroc(m, o);
  obroc(m, c.przod); obroc(m, c.prawo); obroc(m, c.gora);
  kwaternionBazy(c, c.quaternion);
  c.cel[0] = x + o[0]; c.cel[1] = y + o[1]; c.cel[2] = z + o[2];
  c.position.x = c.cel[0] - c.przod[0]*c.odleglosc;
  c.position.y = c.cel[1] - c.przod[1]*c.odleglosc;
  c.position.z = c.cel[2] - c.przod[2]*c.odleglosc;
  zastosujKadr(c, null, kule);
}

// Naturalny front nad lasem. Start wybiera wyłącznie pozycję Atlasa,
// cała pogoda nadal wynika z ziarna 21 i zegara gry.
function startNadPlaneta(ctx, k) {
  const m = new Float64Array(9);
  if (k.tryb === 'lawica') {
    osieGlobu(0.27,0.48,m);
    // W widoku ukośnym kamera byłaby w sąsiedniej chmurze. Jedna
    // początkowa poza, w locie nadal obowiązują zwykłe stery i Alt.
    przelaczTryb(ctx.kam,'wolna');
    ctx.kam.kat = ctx.kam.katCel = 6;
    ctx.kam.az = ctx.kam.azCel = 0;
    ctx.kam.zoom = ctx.kam.zoomCel = ctx.okno.H / 6400;
  }
  else m[6] = 1;
  const r = k.R + (k.tryb === 'lawica' ? 14400 : ORBITA + 6000);
  return ctx.F.ustawGracza(k.x-ctx.u.X+m[6]*r, -k.y-ctx.u.Y+m[7]*r, m[8]*r, Math.PI/2);
}

export const modulPlanety = {
  nazwa: 'planeta21',
  async start(ctx) {
    const k = ctx.uklad.planeta21;
    if (!k) return;
    const { zbudujObraz } = await import('./obraz.js');
    const { F, Core3D, u } = ctx;
    const lokalnie = { x: k.x - u.X, y: -k.y - u.Y, R: k.R, minSkok: k.atm + ZAPAS_KUL.planeta };
    const obraz = await zbudujObraz(Core3D, k, ctx.okr3d);
    await F.zdalna.rozkaz('planeta21', lokalnie, obraz.pole);
    if (k.tryb === 'orbita' || k.tryb === 'lawica') {
      await startNadPlaneta(ctx, k);
      if (k.tryb === 'orbita') ctx.kam.zoom = ctx.kam.zoomCel = ctx.okno.H / 3200;
    }
    ctx.lot21 = { k, obraz, panel: wskaznikiLotu(), obserwator: widokZGruntu(k, obraz.grunt),
      m: new Float64Array(9), o: [0,0,0], predkosc: [0,0], ostatnio: -Infinity };
  },
  akcja(id, ctx) {
    const s = ctx.fiz.atmosfera;
    const oko = ctx.lot21?.obserwator;
    if (oko?.aktywny && (id === 'planeta.niebo' || id === 'kamera.wolna' || id === 'scena.reset')) {
      oko.wylacz(ctx.kam);
      if (id !== 'scena.reset') return true;
    }
    if (!ctx.lot21) return false;
    if (id === 'scena.reset') {
      const { k, obraz } = ctx.lot21;
      obraz.slad.wyczysc();
      if (s?.rozbity || k.tryb === 'lawica') {
        ctx.F.reset().then(() => startNadPlaneta(ctx, k));
        return true;
      }
    }
    if (!s) return false;
    if (id === 'planeta.niebo') return oko.wlacz(ctx.kam, s, ctx.okr3d.obrazGracza()?.rama, ctx.u);
    if (id !== 'planeta.lot' && id !== 'planeta.klapy' && id !== 'planeta.poziom') return false;
    ctx.F.zdalna.rozkaz('steryPlanety', id.slice(8));
    return true;
  },
  poKamerze(ctx, t) {
    const a = ctx.lot21;
    // Także podczas dolotu. Oddanie sterów przez autopilota nie może
    // zmienić pionu kamery w jednej klatce.
    if (!a) return;
    if (a.obserwator?.ustaw(ctx.kam, ctx.fiz.atmosfera, ctx.kule)) return;
    const gracz = ctx.okr3d.obrazGracza();
    if (gracz) ustawKamerePlanety(t.cam, a.k, ctx.kule, a.m, a.o, gracz.rama.pos, ctx.u);
  },
  przedRenderem(ctx, t) {
    const a = ctx.lot21;
    if (!a) return;
    // Osobny obraz globu nie przechodzi przez planet3d.assets. Do cienia
    // na orbicie potrzebujemy jego tarczy również wtedy, gdy jest za kamerą.
    if (a.k.tryb === 'ring') ctx.Core3D.pushShaftDiscWorld(a.k.x, a.k.y, a.k.R);
    a.obraz.ustaw(ctx.uklad.SUN, a.pomiar?.czas ?? SimClock.render, a.pomiar?.chmury ?? 1,
      ctx.fiz.atmosfera, ctx.okr3d.obrazGracza(), ctx.u, SimClock.render, a.pomiar?.slad !== false);
    if (t.teraz - a.ostatnio < 100) return;
    a.ostatnio = t.teraz;
    a.panel.ustaw(ctx.fiz.atmosfera, a.obserwator.aktywny);
  },
  hak(ctx) {
    return {
      stan: () => ctx.fiz.atmosfera ?? null,
      grunt: (lon, lat) => ctx.lot21?.obraz.grunt(lon,lat) ?? null,
      slad() {
        const s = ctx.lot21?.obraz.slad;
        return s && { przekroje: s.tor.liczba, odcinki: s.pole.liczba, kafle: s.pole.kafle, leci: s.tor.leci };
      },
      pomiar(opcje) { if (ctx.lot21) ctx.lot21.pomiar = opcje; }
    };
  }
};
