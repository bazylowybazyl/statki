// Pierścienie planet w PRAWDZIWEJ grze (gra.html, duży układ): kadry z daleka i z bliska, przelot przez pierścień B, lot wzdłuż
// przerwy Cassiniego, czas klatki.
//   node scripts/webgpu/pierscienie-gra.mjs [--out .tmp/pierscienie/a] [--sceny daleko,blisko,start,przelot,przerwa,migot,podroz,pomiar]
//     [--okret supercapital-mars|supercapital-tn|atlas] [--kadry nazwa,…] [--width 1600 --height 900] [--f2 id=wartosc,…] [--planeta saturn] [--kod "js przed kadrami"]
// Kadr: oko w układzie dysku (promień [R], kąt [°] od e1, wysokość [m]) i punkt, na który patrzy (tak samo). Okręt stoi za okiem.
// Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/pierscienie/a', wyb = String(args.sceny || 'daleko,blisko').split(','), planeta = args.planeta || 'saturn';
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5687));
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
const { cdp } = chrome, logs = await attachLogs(chrome);
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const zrzut = async (n) => { await screenshotPng(cdp, join(out, n + '.png')); await js('await h.runFrames(2)'); };
const raport = { kadry: {} };
let zle = 0;

// [oko: promień, kąt, wysokość], [cel], okręt w kadrze?
const KADRY = {
  daleko: {
    'd1-dzien': [[4.2, 60, 2.6e7], [0, 0, 0]], 'd2-noc': [[3.6, 150, -1.5e7], [0, 0, 0]], 'd3-ostro': [[3.4, 20, 1.6e6], [0, 0, 0]],
    'd4-cien-na-kuli': [[2.6, 20, -1.1e7], [0.5, 0, -4e6]], 'd5-pod-slonce': [[3.6, 196, -5e6], [0.6, 60, 0]], 'd6-pasma': [[2.35, 70, 5e6], [1.75, 95, 0]]
  },
  blisko: {
    'b1-3000km': [[1.9, 90, 3e6], [1.8, 118, 0]], 'b2-600km': [[1.93, 90, 6e5], [1.96, 101, 0]], 'b3-120km': [[1.944, 90, 1.2e5], [1.9525, 91.4, 0]],
    'b4-25km': [[1.9470, 90, 2.5e4], [1.9490, 90.45, 0]], 'b5-6km': [[1.80, 90, 6e3], [1.8015, 90.12, 0]], 'b6-w-srodku': [[1.80, 90, 0], [1.8, 91, 0]],
    'b6b-w-srodku': [[1.72, 40, 300], [1.72, 41, 0]], 'b6c-w-srodku': [[1.86, 130, -300], [1.86, 131, 0]], 'b7-pod-spodem': [[1.80, 90, -9e3], [1.801, 90.15, 0]], 'b8-pierscien-c': [[1.42, 90, 2.5e3], [1.4205, 90.2, 0]], 'b9-ku-planecie': [[1.90, 60, 9e3], [0, 0, 0]]
  }
};
// Uran: cienkie pierścienie w pustce, z bliska liczy się epsilon (środek 2,0012 R, 150 km szerokości).
if (planeta === 'uranus') Object.assign(KADRY, {
  daleko: { 'd1-dzien': [[4.2, 60, 2.6e7], [0, 0, 0]], 'd2-noc': [[3.6, 150, -1.5e7], [0, 0, 0]], 'd3-ostro': [[3.4, 20, 1.6e6], [0, 0, 0]], 'd6-pasma': [[2.35, 70, 5e6], [1.85, 95, 0]] },
  blisko: {
    'b1-1500km': [[1.95, 90, 1.5e6], [1.93, 112, 0]], 'b2-300km': [[1.99, 90, 3e5], [2.0012, 93, 0]], 'b3-60km': [[1.9975, 90, 6e4], [2.0012, 90.5, 0]],
    'b4-20km': [[2.0005, 90, 2e4], [2.0015, 90.12, 0]], 'b5-6km': [[2.0012, 90, 6e3], [2.0022, 90.1, 0]], 'b6-w-srodku': [[2.0012, 90, 0], [2.0012, 91, 0]],
    'b7-pod-spodem': [[2.0012, 90, -9e3], [2.0022, 90.12, 0]], 'b8-alfa': [[1.7485, 90, 2.5e4], [1.7496, 90.15, 0]], 'b9-ku-planecie': [[2.0012, 60, 9e3], [0, 0, 0]]
  }
});
async function kadr(oko, cel, pole = 2000) {
  await js(`const P=h.pierscienie.lista().find(p=>p.id==='${planeta}'), E=h.pierscienie.punkt('${planeta}',${oko}), C=h.pierscienie.punkt('${planeta}',${cel});
    let f=[C[0]-E[0],C[1]-E[1],C[2]-E[2]]; const l=Math.hypot(...f); f=f.map(x=>x/l);
    const zoom=innerHeight/${pole}, d=${pole}/(2*Math.tan(25*Math.PI/180)), k=h.kule().find(c=>c.id==='${planeta}');
    const S=E.map((x,q)=>x-f[q]*4000);
    h.ustaw({pauza:false}); await h.ustawGracza('${planeta}', S[0]-P.x, S[1]-P.y, S[2], 0);
    h.kamera({tryb:'wolna', az:Math.atan2(-f[0],f[1])*180/Math.PI, kat:Math.acos(-f[2])*180/Math.PI, przes:E.map((x,q)=>x+f[q]*d-S[q]), zoom});
    await h.runFrames(40)`);
}
const klatka = () => js(`const C=window.Core3D, od=C.gpuFrameId, cpu=[];
  for(let i=0;i<90;i++){ await h.runFrames(1); cpu.push(h.stats().klatka.cpuMs); }
  const g=[]; for(let i=od;i<C.gpuFrameId;i++){const t=C.gpuFrameMsOf(i); if(t>=0) g.push(t);} const q=(a,p)=>a.sort((x,y)=>x-y)[Math.floor(a.length*p)];
  return {gpu:g.length?+q(g,.25).toFixed(2):null, gpuMed:g.length?+q(g,.5).toFixed(2):null, cpu:+q(cpu,.5).toFixed(2), rysunki:h.stats().klatka.rysunki, bryly:h.pierscienie.stan().bryly}`);

try {
  const f2 = '&okretGracza=' + (args.okret || 'supercapital-mars') + (args.f2 ? '&' + String(args.f2).split(',').map((p) => p.split('=').map(encodeURIComponent).join('=')).join('&') : '');
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&planeta21=${args.lot || 'saturnPierscienie'}${f2}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 300000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Gra: ' + blad);
  raport.wczytanie = (Date.now() - t0) / 1000; console.log('wczytane', raport.wczytanie);
  await js(`const q=window.Core3D.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[]; let ost=0;
    window.requestAnimationFrame=f=>raf(async t=>{ if(konce.length>=4) await konce.shift(); const z=${Number(args.przerwa ?? 8)}+ost-performance.now();
      if(z>0) await new Promise(r=>setTimeout(r,z)); ost=performance.now(); const p=window.Core3D.gpuFrameId; f(performance.now());
      if(window.Core3D.gpuFrameId!==p) konce.push(q.onSubmittedWorkDone()); }); await h.runFrames(10)`);
  if (wyb.includes('start')) { await js('await h.runFrames(60)'); await zrzut('s1-start'); raport.kadry.start = await klatka(); console.log('start', JSON.stringify(raport.kadry.start)); }
  if (args.kod) await js(String(args.kod));
  for (const g of ['daleko', 'blisko']) {
    if (!wyb.includes(g)) continue;
    for (const [n, [oko, cel]] of Object.entries(KADRY[g])) {
      if (args.kadry && !String(args.kadry).split(',').some((x) => n.startsWith(x))) continue;
      await kadr(oko, cel); await zrzut(n);
      raport.kadry[n] = wyb.includes('pomiar') ? await klatka() : await js('return h.pierscienie.stan().bryly'); console.log(n, JSON.stringify(raport.kadry[n]));
    }
  }
  // Przejście z góry na dół przez pierścień B, oko po stycznej: rząd zrzutów od dysku do roju i z powrotem.
  if (wyb.includes('przejscie')) {
    for (const [i, h] of [40, 28, 20, 14, 9, 5, 2.5, 1.2, 0, -1.2, -2.5, -5, -14, -40].entries()) {
      await kadr([1.80, 90, h * 1000], [1.8, 90.35, h > 0 ? h * 1000 - 9000 : h < 0 ? h * 1000 + 9000 : 0]); await zrzut(`p${String(i).padStart(2, '0')}-${h}km`);
    }
  }
  // Prawdziwy lot na sterach (W + Shift): `przelot` — przez pierścień B z góry na dół, `przerwa` — środkiem szczeliny przy brzegu B.
  // Odstęp klatek mierzy strona; zrzut zatrzymuje ją, więc klatki ze zrzutem się nie liczą.
  // (szczelina na e1: tam tor leży w płaszczyźnie gry, a zwykły lot trzyma wysokość)
  for (const [scena, r, kat, h, spad, v, s] of [['przelot', planeta === 'uranus' ? 2.0012 : 1.80, 90, 7500, 0.75, 700, 17], ['przerwa', 117680 / 60268, 0, 0, 0, 1000, 12]]) {
    if (!wyb.includes(scena)) continue;
    await js(`const P=h.pierscienie.lista().find(p=>p.id==='${planeta}'), E=h.pierscienie.punkt('${planeta}',${r},${kat},${h}), u=h.wnetrze.u, c=Math.sqrt(1-${spad ** 2});
      const t=${kat} ? P.e1.map(x=>-x) : P.e2, d=t.map((x,q)=>x*c-P.n[q]*${spad}), g=t.map((x,q)=>x*${spad}+P.n[q]*c), y=[g[1]*d[2]-g[2]*d[1],g[2]*d[0]-g[0]*d[2],g[0]*d[1]-g[1]*d[0]];
      const R=[d[0],y[0],g[0],d[1],y[1],g[1],d[2],y[2],g[2]];
      await h.wnetrze.F.reset(); await h.runFrames(30); h.ustaw({pauza:false,klawisze:[]});
      await h.wnetrze.F.ustawGracza(E[0]-u.X,E[1]-u.Y,E[2],Math.atan2(d[1],d[0]),d[0]*${v},d[1]*${v},d[2]*${v},R);
      h.kamera({tryb:'wolna',az:Math.atan2(-d[0],d[1])*180/Math.PI,kat:Math.min(86,Math.acos(-d[2])*180/Math.PI),przes:[g[0]*250,g[1]*250,g[2]*250],zoom:innerHeight/2600});
      h.ustaw({klawisze:['KeyW','ShiftLeft']}); await h.runFrames(20);
      window.__odst=[]; window.__zr=2; let o=performance.now(); const f=()=>{const n=performance.now(); if(window.__zr>0) window.__zr--; else window.__odst?.push([n-o,h.stats().klatka.cpuMs,h.wnetrze.fiz.pierscienie.zbite.size]); o=n; if(window.__odst) requestAnimationFrame(f);}; requestAnimationFrame(f)`);
    const slad = [], t1 = Date.now(); let i = 0;
    while (Date.now() - t1 < s * 1000) {
      await js(`const k=performance.now(); while(performance.now()-k<1500) await h.runFrames(3)`);
      const g = await js(`const p=h.wnetrze.fiz.gracz, b=p.model.bodies[0], l=h.wnetrze.fiz.pierscienie; return {...h.pierscienie.gdzie('${planeta}'), v:Math.round(Math.hypot(b.vel.x,b.vel.y,b.vel.z)), zbite:l.zbite.size, zyje:!p.zniszczony, bryly:h.pierscienie.stan().bryly?.narysowane}`);
      slad.push({ ...g, h: Math.round(g.h), r: +g.r.toFixed(5) });
      if (i % 2 === 0 || Math.abs(g.h) < 1500) { await js('window.__zr=99'); await zrzut(`${scena}-${String(i).padStart(2, '0')}`); await js('window.__zr=3'); }
      i++;
    }
    // [odstęp, praca strony, rozbite bryły] najdłuższych klatek: długa przy małej pracy strony to czekanie na kartę albo inne programy
    const kl = await js('const o=window.__odst.slice().sort((a,b)=>a[0]-b[0]), c=o.map(x=>x[1]).sort((a,b)=>a-b); window.__odst=null; h.ustaw({klawisze:[]}); return {n:o.length, med:+o[o.length>>1][0].toFixed(1), p99:+o[Math.floor(o.length*.99)][0].toFixed(1), stronaMed:+c[c.length>>1].toFixed(1), stronaP99:+c[Math.floor(c.length*.99)].toFixed(1), najdluzsze:o.slice(-6).map(x=>x.map(y=>+y.toFixed(0)))}');
    raport[scena] = { klatki: kl, slad }; console.log(scena, JSON.stringify(kl)); for (const q of slad) console.log('  ', JSON.stringify(q));
  }
  // Migotanie cienkich pierścieni: oko przesuwa się o ułamek piksela, a jasność tych samych miejsc nie powinna skakać.
  if (wyb.includes('migot')) {
    for (const [n, oko, cel, krok] of [['daleko', [4.2, 60, 2.6e7], [0, 0, 0], 3.5e4], ['srednio', [1.7, 90, 3e6], [1.95, 100, 0], 2e3], ['ostro', [2.2, 90, 3e5], [1.8, 110, 0], 2.5e3]])
      for (let i = 0; i < 8; i++) { await kadr([oko[0], oko[1], oko[2] + i * krok], cel); await zrzut(`m-${n}-${i}`); }
  }
  // TRAVEL TO spod Ziemi: koniec nad oświetloną stroną dysku, planeta i pierścienie w kadrze
  if (wyb.includes('podroz')) {
    await js(`await h.wnetrze.F.reset(); await h.runFrames(30); h.ustaw({pauza:false,klawisze:[]}); const k=h.kule().find(c=>c.id==='earth'); await h.ustawGracza('earth',-k.R*1.6,0,0,0); h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(30); await h.naped.lec('${planeta}')`);
    const t2 = Date.now(); let st = null;
    while (Date.now() - t2 < 200000) { st = await js('await h.runFrames(3); return h.naped.stan()'); if (!st?.podroz && Date.now() - t2 > 1500) break; }
    raport.podroz = { s: Math.round((Date.now() - t2) / 1000), dolot: st?.ostatniaPodroz?.id === planeta, ...await js(`return h.pierscienie.gdzie('${planeta}')`) };
    await zrzut('t1-przylot'); await js(`const P=h.pierscienie.lista().find(p=>p.id==='${planeta}'), c=h.stats().kamera.cel; h.kamera({tryb:'wolna',az:Math.atan2(-(P.x-c[0]),P.y-c[1])*180/Math.PI,kat:82,przes:[0,0,0],zoom:innerHeight/3600}); await h.runFrames(30)`);
    await zrzut('t2-widok'); console.log('podróż', JSON.stringify(raport.podroz)); if (!raport.podroz.dolot) zle++;
  }
  raport.stan = await js('const s=h.stats(); return {sync:s.pipelineSync, nazwy:s.pipelineSyncNazwy, bledy:s.bledy, uwagi:s.uwagi}');
  if (raport.stan.sync > 0 || raport.stan.bledy?.length) zle++;
} catch (e) { zle++; raport.wyjatek = String(e?.stack || e); console.error(raport.wyjatek); }
raport.logi = [...new Set(logs.errors())].slice(0, 12); if (raport.logi.length) { zle++; console.error(raport.logi.join('\n').slice(0, 3000)); }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
console.log('stan', JSON.stringify(raport.stan)?.slice(0, 1500));
await chrome.close(); await server.close();
process.exit(zle ? 1 : 0);
