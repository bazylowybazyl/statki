// Odlot z planety, poziom walki i powrót pod Home w PRAWDZIWEJ grze (reguła `poziom-walki`).
//   node scripts/webgpu/odlot-gra.mjs [--okret supercapital-tn] [--szer -45] [--takt 40] [--out .tmp/odlot/gra]
// Zapisuje zrzuty i raport.json: tor odlotu, najszybszy obrót kamery między klatkami, wysokość wroga względem gracza, koniec powrotu.
// Kod wyjścia 1: błąd strony, pipeline kompilowany w klatce, skok kamery albo prędkości, wróg na złej wysokości, brak powrotu.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/odlot/gra', okret = args.okret || 'supercapital-tn', szer = Number(args.szer ?? -45) * Math.PI / 180;
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5697)), chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome, logi = await attachLogs(chrome), raport = { okret, szer: args.szer ?? -45, bledy: [] };
const takt = Number(args.takt ?? 40);
if (takt > 0) await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const r=requestAnimationFrame.bind(window),K=${1000/takt};window.requestAnimationFrame=cb=>{const t=performance.now();return setTimeout(()=>r(cb),Math.ceil((t+0.5)/K)*K-t)};window.cancelAnimationFrame=id=>clearTimeout(id);})()` });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 480)*1000).unref();
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
let zle = 0;
const blad = (t) => { zle++; raport.bledy.push(t); console.log('ŹLE', t); };
const klawisz = async (key, code, kod) => { for (const type of ['rawKeyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: kod }); };

/** Lot przez `s` sekund gry z wciśniętymi klawiszami: tor co ~2 s i obrót kamery klatka po klatce [°/s czasu gry]. */
const lot = (klawisze, s) => js(`
  const F=h.wnetrze.fiz, C=h.wnetrze.kam.cam, b=F.gracz.model.bodies[0], k=h.kule().find(k=>k.id==='earth'), u=h.wnetrze.u, X=k.x-u.X, Y=-k.y-u.Y;
  h.ustaw({pauza:false,klawisze:${JSON.stringify(klawisze)}});
  const t0=F.czas, tor=[], w={kamera:0,gdzie:0,skok:0}; let p=C.przod.slice(), g=C.gora.slice(), t1=t0, v=[b.vel.x,b.vel.y,b.vel.z], nast=0;
  while(F.czas<t0+${s}) {
    await h.runFrames(1);
    const dt=F.czas-t1, a=(q,r)=>Math.acos(Math.min(1,q[0]*r[0]+q[1]*r[1]+q[2]*r[2]))*57.3, n=[b.vel.x,b.vel.y,b.vel.z];
    if (dt>0) { const o=Math.max(a(p,C.przod),a(g,C.gora))/Math.max(dt,1/30); if(o>w.kamera){w.kamera=o;w.gdzie=F.czas-t0;} w.skok=Math.max(w.skok,Math.hypot(n[0]-v[0],n[1]-v[1],n[2]-v[2])/(dt*60)); p=C.przod.slice(); g=C.gora.slice(); v=n; t1=F.czas; }
    if (F.czas-t0>=nast) { nast+=2; const d=[b.pos.x-X,b.pos.y-Y,b.pos.z], r=Math.hypot(...d); tor.push([+(F.czas-t0).toFixed(1), Math.round((r-k.R)/1000), Math.round(b.pos.z/1000), Math.round(Math.hypot(...n)), Math.round((d[0]*n[0]+d[1]*n[1]+d[2]*n[2])/r), F.horyzontStan?+F.horyzontStan.t.toFixed(2):0]); }
  }
  h.ustaw({klawisze:[]});
  return { opis:'t s, h km, z km, v, od planety, horyzont', tor, kameraStopniNaS:+w.kamera.toFixed(1), kameraKiedy:+w.gdzie.toFixed(1), skokPredkosci:+w.skok.toFixed(1) };`);
async function zrzut(n) {
  await js('h.ustaw({pauza:true}); await h.runFrames(4)');
  const s = await js('const s=h.stats(); return {sync:s.pipelineSync, bledy:s.bledy, pas:h.interfejs?.stan?.().pas ?? null}');
  if (s.bledy?.length) blad(n + ': ' + JSON.stringify(s.bledy).slice(0, 300));
  raport[n] = s.pas && { tryb: s.pas.tryb, predkosc: s.pas.predkosc, wys: s.pas.wys, pion: s.pas.pion };
  await screenshotPng(cdp, join(out, `${n}.png`));
  await js('h.ustaw({pauza:false})');
}

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${new URLSearchParams({ okretGracza: okret })}` });
  const t0 = Date.now();
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', Number(args.start || 420)*1000)) {
    for (const l of logi.errors()) blad('konsola: ' + String(l?.text ?? l).slice(0, 400));
    throw Error('gra nie wystartowała');
  }
  console.log('start gry', Math.round((Date.now() - t0)/1000), 's');
  const e = await js('return h.error'); if (e) throw Error(e);
  await js(`const R=h.kule().find(k=>k.id==='earth').R+262000; await h.ustawGracza('earth', R*${Math.cos(szer)}, 0, R*${Math.sin(szer)}); await h.runFrames(30)`);
  await zrzut('1-przed-odlotem');
  raport.wznoszenie = await lot(['KeyR', 'ShiftLeft'], 26); await zrzut('2-ponad-strefa-R-trzymane');
  raport.puszczone = await lot([], 7); await zrzut('3-horyzont-w-polowie');
  raport.koniec = await lot([], 16); await zrzut('4-poziom-kosmosu');
  for (const q of ['wznoszenie', 'puszczone', 'koniec']) {
    const L = raport[q]; console.log(q, JSON.stringify(L));
    if (L.kameraStopniNaS > 40) blad(`${q}: kamera ${L.kameraStopniNaS}°/s w ${L.kameraKiedy} s`);
    if (L.skokPredkosci > 15) blad(`${q}: ${L.skokPredkosci} m/s w jednym kroku`);
  }
  const L = raport.wznoszenie.tor.at(-1); if (L[1] < 345 || L[4] < 3000) blad('odlot: ' + JSON.stringify(L));
  // wróg z dala od płaszczyzny ringu
  raport.wrog = await js(`h.ai.dodaj('bellator',{odl:5000,dz:-600,strona:'piraci',ai:true}); const F=h.wnetrze.fiz, t=F.czas; while(F.czas<t+14) await h.runFrames(2);
    const p=F.gracz.model.bodies[0].pos, w=h.ai.stan().okrety?.filter(o=>o.ai) ?? h.ai.stan().filter?.(o=>o.ai) ?? []; return { poziom: Math.round(F.poziom), gracz: Math.round(p.z), wrogowie: w.map(o=>({tryb:o.tryb, dz:Math.round(o.pozycja[2]-p.z), odl:Math.round(Math.hypot(o.pozycja[0]-p.x,o.pozycja[1]-p.y))})) }`);
  console.log('wróg', JSON.stringify(raport.wrog)); await zrzut('5-walka-poza-plaszczyzna');
  if (!raport.wrog.wrogowie.length || raport.wrog.wrogowie.some((q) => Math.abs(q.dz) > 300)) blad('wróg nie trzyma wysokości gracza');
  // Home prawdziwym klawiszem
  await klawisz('Home', 'Home', 36); await js('await h.runFrames(20)');
  raport.home = { start: await js('const s=h.naped.stan(); return { cel:s.podroz?.cel?.nazwa, komunikat:s.komunikat }') };
  await js(`const F=h.wnetrze.fiz, t=F.czas; while(F.czas<t+60&&h.naped.stan().podroz) await h.runFrames(4);`, 240000);
  Object.assign(raport.home, await js(`const s=h.naped.stan(), p=h.wnetrze.fiz.gracz.model.bodies[0].pos, c=h.naped.celeSwiata().find(q=>q.id==='start'); return { czas:s.ostatniaPodroz?.czas, cel2:s.ostatniaPodroz?.cel, z:Math.round(p.z), odBramy:Math.round(Math.hypot(p.x-c.x,p.y-c.y)) }`));
  console.log('Home', JSON.stringify(raport.home)); await zrzut('6-po-Home');
  if (!(raport.home.odBramy < 2000 && Math.abs(raport.home.z) < 300)) blad('Home nie wrócił do ringu');
  const s = await js('const s=h.stats(); return [s.pipelineSync, s.pipelineSyncNazwy]');
  raport.sync = s; if (s[0]) blad('pipeline w klatce: ' + JSON.stringify(s[1]).slice(0, 400));
  for (const l of logi.errors()) blad('konsola: ' + String(l?.text ?? l).slice(0, 300));
} catch (e) { blad(e.stack || String(e)); }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await zamknij();
process.exit(zle ? 1 : 0);
