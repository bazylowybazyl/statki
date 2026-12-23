// Gazowy olbrzym w PRAWDZIWEJ grze (układ dużych planet): widok z dolotu, zbliżenia aż do strefy lotu, ruch atmosfery, czas karty.
//   node scripts/webgpu/pasy-gra.mjs --cialo uranus [--out .tmp/uran/a] [--sceny dolot,blisko,biegun,ruch,czas,obrot] [--width 1920 --height 1080]
// dolot  — z 3 promieni od strony Słońca (okolica końca TRAVEL TO), z 6 promieni i zza terminatora
// blisko — nad miejscem na wprost z wysokości 1, 0,3 i 0,08 promienia (0,07 to granica strefy lotu), do tego widok ku horyzontowi
// biegun — kamera nad biegunem płn. (v = 1) i nad południkiem zerowym mapy, żeby wyszedł szew albo zmarszczki siatki
// pierscienie — cały dysk, z boku i znad bieguna; sześć kadrów przesuniętych o ułamek piksela (migotanie cienkich linii)
// ruch   — pięć zrzutów co 6 s z jednego miejsca
// czas   — karta na przemian z planetą i bez niej w tym samym kadrze, dolny kwartyl; do porównania inne planety (`--porownaj`)
// Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), id = args.cialo || 'uranus', out = args.out || `.tmp/${id}/a`, wyb = String(args.sceny || 'dolot,blisko,biegun').split(',');
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5671));
const chrome = await startChrome({ width: Number(args.width || 1920), height: Number(args.height || 1080) });
const { cdp } = chrome, logs = await attachLogs(chrome), raport = { cialo: id };
const js = (s, ms = 60000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const zrzut = async (n) => { await screenshotPng(cdp, join(out, n + '.png')); console.log('zrzut', n); };
let zle = 0;

/** Okręt w kierunku `[x, y, z]` sceny od środka ciała, `d` promieni od niego; kamera wolna patrzy w `cel` (promienie od środka ciała), okręt jest w kadrze kropką. */
const stan = async (kier, d, cel = [0, 0, 0], kto = id) => {
  const l = Math.hypot(...kier), [x, y, z] = kier.map((v) => v / l);
  await js(`const k=h.kule().find(c=>c.id==='${kto}'), R=k.R; await h.ustawGracza('${kto}',${x * d}*R,${y * d}*R,${z * d}*R,0); await h.runFrames(6);
    const v=[${[x, y, z].map((q, i) => cel[i] - q * d)}], m=Math.hypot(...v), az=Math.atan2(v[0],v[1])*180/Math.PI, kat=Math.acos(-v[2]/m)*180/Math.PI;
    h.kamera({tryb:'wolna',az:-az,kat,przes:[0,0,0],zoom:innerHeight/60000}); await h.runFrames(24)`);
};
const obrot = (v, k) => [v[0] * Math.cos(k) - v[1] * Math.sin(k), v[0] * Math.sin(k) + v[1] * Math.cos(k), v[2]];

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy${args.f2 ? '&' + args.f2 : ''}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 240000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Gra: ' + blad);
  raport.czasy = await js('return h.stats().czasy');
  await js("document.querySelectorAll('body > *').forEach(e=>{ if(e.id!=='gl') e.style.visibility='hidden'; }); h.ustaw({pauza:false})");
  for (const type of ['rawKeyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: 'h', code: 'KeyH', windowsVirtualKeyCode: 72 });   // ukryty interfejs
  const s = await js(`const k=h.kule(), a=k.find(c=>c.id==='${id}'), b=k.find(c=>c.id==='sun'); return [b.x-a.x, -(b.y-a.y), 0]`);
  const os = await js(`const e=window._entities.find(e=>e.name==='${id}'), q=e.mesh.quaternion, V=e.group.position.clone(); return V.set(0,1,0).applyQuaternion(q).toArray()`);
  Object.assign(raport, { slonce: s, os });

  if (wyb.includes('dolot')) {
    await stan(obrot(s, 0.12), 3); await zrzut('10-dolot-3R');
    await stan(obrot(s, 0.12), 6); await zrzut('11-dolot-6R');
    await stan([...obrot(s, 0.12).slice(0, 2), Math.hypot(s[0], s[1]) * 0.7], 3.4); await zrzut('12-z-gory-40st');
    await stan(obrot(s, -1.7), 3); await zrzut('13-terminator');
  }
  if (wyb.includes('blisko')) {
    const n = obrot(s, 0.5), l = Math.hypot(...n), p = n.map((v) => v / l);
    for (const [i, h] of [1, 0.3, 0.08].entries()) { await stan(p, 1 + h); await zrzut(`2${i}-blisko-${String(h).replace('.', '_')}`); }
    await stan(p, 1.08, [p[0] - p[1] * 0.45, p[1] + p[0] * 0.45, 0.1]); await zrzut('23-blisko-horyzont');
  }
  if (wyb.includes('biegun')) {
    await stan(os, 2.6); await zrzut('30-biegun');
    await stan(os, 1.25); await zrzut('31-biegun-blisko');
    // południk zerowy mapy (kierunek -X kuli) obrócony na stronę dnia
    const zero = await js(`const e=window._entities.find(e=>e.name==='${id}'), P=e.group.position.clone(); let naj=-9, kat=0;
      for(let a=0;a<6.28;a+=0.05){ e._spinY=a; e._orient(null); const w=P.set(-1,0,0).applyQuaternion(e.mesh.quaternion), d=(w.x*${s[0]}+w.y*${s[1]})/${Math.hypot(...s)}; if(d>naj){naj=d;kat=a;} }
      e._spinY=kat; e._orient(null); return e.group.position.clone().set(-1,0,0).applyQuaternion(e.mesh.quaternion).toArray()`);
    await stan(zero, 1.5); await zrzut('32-poludnik-zerowy');
  }
  if (wyb.includes('pierscienie')) {
    await stan(obrot(s, 0.12), 5); await zrzut('50-pierscienie-5R');
    await stan(obrot(s, -0.9), 3.2, [0, 0, 0.6]); await zrzut('51-pierscienie-bok');
    await stan(os, 6.5); await zrzut('52-pierscienie-z-bieguna');
    // migotanie: sześć zrzutów z kamerą przesuniętą o ułamek piksela
    for (let i = 0; i < 6; i++) { await stan(obrot(s, 0.12 + i * 0.00004), 5); await zrzut(`53-migotanie-${i}`); }
  }
  if (wyb.includes('ruch')) {
    await stan(obrot(s, 0.12), 2.6);
    for (let i = 0; i < 5; i++) { await zrzut(`40-ruch-${i}`); if (i < 4) await js('const t=performance.now(); while(performance.now()-t<6000) await h.runFrames(3)'); }
  }
  if (wyb.includes('czas')) {
    raport.czas = {};
    // najwyżej cztery klatki w kolejce karty (jak `uklad-gra.mjs`)
    await js(`const q=window.Core3D.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[];
      window.requestAnimationFrame=f=>raf(async()=>{ if(konce.length>=4) await konce.shift(); const p=window.Core3D.gpuFrameId; f(performance.now()); if(window.Core3D.gpuFrameId!==p) konce.push(q.onSubmittedWorkDone()); }); await h.runFrames(10)`);
    for (const kto of String(args.porownaj || `${id},saturn,mars`).split(',')) for (const [n, kier, d] of [['3R', 0.12, 3], ['0,08R', 0.5, 1.08]]) {
      const ku = await js(`const k=h.kule(), a=k.find(c=>c.id==='${kto}'), b=k.find(c=>c.id==='sun'); return [b.x-a.x, -(b.y-a.y), 0]`);
      await stan(obrot(ku, kier), d, [0, 0, 0], kto);
      raport.czas[`${kto} ${n}`] = await js(`const C=window.Core3D; C.gpuTimerSampleEvery=1; const m=window._entities.find(e=>e.name==='${kto}').mesh, w={z:[],bez:[]}, okna=[];
        for(let r=0;r<8;r++) for(const k of ['z','bez']){ m.visible=k==='z'; await h.runFrames(3); const od=C.gpuFrameId; await h.runFrames(8); okna.push([k,od,C.gpuFrameId]); }
        // -2 = znaczniki tej klatki jeszcze nie wróciły z karty
        const kres=performance.now()+15000; while(C.gpuFrameMsOf(okna.at(-1)[2]-1)===-2 && performance.now()<kres) await h.runFrames(4);
        for(const [q,a,b] of okna) for(let i=a+1;i<b;i++){ const t=C.gpuFrameMsOf(i); if(t>=0) w[q].push(t); }
        m.visible=true; C.gpuTimerSampleEvery=4; const q=a=>+(a.sort((x,y)=>x-y)[a.length>>2]??-1).toFixed(3); return {klatka:q(w.z), planeta:+(q(w.z)-q(w.bez)).toFixed(3), probek:w.z.length}`);
    }
    console.log('czas karty [ms]', JSON.stringify(raport.czas));
  }
  const st = await js('return h.stats()');
  raport.sync = st.pipelineSync; raport.syncNazwy = st.pipelineSyncNazwy; raport.bledy = [...new Set([...st.bledy, ...logs.errors()])];
  if (raport.sync) { zle++; console.error('pipeline w klatce:', raport.sync, raport.syncNazwy); }
  if (raport.bledy.length) { zle++; console.error(raport.bledy.slice(0, 8).join('\n')); }
} catch (e) {
  zle++;
  console.error(e, logs.errors().slice(0, 8));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
process.exit(zle ? 1 : 0);
