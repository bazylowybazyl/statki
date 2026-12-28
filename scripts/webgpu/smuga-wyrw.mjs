// Para i dym z rozdarć kadłuba (`src/3d/smugaWyrw/`, reguła `smuga-wyrw`): zrzuty, pipeline'y w klatce, koszt karty.
//   node scripts/webgpu/smuga-wyrw.mjs --tryb lekki [--okret supercapital-tn] [--kadry bok,tyl,blisko]   — okręt na jasnym tle, bez planety (start kilkanaście s)
//   node scripts/webgpu/smuga-wyrw.mjs --tryb gra [--sceny powietrze,zakret,trafienie,proznia,koszt] [--rozm 2560x1440]   — prawdziwa gra nad Ziemią
// Pliki: --out (domyślnie .tmp/smuga-wyrw/<tryb>). Kod wyjścia 1: błąd strony albo konsoli, pipeline skompilowany w klatce, smuga w próżni albo jej brak w powietrzu.
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), tryb = args.tryb || 'lekki', out = args.out || '.tmp/smuga-wyrw/' + tryb, okret = args.okret || 'supercapital-tn', D = Math.PI / 180;
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
mkdirSync(out, { recursive: true });
/** Zwykły serwer plików dla lekkiej gry: Vite ładuje w niej moduły podwójnie. `node_modules` szuka też nad katalogiem worktree. */
async function serwerPlikow(port) {
  const TYPY = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
  let moduly = resolve('.'); while (!existsSync(join(moduly, 'node_modules/three')) && dirname(moduly) !== moduly) moduly = dirname(moduly);
  const server = createServer((q, o) => {
    const u = normalize(decodeURIComponent(q.url.split('?')[0])), p = [u.includes('node_modules') ? join(moduly, u) : join(resolve('.'), u), join(resolve('public'), u)].find(f => existsSync(f) && statSync(f).isFile());
    if (!p) { o.writeHead(404); o.end(); return; }
    o.writeHead(200, { 'content-type': TYPY[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); createReadStream(p).pipe(o);
  });
  await new Promise(ok => server.listen(port, '127.0.0.1', ok));
  return { server, base: 'http://127.0.0.1:' + port };
}
const { server, base } = await (tryb === 'gra' ? startVite : serwerPlikow)(Number(args.port || 5711)), chrome = await startChrome({ width: W, height: H }), { cdp } = chrome, logi = await attachLogs(chrome), raport = { tryb, okret, sceny: {}, bledy: [] };
const takt = Number(args.takt ?? (tryb === 'gra' ? 60 : 0));
if (takt > 0) await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const r=requestAnimationFrame.bind(window),K=${1000 / takt};let n=0;window.__takt=true;window.requestAnimationFrame=cb=>{if(!window.__takt)return r(cb);const t=performance.now();n=Math.max(n+K,t);return setTimeout(()=>r(cb),Math.max(0,n-t-2));};})()` });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 420) * 1000).unref();
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra, M=h.wnetrznosci?.smuga;' + s + '})()', ms);
let zle = 0;
const blad = t => { zle++; raport.bledy.push(t); console.log('ŹLE', t); };
const kamera = (kat, az, pole, przes = [0, 0, 0]) => js(tryb === 'gra' ? `h.kamera({tryb:'wolna',kat:${kat},az:${az},przes:${JSON.stringify(przes)},zoom:innerHeight/${pole}}); await h.runFrames(3)`
  : `const k=window.__ctx.kam; if(k.tryb!=='wolna') (await import('/src/gra/kamera.js')).przelaczTryb(k,'wolna'); k.zoomCel=k.zoom=innerHeight/${pole}; k.azCel=k.az=${az}; k.katCel=k.kat=${kat}; ${JSON.stringify(przes)}.forEach((v,q)=>{k.przesCel[q]=k.przes[q]=v}); await klatki(30)`);
const zrzut = async n => { const s = await js('return M.stats()'); raport.sceny[n] = s; console.log(n, JSON.stringify(s)); await screenshotPng(cdp, join(out, n + '.png')); return s; };
const chce = new Set(String(args.kadry || args.sceny || '').split(',').filter(Boolean)), rob = n => !chce.size || chce.has(n);

async function lekki() {
  await cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/gra-lekka.html?${new URLSearchParams({ okretGracza: okret, gpu: 1, moduly: 'naped,walka,wnetrznosci,swiatla', tarcze: 'wyl' })}` });
  const t0 = Date.now();
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__bledy?.length', 200000)) throw Error('lekka gra nie wstała');
  console.log('start', Math.round((Date.now() - t0) / 1000), 's', JSON.stringify(await js('return window.__bledy')));
  // Jasne niebo za okrętem i powietrze przyziemne z pionem w górę: sam wygląd smugi, bez planety.
  await js(`const c=window.__ctx, O=M.obiekt(); c.lot21={k:{id:'earth',x:0,y:0,R:6371000}}; O._powietrze=function(){this._gora[0]=0;this._gora[1]=0;this._gora[2]=1;return ${args.rho || 1.1}};
    // tło: pudło 400 km w barwie nieba nad horyzontem, klasy three wzięte z gotowych obiektów smugi
    const wz=O.obraz.siatka, G=Object.getPrototypeOf(Object.getPrototypeOf(wz.geometry)).constructor, A=wz.geometry.attributes.position.constructor, g=new G(), P=[], I=[0,1,3,0,3,2,4,6,7,4,7,5,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3];
    for(let i=0;i<8;i++) P.push((i&1?1:-1)*2e5,(i&2?1:-1)*2e5,(i&4?1:-1)*2e5);
    g.setAttribute('position',new A(new Float32Array(P),3)); g.setIndex(I);
    const m=new wz.material.constructor(); m.side=2; m.depthWrite=false; m.color.setRGB(${args.tlo || '0.20,0.31,0.46'}); const t=new wz.constructor(g,m); t.frustumCulled=false; t.renderOrder=-99; c.okr3d.grupa.add(t); window.__tlo=t; return true`);
  const p = await js(`const g=h.wnetrze.fiz.gracz, o=g.d.obrys; return [o.x0,o.x1,o.y0,o.y1,o.z0,o.z1]`), L = p[1] - p[0];
  raport.obrys = p;
  const v = Number(args.v || 320);
  await js(`h.wnetrze.F.ustawGracza(0,0,6000,0,${v},0,0); await klatki(10)`);
  // trzy dziury: pokład na śródokręciu, burta, rufa
  const rany = [[0.12 * L, 0.15 * p[3], p[5], 0, 0.2, 1, 34], [-0.1 * L, p[3] * 0.9, 0, 0, 1, 0.1, 26], [-0.33 * L, 0, p[5] * 0.8, 0, 0, 1, 40]];
  const czas = s => js(`const t=h.wnetrze.fiz.czas+${s}, a=performance.now(); while(h.wnetrze.fiz.czas<t && performance.now()-a<60000) await klatki(8)`);
  const cz = async (n, kat, az, pole, przes) => { if (!rob(n)) return; await kamera(kat, az, pole, przes); await zrzut(n); };
  for (const r of rany) await js(`M.dodaj(h.wnetrze.fiz.gracz.id,[${r.slice(0, 3)}],[${r.slice(3, 6)}],${r[6]})`);
  await czas(1); await cz('1s-bok', 72, 180, 1.5 * L);
  await czas(7); await cz('8s-bok', 72, 180, 1.9 * L, [-0.5 * L, 0, 0]); await cz('8s-tyl', 68, 90 + 20, 1.6 * L); await cz('8s-blisko', 60, 200, 0.45 * L, [0.05 * L, 0, 20]);
  await cz('8s-gora', 12, 180, 1.8 * L, [-0.4 * L, 0, 0]);
  raport.rany = await js('return M.rany()');
  for (const l of await js('return window.__bledy')) blad(String(l).slice(0, 500));
}

async function gra() {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${new URLSearchParams({ okretGracza: okret, tarcze: 'wyl' })}` });
  const t0 = Date.now(), cialo = args.cialo || 'earth', [LON, LAT] = String(args.miejsce || '-68.6,-33.2').split(',').map(Number);
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 400000)) throw Error('gra nie wystartowała');
  console.log('start gry', Math.round((Date.now() - t0) / 1000), 's');
  const czas = s => js(`const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+${s}) await h.runFrames(2);`);
  const klawisze = (...k) => js(`h.ustaw({pauza:false,klawisze:${JSON.stringify(k)}})`), pauza = wl => js(`h.ustaw({pauza:${wl}}); await h.runFrames(3)`);
  async function nad(wys) {
    const R = await js(`return h.kule().find(k=>k.id==='${cialo}').R`), lon = (LON + 180) * D, lat = LAT * D, m = new Float64Array(9), g = await js(`return h.planeta21.grunt(${lon},${lat})?.h ?? 0`);
    osieGlobu(lon, lat, m);
    await js(`h.ustaw({pauza:false,klawisze:[]}); await h.ustawGracza('${cialo}',${[...m.slice(6)].map(v => v * (R + wys + g)).join(',')}); await h.runFrames(20);`);
    if (!await waitFor(cdp, 'window.__gra.planeta21.stan()', 90000)) blad('brak stanu lotu');
  }
  const id = await js('return h.wnetrznosci.stan()[0].id'), ob = await js('const w=M.obiekt().ctx.fiz.gracz.d.obrys; return [w.x0,w.x1,w.y0,w.y1,w.z0,w.z1]'), dl = ob[1] - ob[0];
  // Prawdziwe trafienia ciężkim pociskiem próbnym w pokład i burtę: płyty odpadają, rdzeń daje zdarzenia WYRWA.
  const ostrzelaj = async (ile = 6) => {
    for (let i = 0; i < ile; i++) {
      const x = ob[0] + dl * (0.22 + 0.56 * ((i * 0.618) % 1)), bok = i % 3 === 2;
      await js(`await M.strzelM(${id}, ${JSON.stringify(bok ? [x, ob[3] + 800, 5] : [x, ob[3] * (i % 2 ? 0.25 : -0.2), ob[5] + 900])}, ${JSON.stringify(bok ? [0, -1, 0] : [0, 0, -1])}); await h.runFrames(8)`);
    }
    return js('return { rany: M.rany().length, wn: h.wnetrznosci.stats().obraz, stan: h.wnetrznosci.stan()[0] }');
  };
  const sync0 = await js('return h.stats().pipelineSync');
  if (rob('proznia')) {
    raport.proznia = await ostrzelaj(4); await czas(1.2); await pauza(true); await kamera(64, 150, 1.5 * dl); const s = await zrzut('proznia-wl');
    if (s.porcje || s.widac) blad('smuga w próżni');
    await js("M.obiekt().ustaw(false); await h.runFrames(3)"); await zrzut('proznia-wyl'); await js('M.obiekt().ustaw(true)');
    await js('h.ustaw({pauza:false}); await h.reset()'); await czas(1);
  }
  if (rob('powietrze') || rob('zakret') || rob('koszt')) {
    await nad(Number(args.wys || 3200)); await klawisze('KeyW'); await czas(5);
    raport.trafienia = await ostrzelaj(); console.log('ostrzał', JSON.stringify(raport.trafienia));
    if (rob('powietrze')) {
      await czas(0.3); await pauza(true); await kamera(66, 150, 1.6 * dl); await zrzut('powietrze-1-para'); await pauza(false);
      await czas(6); await pauza(true);
      for (const [n, kat, az, pole] of [['bok', 74, 180, 2.2 * dl], ['tyl', 70, 95, 1.9 * dl], ['skos', 58, 140, 1.7 * dl], ['blisko', 60, 150, 0.5 * dl], ['wyrwa', 55, 210, 0.3 * dl]]) { await kamera(kat, az, pole); const s = await zrzut('powietrze-2-' + n); if (!s.widac) blad('brak smugi w powietrzu'); }
      await js("M.obiekt().ukryta=true; await h.runFrames(3)"); await kamera(58, 140, 1.7 * dl); await zrzut('powietrze-3-wyl'); await js('M.obiekt().ukryta=false');
      await pauza(false);
    }
    if (rob('zakret')) { await klawisze('KeyW', 'KeyA'); await czas(7); await pauza(true); for (const [n, kat, az, pole] of [['gora', 25, 150, 4 * dl], ['tyl', 66, 120, 2.6 * dl]]) { await kamera(kat, az, pole); await zrzut('zakret-' + n); } await klawisze(); }
    if (rob('koszt')) {
      await pauza(true); await kamera(60, 150, 0.9 * dl);
      // smuga i jej brak na zmianę na tej samej zatrzymanej klatce; dolny kwantyl, bo karta bywa zajęta
      const w = await js(`const C=h.wnetrze?.Core3D??window.Core3D,O=M.obiekt(),r=[[],[]]; window.__takt=true; for(let i=0;i<26;i++){ for(const u of [0,1]){ O.ukryta=!!u; await h.runFrames(3); let a=C.gpuFrameSamples; const t0=performance.now(); let n=0; while(n<3&&performance.now()-t0<900){ await h.runFrames(1); if(C.gpuFrameSamples!==a){ a=C.gpuFrameSamples; n++; if(n>1) r[u].push(C.gpuFrameMs); } } } } O.ukryta=false; const k=(x,p)=>{x.sort((a,b)=>a-b);return x[Math.floor(x.length*p)]}; return {ze:[k(r[0],.1),k(r[0],.5)],bez:[k(r[1],.1),k(r[1],.5)],n:r[0].length, stat:M.stats()}`, 200000);
      raport.koszt = w; console.log('koszt', JSON.stringify(w)); await zrzut('koszt-kadr'); await pauza(false);
    }
  }
  const s = await js('const s=h.stats(); return [s.pipelineSync, s.pipelineSyncNazwy, s.bledy]');
  raport.sync = [sync0, ...s]; if (s[0] > sync0) blad('pipeline w klatce: ' + JSON.stringify(s[1]).slice(0, 400));
  for (const b of s[2]) blad(String(b).slice(0, 400));
}

try {
  await (tryb === 'gra' ? gra() : lekki());
  for (const l of logi.errors()) blad('konsola: ' + String(l?.text ?? l).slice(0, 400));
} catch (e) { blad(e.stack || String(e)); }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await zamknij();
process.exit(zle ? 1 : 0);
