// Grunt i woda, które ustępują przed kadłubem, w PRAWDZIWEJ grze (obraz: `src/3d/osrodek/`): krater, bruzda, lej.
//   node scripts/webgpu/grunt-gra.mjs --sceny sztuczny [--out .tmp/grunt/obraz/a] [--tryb orbita|mars|ziemia|luna] [--miejsce zielony,pustynia,snieg,brzeg,woda]
//     [--ksztalt krater|bruzda|oba] [--slonce wysoko,nisko] [--kadry 700,3000,12000] [--koszt] [--az 35 --kat 58] [--width 1600 --height 900]
//   node scripts/webgpu/grunt-gra.mjs --sceny nurkowanie|plasko|zarycie|zarycieWoda|bruzda|woda|wodaPlytko [--chwile 0.3,1,2,4,8]      prawdziwy lot Atlasa
//     [--po 1500,5000]  odległości oka od samego krateru albo leja po serii (bez wraku i pyłu)
// `sztuczny` lepi pole kodem rdzenia (`tests/helpers/poleSztuczne.mjs`) i podaje je hakiem `__gra.planeta21.osrodek(pakiet)`: sam obraz,
// bez okrętu i bez zderzenia. Kadr to odległość oka od miejsca [m].
// --koszt      czas GPU klatki i ile z niego bierze pole, wyrzut ziemi i woda w powietrzu (na przemian, pauza, ten sam kadr)
// --bezZdarzen  sztuczny pakiet bez wyrzutu ziemi (widać sam grunt), domyślnie zrzut robi się po jego opadnięciu
// Jedna scena z jednym miejscem mieści się w ok. minucie. Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/grunt/obraz/a', tryb = args.tryb || 'orbita', D = Math.PI / 180;
mkdirSync(out, { recursive: true });
const ID = tryb.startsWith('mars') ? 'mars' : tryb.startsWith('ziemia') ? 'earth' : tryb.startsWith('luna') ? 'luna' : tryb.startsWith('merkury') ? 'mercury' : 'planeta21';
const suche = ID === 'luna' || ID === 'mercury', lista = (x, d) => String(x || d).split(',');
const sceny = lista(args.sceny, 'sztuczny');

const { server, base } = await startVite(Number(args.port || 5671));
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
const { cdp } = chrome, logi = await attachLogs(chrome), raport = { tryb, sceny: {}, bledy: [] };
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const klik = kod => js(`for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t,{code:'${kod}',bubbles:true}));`);
const poczekaj = (war, s = 40) => js(`const t0=performance.now(); while(performance.now()-t0<${s * 1000}){ const a=h.planeta21.stan(); if(${war}) return a; await h.runFrames(1); } throw Error('Nie doczekał: ${war.replace(/'/g, '')} '+JSON.stringify(h.planeta21.stan()))`);
const t0 = Date.now(), zegar = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
let zle = 0;
const zdjecie = nazwa => screenshotPng(cdp, join(out, nazwa + '.png'));

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=${tryb}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 240000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Gra: ' + blad);
  // Bez VSync Chrome wysyła setki klatek naraz: najwyżej cztery w kolejce karty, z przerwą dla innych programów.
  await js(`const C=window.Core3D, q=C.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[];
    window.__blGpu=[]; C.renderer.backend.device.addEventListener('uncapturederror',e=>window.__blGpu.push(e.error.message));
    let petla, ostatnia=0;
    window.requestAnimationFrame=f=>petla && petla!==f ? raf(f) : raf(async t=>{
      if(petla && petla!==f) return f(t);
      if(konce.length>=4) await konce.shift();
      const z=${Number(args.przerwa ?? 8)}+ostatnia-performance.now(); if(z>0) await new Promise(r=>setTimeout(r,z));
      ostatnia=performance.now(); const przed=C.gpuFrameId; f(performance.now());
      if(C.gpuFrameId!==przed){ petla=f; konce.push(q.onSubmittedWorkDone()); }
    }); await h.runFrames(10);`);
  if (!args.hud) await klik('KeyH');
  console.log('gra stoi', zegar());
  // Szukanie miejsca: rodzaj gruntu i wysokość Słońca, wszystko w ramie planety (jak `start` w `planeta21/modul.js`).
  await js(`const {osieGlobu}=await import('/src/game/planeta21/uklad.js'), S=await import('/tests/helpers/poleSztuczne.mjs'), {bazaLotu}=await import('/src/game/planeta21/uklad.js');
    const k=h.kule().find(k=>k.id==='${ID}'), R=k.R, slo=(window.SUN||h.wnetrze.stan.SUN||{x:0,y:0}), sx=slo.x-k.x, sy=k.y-slo.y, sl=Math.hypot(sx,sy);
    const T=window.__grunt={R,S,k,nr:900};
    T.slonce=(lon,lat)=>{ const m=new Float64Array(9); osieGlobu(lon,lat,m); return Math.asin((m[6]*sx+m[7]*sy)/sl)*180/Math.PI; };
    T.rodzaje={ zielony:g=>g.h>25&&g.h<900&&g.susza<0.05&&!(g.snieg>0.02)&&g.brt>0.12&&!(g.stoliwo>5), pustynia:g=>g.h>30&&g.h<1600&&g.piasek>0.6&&g.brt>0.2,
      snieg:g=>g.h>20&&(g.snieg>0.8||g.lodowiec>0.8)&&!(g.kra>0.1), woda:g=>g.teren<-420&&!(g.kra>0.05), brzeg:g=>g.h>1&&g.h<14&&g.jezioro>0.3&&g.rzeka>0.1, plytko:g=>g.teren<-12&&g.teren>-45, skala:g=>g.skalna>0.6, dowolne:g=>g.h>0 };
    T.plasko=(lon,lat,r=900)=>{ let a=1e9,b=-1e9; const d=r/R; for(let i=0;i<8;i++){ const g=h.planeta21.grunt(lon+d*Math.cos(i*0.785)/Math.cos(lat),lat+d*Math.sin(i*0.785)); a=Math.min(a,g.teren); b=Math.max(b,g.teren); } return b-a; };
    // Punkty z ciągu o małej rozbieżności; najlepszy: właściwy rodzaj, żądana wysokość Słońca, płasko.
    // Brzeg: połowienie odcinka między lądem a morzem 15 km dalej.
    T.naBrzegu=(od,doo)=>{ for(let i=1;i<60000;i++){ const lon=(i*0.61803399%1)*2*Math.PI, lat=Math.asin((i*0.7548777%1)*1.6-0.8), e=T.slonce(lon,lat); if(e<od||e>doo) continue;
        const g=h.planeta21.grunt(lon,lat); if(!(g.h>4&&g.h<260&&!(g.snieg>0.05)&&!(g.kra>0.05))) continue; const a=i*2.4, dx=15000/R*Math.cos(a)/Math.cos(lat), dy=15000/R*Math.sin(a);
        if(!(h.planeta21.grunt(lon+dx,lat+dy).teren<-60)) continue; let x=0,y=1; for(let q=0;q<16;q++){ const s=(x+y)/2; if(h.planeta21.grunt(lon+dx*s,lat+dy*s).teren>0.5) x=s; else y=s; }
        const w=x-140/15000, g2=h.planeta21.grunt(lon+dx*w,lat+dy*w); if(!(g2.h>1&&g2.h<40)) continue; return {lon:lon+dx*w,lat:lat+dy*w,p:0,e,h:g2.h,teren:g2.teren}; } return null; };
    T.szukaj=(rodzaj,od,doo)=>{ if(rodzaj==='brzeg') return T.naBrzegu(od,doo); const f=T.rodzaje[rodzaj]||T.rodzaje.dowolne; let naj=null;
      for(let i=1;i<60000;i++){ const lon=(i*0.61803399%1)*2*Math.PI, lat=Math.asin((i*0.7548777%1)*1.9-0.95), e=T.slonce(lon,lat); if(e<od||e>doo) continue;
        const g=h.planeta21.grunt(lon,lat); if(!f(g)) continue; let p=T.plasko(lon,lat);
        if(!naj||p<naj.p) naj={lon,lat,p,e,h:g.h,teren:g.teren}; if(naj.p<30) break; }
      return naj; };
    T.baza=(lon,lat,kurs=0.6)=>{ const m=new Float64Array(9); osieGlobu(lon,lat,m); const c=Math.cos(kurs),s=Math.sin(kurs),b=new Float64Array(9);
      for(let q=0;q<3;q++){ b[q]=m[q]*c+m[3+q]*s; b[3+q]=m[3+q]*c-m[q]*s; b[6+q]=m[6+q]; } return b; };`);

  /** Kamera nad punktem (lon, lat): oko `odl` metrów od miejsca; okręt gracza niewidoczny. */
  async function nad(p, odl, { kat = 58, az = 35 } = {}) {
    await js(`const T=window.__grunt, b=T.baza(${p.lon},${p.lat}), r=T.R+${p.h}+${Math.min(2600, 0.35 * odl + 900)};
      h.pokazGracza(false); h.planeta21.pomiar({chmury:${Number(args.chmury ?? 0)},czas:0});
      const c=h.wnetrze.kam.cam; h.kamera({tryb:'wolna',kat:${kat},az:${az},przes:[0,0,${-Math.min(2600, 0.35 * odl + 900)}],zoom:innerHeight/(2*${odl}*Math.tan(c.fov*Math.PI/360))});
      h.ustaw({pauza:false,klawisze:[]}); await h.ustawGracza('${ID}',b[6]*r,b[7]*r,b[8]*r); await h.runFrames(6); h.ustaw({pauza:true}); await h.runFrames(4);
      const t0=performance.now(); while(!h.planeta21.rosliny() && performance.now()-t0<9000) await h.runFrames(4);`);
  }

  for (const n of sceny) {
    const w = raport.sceny[n] = {};
    if (n === 'sztuczny') {
      for (const m of lista(args.miejsce, suche ? 'dowolne' : 'zielony')) for (const sl of lista(args.slonce, 'wysoko')) {
        const [od, doo] = { wysoko: [38, 75], nisko: [7, 15], srednio: [20, 34], noc: [-30, -10] }[sl];
        const p = await js(`return window.__grunt.szukaj('${m}',${od},${doo})`);
        if (!p) { console.log('brak miejsca', m, sl); zle++; continue; }
        const mokre = m === 'woda' || m === 'plytko', ksztalt = args.ksztalt || 'krater', rodzaj = { pustynia: 1, snieg: 2, skala: 3 }[m] ?? 0;
        await nad(p, 3000);
        const opis = await js(`const T=window.__grunt, S=T.S, baza=T.baza(${p.lon},${p.lat});
          const a=${mokre} ? S.wodaSztuczna({t:${Number(args.t || 2.4)}, glebokosc:${Math.max(4, -p.teren)}}) : S.ziemiaSztuczna({ksztalt:'${ksztalt}', rodzaj:${rodzaj}, r:${Number(args.r || 130)}, g:${Number(args.g || 95)}});
          T.nr++; const pk=S.pakietSztuczny({baza,R:T.R,nr:T.nr,grunt:a.grunt||null,woda:a.woda||null,zd:${!!args.bezZdarzen} ? [] : a.zd||[]});
          const o=h.planeta21.osrodek(pk); await h.runFrames(4); return {...o, wysylka:h.planeta21.stanOsrodka().wysylka}`);
        console.log(m, sl, JSON.stringify({ lon: +(p.lon / D).toFixed(3), lat: +(p.lat / D).toFixed(3), slonce: +p.e.toFixed(1), h: +p.h.toFixed(0), roznica: +p.p.toFixed(0) }), JSON.stringify(opis.wysylka), zegar());
        if (!args.bezZdarzen && !mokre && !args.wyrzut) await js(`h.ustaw({pauza:false}); const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+${Number(args.odczekaj || 1)}) await h.runFrames(1); h.ustaw({pauza:true}); h.planeta21.pokazOsrodek(true,false)`);
        for (const odl of lista(args.kadry, '700,3000,12000').map(Number)) {
          await nad(p, odl, { kat: Number(args.kat || (odl < 1500 ? 52 : 60)), az: Number(args.az || 35) });
          await zdjecie(`${m}-${mokre ? 'lej' : ksztalt}-${sl}-${odl}`);
          if (args.koszt) { const k = await koszt(); (w.koszt ??= {})[`${m}-${sl}-${odl}`] = k; console.log('  koszt', odl, JSON.stringify(k)); await js('h.planeta21.pokazOsrodek(true,false)'); }
        }
        await js('h.planeta21.osrodek(null); h.planeta21.pokazOsrodek(true); await h.runFrames(2)');
      }
    } else await lot(n, w);
    console.log(n, zegar(), JSON.stringify(w).slice(0, 700));
  }
  const st = await js('const s=h.stats(); return {bledy:s.bledy,sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,gpu:window.__blGpu}');
  raport.koniec = st;
  if (st.bledy.length || st.gpu.length || st.sync) { zle++; console.log('BŁĘDY', JSON.stringify(st).slice(0, 3000)); }
  raport.bledy.push(...logi.errors());
  if (raport.bledy.length) { zle++; console.log(raport.bledy.slice(0, 8).join('\n').slice(0, 3000)); }
} catch (e) {
  zle++; console.error(String(e?.stack || e).slice(0, 2500), logi.errors().slice(0, 6));
  try { await zdjecie('blad'); } catch { /* strona mogła paść */ }
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close(); await server.close();
}
console.log(zle ? 'ŹLE ' + zle : 'OK', zegar());
process.exit(zle ? 1 : 0);

/** Prawdziwy lot: ustawienie, stery i seria zrzutów od chwili styku. */
async function lot(n, w) {
  const L = {
    // wysokość startu [m], pochylenie dziobu i stery; miejsce; kadr
    nurkowanie: { miejsce: 'zielony', wys: 2600, stery: ['KeyW', 'ArrowUp', 'ShiftLeft'], pole: 3000, kat: 62 },
    // zarycie do przeżycia: rozpęd nisko nad ziemią, F, bruzda, na końcu start R
    zarycie: { miejsce: 'zielony', wys: 230, etapy: [['KeyW'], 'a.v>170', ['KeyF']], pole: 2600, kat: 58, chwile: '0.4,1.5,4,8,20,40', start: true },
    zarycieWoda: { miejsce: 'woda', wys: 230, etapy: [['KeyW'], 'a.v>170', ['KeyF']], pole: 2600, kat: 58, chwile: '0.4,1.5,4,8,20', start: true },
    plasko: { miejsce: 'zielony', wys: 260, stery: ['KeyF', 'KeyW', 'ShiftLeft'], pole: 3000, kat: 62 },
    bruzda: { miejsce: 'pustynia', wys: 420, stery: ['KeyW', 'ShiftLeft', 'ArrowUp'], pole: 4200, kat: 55 },
    woda: { miejsce: 'woda', wys: 2200, stery: ['KeyW', 'ArrowUp', 'ShiftLeft'], pole: 3000, kat: 62 },
    wodaPlytko: { miejsce: 'plytko', wys: 1500, stery: ['KeyW', 'ArrowUp', 'ShiftLeft'], pole: 3000, kat: 62 }
  }[n];
  if (!L) throw new Error('Nie znam sceny ' + n);
  const p = await js(`return window.__grunt.szukaj('${suche ? 'dowolne' : args.miejsce || L.miejsce}',25,70)`);
  if (!p) throw new Error('Brak miejsca: ' + L.miejsce);
  const pole = Number(args.pole || L.pole);
  await js(`const T=window.__grunt, b=T.baza(${p.lon},${p.lat}), r=T.R+${p.h}+${Number(args.wys || L.wys)};
    h.pokazGracza(true); h.kamera({tryb:'wolna',kat:${Number(args.kat || L.kat)},az:${Number(args.az || 64)},przes:[0,0,-100],zoom:innerHeight/${pole}});
    h.ustaw({pauza:false,klawisze:[]}); h.planeta21.pomiar({chmury:${Number(args.chmury ?? 0)},czas:0});
    await h.ustawGracza('${ID}',b[6]*r,b[7]*r,b[8]*r); await h.runFrames(20);`);
  for (const e of L.etapy || [L.stery]) { if (typeof e === 'string') await poczekaj(e, 30); else await js(`h.ustaw({klawisze:${JSON.stringify(e)}})`); }
  w.styk = await poczekaj('a && (a.rozbity || a.naGruncie || a.wbity)', 60);
  await js('h.ustaw({klawisze:[]})');
  const od = await js('return h.stats().fizyka.czas');
  for (const t of lista(args.chwile, L.chwile || '0.15,0.5,1,2,4,8').map(Number)) {
    await js(`h.ustaw({pauza:false}); while(h.stats().fizyka.czas<${od + t}) await h.runFrames(1); h.ustaw({pauza:true}); await h.runFrames(3);`);
    await zdjecie(`${n}-${String(Math.round(t * 100)).padStart(4, '0')}`);
    if (args.koszt) console.log('  koszt', t, JSON.stringify((w.koszt ??= {})[t] = await koszt()));
  }
  // Sam grunt i woda po zderzeniu: bez wraku i pyłu, oko nad środkiem ruszonego miejsca.
  for (const odl of lista(args.po, '1500,5000').map(Number)) {
    const jest = await js(`const o=h.planeta21.stanOsrodka(), b=h.wnetrze.fiz.gracz.model.bodies[0].pos, u=h.wnetrze.u, k=window.__grunt.k; if(!o?.srodek) return false;
      const s=[b.x+u.X-k.x, b.y+u.Y+k.y, b.z], m=new Float64Array(9); (await import('/src/game/planeta21/uklad.js')).bazaLotu(s[0],s[1],s[2],k.R,m);
      const r=Math.hypot(...s), d=o.srodek.map((x,q)=>x*(1+${p.h}/k.R)-s[q]), c=h.wnetrze.kam.cam; h.pokazGracza(false); h.planeta21.pokazOsrodek(true,false); h.planeta21.pokazPlusk(false);
      h.kamera({tryb:'wolna',kat:${Number(args.kat || 52)},az:${Number(args.az || 35)},przes:[0,3,6].map(a=>m[a]*d[0]+m[a+1]*d[1]+m[a+2]*d[2]),zoom:innerHeight/(2*${odl}*Math.tan(c.fov*Math.PI/360))});
      await h.runFrames(12); const t0=performance.now(); while(!h.planeta21.rosliny() && performance.now()-t0<9000) await h.runFrames(4); return true`);
    if (jest) await zdjecie(`${n}-po-${odl}`);
  }
  await js('h.pokazGracza(true); h.planeta21.pokazOsrodek(true); h.planeta21.pokazPlusk(true)');
  if (L.start) {
    w.wBruzdzie = await js('return h.planeta21.stan()');
    await js("h.ustaw({pauza:false,klawisze:['KeyR']})"); await poczekaj('a.zapas>260', 40); await js('h.ustaw({pauza:true,klawisze:[]}); await h.runFrames(3)'); await zdjecie(n + '-start');
  }
  w.osrodek = await js('return h.planeta21.stanOsrodka()'); w.stan = await js('return h.planeta21.stan()');
  await js('h.ustaw({pauza:false}); await h.runFrames(4)'); await klik('F9'); await poczekaj('a && !a.rozbity', 60);
}

/** Klatka w pauzie: na przemian cały obraz i bez jednej części (pole, wyrzut ziemi, woda w powietrzu); różnice czasu GPU [ms]. Liczy się
 * dziesiąty centyl: kartę dzielą inne programy, a one tylko dokładają (mediana potrafi wtedy pokazać 50 ms). */
async function koszt() {
  return js(`const C=window.Core3D, stany={calosc:[1,1,1],pole:[0,1,1],wyrzut:[1,0,1],woda:[1,1,0]}, w={calosc:[],pole:[],wyrzut:[],woda:[]}; h.ustaw({pauza:true});
    const ustaw=([p,z,s])=>{ h.planeta21.pokazOsrodek(!!p,!!z); h.planeta21.pokazPlusk(!!s); };
    for(let r=0;r<7;r++) for(const co in stany) {
      ustaw(stany[co]); await h.runFrames(4); const od=C.gpuFrameId; await h.runFrames(20);
      for(let i=od;i<C.gpuFrameId;i++){ const t=C.gpuFrameMsOf(i); if(t>=0) w[co].push(t); }
    }
    ustaw([1,1,1]);
    const m=a=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length*0.1)]??-1}, c=m(w.calosc), o={klatka:+c.toFixed(2),mediana:+(w.calosc[w.calosc.length>>1]??-1).toFixed(2),probek:w.calosc.length};
    for(const co of ['pole','wyrzut','woda']) o[co]=+(c-m(w[co])).toFixed(3); return o;`, 180000);
}
