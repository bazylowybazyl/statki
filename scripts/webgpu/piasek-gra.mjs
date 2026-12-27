// Transport piasku w pełnej grze, F2 → Mars · wydmy. Czas gry biegnie podczas pomiaru.
//   node scripts/webgpu/piasek-gra.mjs [--kadry wiatr,skos,dysze,widok,kontrola] [--rundy 4] [--out .tmp/piasek/a]
//   --klip  seria z wiatrem co 1/20 s gry, --laduj  po pomiarze zawisu zejdź na grunt klawiszem F
//   --wys 240  wysokość zawisu [m], --pole 26 --kat 78 --az -28.4  kadr wiatru w metrach i stopniach
//   --kadry przelot  kamera przechodzi 288 m i wraca, w każdej serii odświeża pole wysokości
// Każda seria obejmuje 36 klatek po rozbiegu. Para PNG powstaje w tej samej pauzie.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bazaLotu, geografia, osieGlobu } from '../../src/game/planeta21/uklad.js';
import { POPRZECZNE } from '../../src/game/planeta21/pole.js';
import { miejsceLotu, PLANETY_LOTU } from '../../src/gra/planeta21/planetyLotu.js';
import { limitKlatek, pomiarPlanety } from './pomiar-planety.mjs';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/piasek/a', D = Math.PI / 180;
const rundy = Number(args.rundy || 4), kadry = String(args.kadry || 'wiatr,skos,dysze,kontrola').split(',');
if (!Number.isInteger(rundy) || rundy < 1 || rundy > 8) throw Error('--rundy od 1 do 8 (historia zegara GPU)');
for (const n of kadry) if (!['wiatr', 'skos', 'dysze', 'widok', 'kontrola', 'przelot'].includes(n)) throw Error('Nieznany kadr piasku ' + n);
const wariant = { id: 'transportPiasku', nowy: 'gpu', stary: 'wylaczony', rozbieg: 30 };
const raport = { tryb: 'marsWydmy', rundy, sceny: {}, bledy: [] };
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5652));
let chrome, logi;
const js = s => evaluate(chrome.cdp, '(async()=>{const h=window.__gra;' + s + '})()', 180000);
const zdjecie = nazwa => screenshotPng(chrome.cdp, join(out, nazwa + '.png'));

// Kierunek poprzecznych wydm w osiach generatora → styczna do globu → azymut kamery.
function azymutWiatru(lon, lat, m, b) {
  const [x, y, z] = POPRZECZNE[1].os;
  const e = Math.sin(lon) * x + Math.cos(lon) * z;
  const n = Math.sin(lat) * (Math.cos(lon) * x - Math.sin(lon) * z) + Math.cos(lat) * y;
  const os = i => m[i] * e + m[i+3] * n;
  const rzut = i => os(0) * b[i] + os(1) * b[i+1] + os(2) * b[i+2];
  return Math.atan2(-rzut(0), rzut(3)) / D;
}

async function ustawKadr(n, k) {
  const widok = n === 'widok', dysze = n === 'dysze' || widok, kontrola = n === 'kontrola';
  const { start, kurs, zGory } = PLANETY_LOTU.mars.miejsca.marsWydmy;
  const [lon0, lat0] = miejsceLotu({}, start);
  // Grzbiet 600 m na północ od startu i wypłaszczenie na południe pod cały kadłub.
  const [lon, lat] = kontrola ? miejsceLotu({}, [-13.56, -1.28]) : [
    lon0 + (dysze ? 100 : 0) / (k.R * Math.cos(lat0)), lat0 + (dysze ? -700 : 600) / k.R
  ];
  const m = new Float64Array(9), b = new Float64Array(9);
  osieGlobu(lon, lat, m);
  bazaLotu(m[6], m[7], m[8], 1, b, 1);
  const grunt = await js(`return h.planeta21.grunt(${lon},${lat})`);
  const nad = dysze ? Number(args.wys ?? 240) : 1500, wys = grunt.h + nad;
  const xyz = Array.from(m.slice(6), v => v * (k.R + wys));
  const wiatr = azymutWiatru(lon, lat, m, b);
  const [kat, az, pole] = widok ? [zGory.kat, zGory.az, zGory.pole] : dysze ? [80, kurs / D, 310] : kontrola ? [58, 42, 145] :
    n === 'skos' || n === 'przelot' ? [59, wiatr + 35, n === 'skos' ? 126 : 420] :
    [Number(args.kat ?? 78), Number(args.az ?? wiatr), Number(args.pole ?? 26)];
  if (![nad, kat, az, pole].every(Number.isFinite) || !(nad > 0 && pole > 0)) throw Error('Niepoprawne parametry kadru');
  const p = await js(`h.ustaw({pauza:false,klawisze:[]}); h.pokazGracza(${dysze});
    h.przelaczniki.ustaw('transportPiasku','gpu');
    h.kamera({tryb:'wolna',kat:${kat},az:${az},zoom:innerHeight/${pole},przes:[0,0,0]});
    await h.ustawGracza('mars',${xyz.join(',')},${kurs}); await h.runFrames(32);
    const s=h.planeta21.stan();
    if(!s || Math.abs(s.h-${wys})>15 || s.rozbity || s.naGruncie) throw Error('Nieudany zawis '+JSON.stringify(s));
    const {okr3d,u}=h.wnetrze;
    const wyloty=${dysze} ? okr3d.obrazGracza().dysze.lista.filter(a=>a.grupa==='dol').map(a=>
      [a.wylot[0]+u.X,a.wylot[1]+u.Y,a.wylot[2]]) : [];
    return {cel:h.kameraKlatki().cel,wyloty};`);
  // Rzeczywisty cel kamery uwzględnia interpolowaną ramę Atlasa. W zawisie celuj pod najbliższą dolną dyszę.
  let cel = [k.x, -k.y, 0].map((v, i) => v + m[i+6] * (k.R + grunt.h));
  if (dysze) {
    if (!p.wyloty.length) throw Error('Brak dolnych dysz Atlasa');
    const bok = i => Math.sin(kurs) * b[i] - Math.cos(kurs) * b[i+3];
    const ocena = a => a.reduce((s, v, i) => s + (v - cel[i]) * bok(i), 0);
    const w = p.wyloty.sort((a, b) => ocena(b) - ocena(a))[0];
    const q = {}, r = geografia(w[0] - k.x, w[1] + k.y, w[2], q);
    const g = await js(`return h.planeta21.grunt(${q.lon},${q.lat})`);
    cel = [k.x, -k.y, 0].map((v, i) => v + (w[i] - v) * (k.R + g.h + 12) / r);
  }
  const przes = widok ? [0, 0, 0] : [0, 3, 6].map(i => cel.reduce((s, v, j) => s + (v - p.cel[j]) * b[i+j], 0));
  const oko = await js(`h.kamera({przes:${JSON.stringify(przes)}}); await h.runFrames(20); return h.kameraKlatki().position`);
  const q = {}, poziom = geografia(oko.x - k.x, oko.y + k.y, oko.z, q) - k.R;
  const podOkiem = await js(`return h.planeta21.grunt(${q.lon},${q.lat})`);
  const nadGruntem = poziom - podOkiem.h;
  for (const g of [grunt, podOkiem]) {
    if (!(g.teren > 0 && g.brt > 0 && g.h === g.teren && g.snieg < 0.1 &&
      (kontrola ? g.piasek < 0.01 && g.susza < 0.1 : g.piasek > 0.9 && g.susza > 0.9))) {
      throw Error('Nieodpowiednie podłoże ' + n + ' ' + JSON.stringify(g));
    }
  }
  if (!(nadGruntem > 0)) throw Error('Kamera pod piaskiem ' + nadGruntem);
  return { lon: lon / D - 180, lat: lat / D, nad, kat, az, pole, przes, grunt, podOkiem, nadGruntem };
}

// Odczyty przed i po każdej serii dotyczą dokładnie jej klatek, bez rozbiegu i bez pauzy na PNG.
function odczyt(h) {
  const { wl, kroki, wiatr, dysze, mapy } = h.planeta21.piasek();
  const { h: wysokosc, nad, zapas, ciagDol, naGruncie, rozbity } = h.planeta21.stan();
  return { wl, kroki, wiatr, dysze, mapy, wysokosc, nad, zapas, ciagDol, naGruncie, rozbity, czas: h.wnetrze.fiz.czas };
}

async function przelot(h, ile, przes) {
  const x = przes[0], odswiezenia = [];
  let ostatnia = h.planeta21.piasek().mapy;
  for (let i = 1; i <= ile; i++) {
    przes[0] = x + 16 * Math.min(i, ile - i);
    h.kamera({ przes });
    await h.runFrames(1);
    const teraz = h.planeta21.piasek().mapy;
    if (teraz !== ostatnia) odswiezenia.push(i - 1);
    ostatnia = teraz;
  }
  return odswiezenia;
}

function sprawdz(n, w) {
  for (const s of w.serie) {
    const wl = s.tryb === 'gpu', ruch = wl && n !== 'kontrola';
    const blad = opis => raport.bledy.push(n + ' ' + s.tryb + ' [' + s.od + ', ' + s.do + ') — ' + opis);
    if (!s.gpu?.n || s.do <= s.od || !(s.po.czas > s.przed.czas)) blad('brak klatek GPU lub postępu czasu gry');
    if ([s.przed, s.po].some(a => a.rozbity || a.naGruncie || Math.abs(a.wysokosc - w.punkt.grunt.h - w.punkt.nad) > 15))
      blad('utracony zawis');
    if ([s.przed, s.po].some(a => (ruch && !a.wl) || (!wl && a.wl))) blad('niezgodny stan F2');
    for (const z of ['kroki', 'wiatr', 'dysze', 'mapy']) {
      s[z] = s.po[z] - s.przed[z];
      const oczekiwane = ruch && (z !== 'dysze' || n === 'dysze' || n === 'widok') && (z !== 'mapy' || n === 'przelot');
      if (!Number.isFinite(s[z]) || (oczekiwane ? s[z] <= 0 : s[z] !== 0)) blad(z + ' = ' + s[z]);
      w[s.tryb][z] = (w[s.tryb][z] ?? 0) + s[z];
    }
  }
  if (n === 'przelot') {
    const koszt = w.odswiezenia = [];
    for (let j = 0; j < w.serie.length; j += 2) {
      const a = w.serie[j], b = w.serie[j + 1];
      const wl = a.tryb === 'gpu' ? a : b, bez = wl === a ? b : a;
      if (wl.klatki.length !== 36 || bez.klatki.length !== 36 || wl.zmiany.length !== wl.mapy) {
        raport.bledy.push('Nie udało się przypisać zmian mapy do klatek');
        continue;
      }
      for (const i of wl.zmiany) koszt.push({ i, gpu: wl.klatki[i], bez: bez.klatki[i] });
    }
  }
}

async function zrzuty(n, w) {
  await js(`h.przelaczniki.ustaw('transportPiasku','gpu'); await h.runFrames(120);
    h.ustaw({pauza:true}); await h.runFrames(5)`);
  for (const v of ['gpu', 'wylaczony']) {
    w[v].zrzut = await js(`h.przelaczniki.ustaw('transportPiasku','${v}'); await h.runFrames(5);
      return {kamera:h.stats().kamera,piasek:h.planeta21.piasek(),czas:h.stats().fizyka.czas}`);
    await zdjecie('piasek-' + n + '-' + v);
  }
  const a = w.gpu.zrzut, b = w.wylaczony.zrzut;
  if (a.czas !== b.czas || a.kamera.pozycja.some((x, i) => Math.abs(x - b.kamera.pozycja[i]) > 0.01))
    raport.bledy.push(n + ' — różne chwile lub pozycje kamery w parze PNG');
  if (!(args.klip && n === 'wiatr' || args.laduj && n === 'dysze')) return;
  const lot = n === 'dysze';
  const t0 = await js(`h.przelaczniki.ustaw('transportPiasku','gpu'); h.ustaw({pauza:false});
    await h.runFrames(100); h.ustaw({pauza:true}); await h.runFrames(3); return h.wnetrze.fiz.czas`);
  w.animacja = [];
  let ladowanie = -1;
  for (let i = 0; i < (lot ? 192 : 80); i++) {
    const cel = t0 + (i + 1) * 0.05;
    const stan = await js(`h.ustaw({pauza:false,klawisze:${lot && ladowanie < 0 ? "['KeyF']" : '[]'}});
      const limit=performance.now()+8000;
      while(h.wnetrze.fiz.czas<${cel} && performance.now()<limit) await h.runFrames(1);
      if(h.wnetrze.fiz.czas<${cel}) throw Error('Zatrzymany zegar gry');
      h.ustaw({pauza:true}); await h.runFrames(3);
      if(${lot}){
        const przes=${JSON.stringify(w.punkt.przes)};
        przes[2]+=${w.punkt.grunt.h+w.punkt.nad}-h.planeta21.stan().h;
        h.kamera({przes}); await h.runFrames(2);
      }
      return (${odczyt})(h)`);
    w.animacja.push(stan);
    await zdjecie((lot ? 'ladowanie-' : 'wiatr-') + String(i).padStart(3, '0'));
    if (stan.naGruncie && ladowanie < 0) ladowanie = i;
    if (stan.rozbity || ladowanie >= 0 && i - ladowanie >= 30) break;
  }
  if (lot && (!w.animacja.at(-1).naGruncie || w.animacja.at(-1).rozbity)) raport.bledy.push('Nieudane lądowanie');
  if (lot && ladowanie >= 0 && w.animacja.at(-1).dysze !== w.animacja[ladowanie].dysze)
    raport.bledy.push('Dysze nadal podrywają piasek po przyziemieniu');
}

try {
  chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
  const { cdp } = chrome;
  logi = await attachLogs(chrome);
  await cdp.send('Page.navigate', { url: base + '/gra.html?ukladPlanet=duzy&planeta21=marsWydmy' });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 240000)) throw Error('Gra nie wystartowała');
  const k = await js(`if(h.error) throw Error(h.error);
    await (${limitKlatek})(h,${Number(args.przerwa ?? 8)});
    if(typeof h.planeta21.piasek!=='function') throw Error('Brak h.planeta21.piasek()');
    h.przelaczniki.ustaw('plynnoscPlanet','pelna'); h.planeta21.pomiar({chmury:${Number(args.chmury ?? 1)}});
    if(${!args.hud}) for(const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t,{code:'KeyH',bubbles:true}));
    return h.kule().find(k=>k.id==='mars')`);
  raport.ekran = await js('return {szer:innerWidth,wys:innerHeight,skala:h.planeta21.plynnosc()}');
  for (const n of kadry) {
    const punkt = await ustawKadr(n, k);
    const w = raport.sceny[n] = { punkt };
    const ruch = n === 'przelot' ? `(h,ile)=>(${przelot})(h,ile,${JSON.stringify(punkt.przes)})` : 'null';
    Object.assign(w, await js(`return (${pomiarPlanety})(h,${rundy},${JSON.stringify(wariant)},null,${odczyt},${ruch})`));
    sprawdz(n, w);
    console.log(n, 'GPU [ms]', w.wylaczony.gpu, '→', w.gpu.gpu, 'różnica', w.roznica,
      'kroki', w.gpu.kroki, 'wiatr', w.gpu.wiatr, 'dysze', w.gpu.dysze, 'mapy', w.gpu.mapy, 'kamera [m]', punkt.nadGruntem.toFixed(1));
    await zrzuty(n, w);
  }
} catch (e) {
  raport.bledy.push(String(e?.stack || e).slice(0, 2000));
  try { await zdjecie('blad'); } catch { /* Chrome mógł nie wystartować */ }
} finally {
  try {
    const s = raport.koniec = await js(`const s=h.stats(); return {bledy:s.bledy,sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,gpu:window.__blGpu||[]}`);
    if (s.sync) raport.bledy.push('Synchroniczne pipeline’y ' + s.sync + ' ' + s.nazwy.join(', '));
    raport.bledy.push(...s.bledy, ...s.gpu);
  } catch (e) { raport.bledy.push(String(e)); }
  raport.bledy.push(...(logi?.errors() || []));
  try { writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1)); }
  finally { await chrome?.close(); await server.close(); }
}
if (raport.bledy.length) { console.error(raport.bledy.slice(0, 8).join('\n').slice(0, 3500)); process.exitCode = 1; }
else console.log('OK');
