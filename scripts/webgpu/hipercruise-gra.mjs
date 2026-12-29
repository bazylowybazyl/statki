// Próba na niskiej orbicie Ziemi. Pościg, skan X i przelot od kapsuły do Buenos Aires. Osobno --ring.
// node scripts/webgpu/hipercruise-gra.mjs [--out .tmp/hipercruise/gra] [--width 1600 --height 900]
import { join } from 'node:path';
import { rozpocznijSkanPlanety } from '../../src/gra/interfejs/skanPlanety.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor, writeJson } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/hipercruise/gra';
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900), takt: true });
const { cdp } = chrome, raport = { bledy: [] };
let vite, logi;

// W stronie czekamy według czasu fizyki. Wysokość i prędkość liczymy z ciała, niezależnie od odczytu napędu.
function proba(h) {
  const F = h.wnetrze.fiz, b = F.gracz.model.bodies[0], k = h.naped.kule().find(c => c.id === 'earth');
  const brama = h.naped.cele().find(c => c.id === 'start').punkt;
  const hiper = () => h.naped.stan().hiper;
  const wysokosc = () => Math.hypot(b.pos.x - k.x, b.pos.y - k.y, b.pos.z) - k.R;
  const odBramy = () => Math.hypot(b.pos.x - brama.x, b.pos.y - brama.y, b.pos.z);
  const stan = () => ({ czas: F.czas, h: wysokosc(), v: Math.hypot(b.vel.x, b.vel.y, b.vel.z),
    hiper: { ...hiper() }, odBramy: odBramy(), komunikat: h.naped.stan().komunikat });
  async function doStanu(opis, warunek, limit = 20) {
    const koniec = F.czas + limit;
    do {
      await h.runFrames(1);
      if (warunek(hiper())) return stan();
    } while (F.czas < koniec);
    throw Error(opis + ' — ' + JSON.stringify(stan()));
  }
  return { h, F, k, brama, odBramy, doStanu, stan };
}
// Dane sygnałów są niezależne od miejsca startu z F2.
const punkty = rozpocznijSkanPlanety({ id: 'earth', nazwa: 'Ziemia', R: 6371000, x: 0, y: 0, atm: 135000 }, { x: 6571000, y: 0 }, 0).punkty;
const tr = { cele: ['Kapsuła ratunkowa 17', 'Buenos Aires'].map(nazwa => ({ nazwa, n: punkty.find(p => p.nazwa === nazwa).kierunek })) };
const strona = fn => evaluate(cdp, `(${fn})((${proba})(window.__gra),${JSON.stringify(tr)})`, 120000);
const sprawdz = (ok, blad) => { if (!ok) raport.bledy.push(blad); };
const zrzut = nazwa => screenshotPng(cdp, join(out, nazwa + '.png'));
try {
  vite = await startVite(Number(args.port || 5689));
  logi = await attachLogs(chrome);
  await cdp.send('Page.navigate', { url: vite.base + '/gra.html?planeta21=ziemiaOblot' });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 420000)) throw Error('Gra nie wystartowała');
  const blad = await evaluate(cdp, 'window.__gra.error');
  if (blad) throw Error(blad);
  console.log('Start próby hipercruise’u');
  raport.oblot = await strona(async ({ h, F, doStanu }) => {
    await doStanu('Brak lokalnego horyzontu', () => F.horyzontStan?.t === 1);
    await h.naped.hiper();
    await doStanu('Brak ręcznego hipercruise’u', q => q.reczny3D);
    h.ustaw({ klawisze: ['KeyW'] });
    await doStanu('Brak rozpędu', q => q.zadana >= 120000);
    h.ustaw({ klawisze: [] });
    return doStanu('Brak ustalonej prędkości', q => q.reczny3D && Math.abs(q.speed - q.zadana) < 1);
  });
  await zrzut('1-oblot');
  for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88 });
  raport.skan = await strona(async ({ h, doStanu }) => {
    await doStanu('Brak skanu X', () => h.interfejs.stan().skanPlanety?.postep === 1, 8);
    return h.interfejs.stan().skanPlanety;
  });
  await zrzut('2-skan-X');
  sprawdz(raport.skan.id === 'earth' && raport.skan.nisko && raport.skan.odkryte.length, 'Skan poza niską orbitą Ziemi lub bez miejsc');
  raport.bezGazu = await strona(async ({ k, F, doStanu }, tr) => {
    const b = F.gracz.model.bodies[0].pos, r = k.R + 200000, [x,y,z] = tr.cele[0].n;
    return doStanu('Brak przelotu nad kapsułą', () => Math.hypot(b.x-k.x-x*r,b.y-k.y-y*r,b.z-z*r) < 80000);
  });
  const { oblot: p, bezGazu: q } = raport;
  console.log('Oblot', p, q);
  sprawdz(p.v >= 100000 && p.v <= 150000 && Math.abs(q.v - p.v) < 500, 'Okręt nie utrzymał 100–150 km/s');
  sprawdz(q.hiper.reczny3D && q.hiper.orbita && Math.abs(q.h - 200000) < 1000, 'Okręt opuścił orbitę 200 km');
  raport.poludnie = await strona(async ({ h, doStanu }) => {
    h.ustaw({ klawisze: ['KeyW'] });
    const s = await doStanu('Brak maksymalnej prędkości', q => q.speed >= 299999);
    h.ustaw({ klawisze: [] });
    return s;
  });
  await zrzut('3-poludnie');
  raport.buenos = await strona(async ({ k, F, doStanu }, tr) => {
    const b = F.gracz.model.bodies[0].pos, r = k.R + 200000, [x,y,z] = tr.cele[1].n;
    return doStanu('Brak przelotu nad Buenos Aires', () => Math.hypot(b.x-k.x-x*r,b.y-k.y-y*r,b.z-z*r) < 80000, 30);
  });
  await zrzut('4-buenos');
  sprawdz(Math.abs(raport.buenos.h - 200000) < 1000, 'Zmiana wysokości po przelocie nad dwoma POI');
  raport.wyjscie = await strona(async ({ h, doStanu }) => {
    await h.naped.hiper();
    return doStanu('Brak wyjścia pod O', q => !q.reczny3D && q.state === 'idle');
  });
  sprawdz(raport.wyjscie.v < 50, 'O nie wyhamowało do zatrzymania');
  await strona(async ({F, doStanu}) => { const t = F.czas; return doStanu('Powrót kamery', () => F.czas > t + 1); });
  await zrzut('5-powrot');
  raport.prog = await strona(async ({ h, doStanu }) => {
    await h.naped.hiper();
    h.ustaw({ klawisze: ['KeyF'] });
    await doStanu('Brak wyrównania na progu', q => q.reczny3D && q.orbita && q.h < 139505);
    const koniec = await doStanu('Brak lotu nad progiem', q => q.reczny3D && q.orbita && q.t > 5);
    h.ustaw({ klawisze: [] });
    return koniec;
  });
  await zrzut('6-prog');
  raport.zejscie = await strona(async ({ h, doStanu }) => {
    await h.runFrames(6);
    h.ustaw({ klawisze: ['KeyF'] });
    const s = await doStanu('Brak zwykłego lotu po drugim F', q => q.state === 'idle', 4);
    h.ustaw({ klawisze: [] });
    return s;
  });
  if (args.ring) {
  // Osobny nalot od strony kosmosu wzdłuż osi G0001, W aż do przekazania sterów.
  raport.podejscie = await strona(async ({ h, k, brama, odBramy, doStanu }) => {
    const a = brama.kurs;
    await h.ustawGracza('earth', brama.x - k.x - 180000 * Math.cos(a), brama.y - k.y - 180000 * Math.sin(a), 0, a);
    h.kamera({ tryb: 'wolna', az: a * 180 / Math.PI - 90, kat: 84, zoom: 0.19 });
    await h.runFrames(4);
    await h.naped.hiper();
    h.ustaw({ klawisze: ['KeyW'] });
    return doStanu('Okręt nie doleciał do bramy', q => q.reczny3D && odBramy() < 45000);
  });
  await zrzut('3-ring');
  sprawdz(raport.podejscie.hiper.brama?.nr === 1 && raport.podejscie.v < 30000, 'Brak wskazania G0001 lub zwalniania przed ringiem');
  raport.ring = await strona(async ({ h, doStanu }) => {
    const koniec = await doStanu('Brak automatycznego wyjścia przy ringu', q => q.state === 'idle');
    h.ustaw({ klawisze: [] });
    return koniec;
  });
  console.log('Podejście', raport.podejscie, raport.ring);
  sprawdz(raport.ring.v < 1200 && raport.ring.odBramy < 5000, 'Niebezpieczne wyjście przy G0001');
  await zrzut('4-przed-brama');
  // Od planety R prowadzi od środka Ziemi, także powyżej granicy niskiej orbity.
  raport.odPlanety = await strona(async ({ h, k, F, brama, doStanu }) => {
    const r = k.R + 200000, a = brama.kurs + Math.PI;
    await h.ustawGracza('earth', r * Math.cos(a), r * Math.sin(a), 0, a + Math.PI / 2);
    await doStanu('Brak horyzontu po powrocie nad Ziemię', () => F.horyzontStan?.t === 1);
    await h.naped.hiper();
    h.ustaw({ klawisze: ['KeyW', 'KeyR'] });
    return doStanu('Brak dolotu od planety', q => q.reczny3D && q.h > 275000);
  });
  await zrzut('5-od-planety');
  sprawdz(raport.odPlanety.hiper.brama?.odWewnatrz && raport.odPlanety.hiper.powod === 'Ring', 'Brak wskazania zewnętrznego wlotu i limitu przy wznoszeniu');
  raport.wewnatrz = await strona(async ({ h, doStanu }) => {
    const koniec = await doStanu('Brak wyjścia przed wewnętrzną krawędzią', q => q.state === 'idle');
    h.ustaw({ klawisze: [] });
    return koniec;
  });
  sprawdz(raport.wewnatrz.v < 1200 && raport.wewnatrz.h > 310000 && raport.wewnatrz.h < 327900, 'Niebezpieczne wyjście od planety');
  }
  raport.dawny = await strona(async ({ h, k, doStanu }) => {
    await h.ustawGracza('earth', 0, 0, k.R + 600000, 0);
    await h.przelaczniki.ustaw('hipercruise', 'dawny');
    await h.naped.hiper();
    const start = await doStanu('F2 nie przełączyło wariantu', q => q.state === 'spool', 3);
    await h.naped.przerwij();
    await h.przelaczniki.ustaw('hipercruise', 'swobodny');
    return start;
  });
  sprawdz(!raport.dawny.hiper.reczny3D, 'Dawny wariant używa nowego sterowania');
} catch (e) {
  raport.bledy.push(e.stack || String(e));
} finally {
  const s = await evaluate(cdp, 'window.__gra?.stats?.()', 15000).catch(() => null);
  raport.sync = s?.pipelineSync;
  sprawdz(raport.sync === 0, 'Pipeline synchroniczne w grze ' + JSON.stringify(s?.pipelineSyncNazwy));
  raport.bledy.push(...new Set([...(s?.bledy || []), ...(logi?.errors() || [])]));
  await chrome.close();
  await vite?.server.close();
  console.log(writeJson(join(out, 'raport.json'), raport), raport.bledy);
  process.exitCode = raport.bledy.length ? 1 : 0;
}
