// Neptun w PRAWDZIWEJ grze (gra.html, duży układ): tarcza od strony Słońca, Wielka Ciemna Plama z góry i ukośnie z wysokości strefy lotu,
// ruch chmur, czas karty na tle sąsiadów w tym samym kadrze.
//   node scripts/webgpu/lodowe-gra.mjs [--out .tmp/lodowe/gra] [--sceny tarcza,ksiezyce,pierscienie,plama,ukos,strefa,ruch,noc,koszt] [--width 1600 --height 900]
// Kod wyjścia 1: błąd konsoli albo pipeline kompilowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const a = parseArgs(), out = a.out || '.tmp/lodowe/gra', sceny = String(a.sceny || 'tarcza,ksiezyce,plama,ukos,strefa,ruch,noc,koszt').split(',');
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(a.port || 5671));
const chrome = await startChrome({ width: Number(a.width || 1600), height: Number(a.height || 900) });
const { cdp } = chrome, logs = await attachLogs(chrome);
const js = (s, ms = 90000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const zrzut = async (n) => { await screenshotPng(cdp, join(out, n + '.png')); await js('await h.runFrames(2)'); };
const raport = {};
let zle = 0;

// Okręt w kierunku `n` od środka ciała, `odl` w promieniach. Oko w kierunku `o` od okrętu (scena), kadr `pole` metrów przy okręcie.
const POMOC = `const W=window.__lod={
  siatka: () => window._entities.find(e=>e.name==='neptune')?.mesh ?? null,
  kier(lat,u){ const f=u*2*Math.PI, c=Math.cos(lat*Math.PI/180), m=W.siatka(), V=m.position.constructor; m.updateWorldMatrix(true,false);
    return new V(-Math.cos(f)*c, Math.sin(lat*Math.PI/180), Math.sin(f)*c).transformDirection(m.matrixWorld); },
  plama(i=0){ const m=W.siatka(), A=m.material.uniforms.lodowyWiry.value[i*3], B=m.material.uniforms.lodowyWiry.value[i*3+1];
    return W.kier((A.y-0.5)*180, A.x+m.material.uniforms.lodowyPasy.value[B.w].y); },
  slonce(id){ const k=h.kule(), c=k.find(q=>q.id===id), s=k.find(q=>q.id==='sun'), V=W.siatka().position.constructor; return new V(s.x-c.x, c.y-s.y, 0).normalize(); },
  async stan(id,n,odl,o,pole,klatki=24){ const c=h.kule().find(q=>q.id===id), d=c.R*odl; await h.ustawGracza(id,n.x*d,n.y*d,n.z*d,0); await h.runFrames(6);
    h.kamera({tryb:'wolna',az:-Math.atan2(-o.x,-o.y)*180/Math.PI,kat:Math.min(88,Math.acos(Math.max(-1,Math.min(1,o.z)))*180/Math.PI),przes:[0,0,0],zoom:innerHeight/pole}); await h.runFrames(klatki); }
}; return !!W.siatka()`;
const koszt = () => js(`const C=window.Core3D, od=C.gpuFrameId; await h.runFrames(90); const g=[]; for(let i=od;i<C.gpuFrameId;i++){const t=C.gpuFrameMsOf(i); if(t>=0) g.push(t);}
  g.sort((x,y)=>x-y); return +(g[g.length>>2]??-1).toFixed(2)`);
/** Tarcza ciała z 3 promieni, od strony Słońca z odchyleniem `kat` [°]. */
const tarcza = (id, kat = 40, odl = 3) => js(`const W=window.__lod, s=W.slonce('${id}'), k=${kat}*Math.PI/180, V=s.constructor;
  const n=new V(s.x*Math.cos(k)-s.y*Math.sin(k), s.x*Math.sin(k)+s.y*Math.cos(k), 0.55).normalize(); await W.stan('${id}', n, ${odl}, n, 60000)`);

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 300000)) throw new Error('Gra nie wystartowała');
  raport.wczytanie = await js('return h.stats().czasy');
  if (!await js(POMOC)) throw new Error('Brak kuli z grafem „lodowy”');
  await js("document.body.classList.add('bez-hud'); await h.ustawGracza('neptune',4e7,0,0,0); await h.runFrames(60)");
  for (const s of sceny) {
    if (s === 'tarcza') { await tarcza('neptune'); await zrzut('tarcza'); }
    if (s === 'ksiezyce') { await tarcza('neptune', 25, 6.2); await zrzut('ksiezyce'); }
    // Pierścienie: z boku od strony Słońca, łuki Adamsa pod Słońce (pył świeci w przód) i skos znad dysku.
    if (s === 'pierscienie') for (const [n, kat, z, odl] of [['pier-bok', 35, 0.5, 5.4], ['pier-pod-slonce', 150, 0.35, 5.4], ['pier-skos', 60, 0.12, 3.4]]) {
      await js(`const W=window.__lod, s=W.slonce('neptune'), k=${kat}*Math.PI/180, V=s.constructor, n=new V(s.x*Math.cos(k)-s.y*Math.sin(k), s.x*Math.sin(k)+s.y*Math.cos(k), ${z}).normalize(); await W.stan('neptune', n, ${odl}, n, 60000)`);
      await zrzut(n);
    }
    if (s === 'noc') { await tarcza('neptune', 115); await zrzut('noc'); }
    if (s === 'plama') { await js("const W=window.__lod, n=W.plama(); await W.stan('neptune',n,1.9,n,60000)"); await zrzut('plama'); }
    if (s === 'ukos' || s === 'strefa') await js(`const W=window.__lod, p=W.plama(), V=p.constructor, os=W.kier(-89.9,0), t=new V().crossVectors(os,p).normalize(), n=p.clone().addScaledVector(os,${s === 'ukos' ? 0.42 : 0.16}).normalize();
      const o=n.clone().multiplyScalar(${s === 'ukos' ? 0.42 : 0.75}).addScaledVector(os,0.9).addScaledVector(t,0.25).normalize(); await W.stan('neptune',n,${s === 'ukos' ? 1.12 : 1.072},o,12000)`).then(() => zrzut(s));
    if (s === 'ruch') for (let i = 0; i < 3; i++) { if (!i) await js("const W=window.__lod, n=W.plama(); await W.stan('neptune',n,2.2,n,60000)"); else await js('const t=performance.now(); while(performance.now()-t<9000) await h.runFrames(3)'); await zrzut('ruch' + i); }
    if (s === 'koszt') {
      const w = raport.koszt = {};
      for (let r = 0; r < 2; r++) for (const id of ['neptune', 'uranus', 'saturn', 'mars']) { await tarcza(id, 40, 1.9); (w[id] ??= []).push(await koszt()); }
      await js("const W=window.__lod, n=W.plama(); await W.stan('neptune',n,1.07,n,2500)"); w.neptunStrefa = await koszt();
    }
  }
  const s = await js('return h.stats()');
  raport.sync = s.pipelineSync; raport.nazwy = s.pipelineSyncNazwy; raport.bledy = [...new Set([...s.bledy, ...logs.errors()])].slice(0, 12);
  if (raport.sync || raport.bledy.length) zle = 1;
} catch (e) { zle = 1; raport.blad = String(e); raport.bledy = logs.errors().slice(0, 12); }
console.log(JSON.stringify(raport));
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await chrome.close(); await server.close();
process.exit(zle);
