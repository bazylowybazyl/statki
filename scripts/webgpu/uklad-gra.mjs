// Układ dużych planet w PRAWDZIWEJ grze (gra.html, F2 → „Układ Słoneczny”): start przy Ziemi, widoki ciał i podróże TRAVEL TO.
//   node scripts/webgpu/uklad-gra.mjs [--uklad duzy|dzisiejszy] [--out .tmp/duzy-uklad/a] [--sceny start,ciala,podroze]
//     [--cele mars,mercury,luna] [--lot ziemiaSol] [--f2 id=wartosc,…] [--width 1600 --height 900]
// start   — kadr gry, cała kula ciała startu, widok ku Słońcu; czas klatki i karty (mediana 90 klatek)
// tarcze  — ciała z `--cele` widziane ze startu gry (tysiące kilometrów, bliska płaszczyzna kamery przy okręcie): kadr i miejsce
//           tarczy w pikselach (raport). Tu widać błędy głębi między kulą planety a jej chmurami
// ciala   — każde ciało z odległości 3 promieni od strony Słońca (okręt przestawiony, bez podróży)
// podroze — po kolei TRAVEL TO do `--cele` ze startu: czas, błąd dolotu, wysokość nad płaszczyzną, kadr przylotu; `start` to
//           miejsce przed bramą ringu Terra Novy
// ring    — ring Terra Novy przy Ziemi (z `--uklad dzisiejszy --lot ring` nad Planetą 21): miejsce startu, lot na W, powrót przez F9
//           i podejścia z F2 (`--podejscia`)
// ladowania — po kolei do `--cele` (domyślnie venus,mars,mercury,luna,earth) bez przeładowania: TRAVEL TO, dane terenu w locie,
//           Spacja, F do przyziemienia, zrzuty nad gruntem i na gruncie; najdłuższe klatki podróży i zejścia. Ciało bez terenu
//           (Jowisz) to sam lot, do porównania klatek. Z `--uklad dzisiejszy --lot mars --cele mars` samo zejście
// namiar  — prawdziwa mysz: przytrzymana na grocie albo tarczy ciała wybiera cel podróży, prawy klik uruchamia lot; radar i podpisy
// Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce, podróż bez przylotu.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/duzy-uklad/a', wyb = String(args.sceny || 'start,ciala,podroze').split(',');
mkdirSync(out, { recursive: true });
// Vite dopiero po miejscu dla Chrome: w kolejce czeka się nawet godzinę, a serwer nie obserwuje plików zmienianych w tym czasie.
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
const { server, base } = await startVite(Number(args.port || 5641));
const { cdp } = chrome, logs = await attachLogs(chrome);
const js = (s, ms = 90000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
// Zrzut zatrzymuje stronę, więc pomiar przestojów klatek pomija klatkę, w której wypadł.
const zrzut = async (n) => { await js('if(window.__kl) window.__kl.zrzut=1'); await screenshotPng(cdp, join(out, n + '.png')); await js('await h.runFrames(2); if(window.__kl) window.__kl.zrzut=0'); };
const raport = { sceny: {} };
let zle = 0;

/** Kadr wolnej kamery: `pole` — wysokość kadru w metrach przy okręcie, az / kat w stopniach. */
const kadr = (az, kat, pole) => js(`h.kamera({tryb:'wolna',az:${az},kat:${kat},przes:[0,0,0],zoom:innerHeight/${pole}}); await h.runFrames(30)`);
/** Kamera za okrętem ku ciału `id` (wolna, patrzy w jego stronę). `poziomo` — kąt od pionu. */
async function kuCialu(id, pole, kat = 84) {
  if (!raport.kule.some((k) => k.id === id)) return false;     // dzisiejszy układ nie ma osobnej Luny
  const az = await js(`const k=h.kule().find(c=>c.id==='${id}'), s=h.stats(), p=s.kamera.cel; return Math.atan2(k.x-p[0], -k.y-p[1])*180/Math.PI`);
  await js(`h.kamera({tryb:'wolna',az:${-az},kat:${kat},przes:[0,0,0],zoom:innerHeight/${pole}}); await h.runFrames(30)`);
  return true;
}
const klatka = () => js(`const C=window.Core3D, od=C.gpuFrameId, cpu=[]; let t0=performance.now();
  for(let i=0;i<90;i++){ await h.runFrames(1); cpu.push(h.stats().klatka.cpuMs); }
  const g=[]; for(let i=od;i<C.gpuFrameId;i++){const t=C.gpuFrameMsOf(i); if(t>=0) g.push(t);} const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
  return {gpu: g.length?+med(g).toFixed(2):null, cpu:+med(cpu).toFixed(2), rysunki:h.stats().klatka.rysunki}`);

/** Pamięć karty zajęta przez tekstury i bufory gry oraz sterta strony [MiB]. three nie liczy bajtów, więc liczą je zaczepy WebGPU. */
const ZACZEPY = `(() => { const P = window.__pamiec = { tekstury: 0, bufory: 0 }, D = GPUDevice.prototype;
  const bajty = f => f.startsWith('bc1') || f.startsWith('bc4') ? 0.5 : f.startsWith('bc') ? 1 : { r8unorm: 1, rg8unorm: 2, r16float: 2, depth16unorm: 2,
    rg16float: 4, r32float: 4, rgba8unorm: 4, 'rgba8unorm-srgb': 4, bgra8unorm: 4, rg32float: 8, rgba16float: 8, rgba32float: 16 }[f] ?? 4;
  const ile = t => { let s = 0; for (let m = 0; m < t.mipLevelCount; m++) s += Math.max(1, t.width >> m) * Math.max(1, t.height >> m) * (t.dimension === '3d' ? Math.max(1, t.depthOrArrayLayers >> m) : t.depthOrArrayLayers); return s * bajty(t.format) * t.sampleCount; };
  for (const [utworz, klasa, pole, miara] of [['createTexture', GPUTexture, 'tekstury', ile], ['createBuffer', GPUBuffer, 'bufory', b => b.size]]) {
    const dawne = D[utworz], usun = klasa.prototype.destroy, zywe = new WeakMap();
    D[utworz] = function (o) { const r = dawne.call(this, o), n = miara(r); zywe.set(r, n); P[pole] += n; return r; };
    klasa.prototype.destroy = function () { P[pole] -= zywe.get(this) ?? 0; zywe.delete(this); return usun.call(this); };
  } })()`;
const pamiec = () => js('const P=window.__pamiec, M=1048576; return {tekstury:Math.round(P.tekstury/M), bufory:Math.round(P.bufory/M), strona:Math.round(performance.memory.usedJSHeapSize/M)}');

try {
  const f2 = args.f2 ? '&' + String(args.f2).split(',').map((p) => p.split('=').map(encodeURIComponent).join('=')).join('&') : '';
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ZACZEPY });
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=${args.uklad || 'duzy'}${args.lot ? '&planeta21=' + args.lot : ''}${f2}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 300000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Gra: ' + blad);
  raport.wczytanie = { s: (Date.now() - t0) / 1000, czasy: await js('return h.stats().czasy') };
  console.log('wczytane', JSON.stringify(raport.wczytanie));
  // najwyżej cztery klatki w kolejce karty (jak `mars-gra.mjs`)
  await js(`const q=window.Core3D.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[]; let ost=0;
    window.requestAnimationFrame=f=>raf(async t=>{ if(konce.length>=4) await konce.shift(); const z=${Number(args.przerwa ?? 8)}+ost-performance.now();
      if(z>0) await new Promise(r=>setTimeout(r,z)); ost=performance.now(); const p=window.Core3D.gpuFrameId; f(performance.now());
      if(window.Core3D.gpuFrameId!==p) konce.push(q.onSubmittedWorkDone()); }); await h.runFrames(10)`);
  raport.kule = await js('return h.kule()');
  raport.pamiec = await pamiec(); console.log('pamięć', JSON.stringify(raport.pamiec));

  if (wyb.includes('tarcze')) {
    const w = raport.sceny.tarcze = {};
    // Bez okrętu, bo kamera przy nim siedzi w kadłubie. `--wysoko <km>` przenosi oko nad biegun Ziemi, żeby ring nie zasłaniał tarcz.
    await js('h.pokazGracza(false)');
    if (args.wysoko) await js(`await h.ustawGracza('earth',0,0,${Number(args.wysoko) * 1000}); await h.runFrames(30)`);
    for (const id of String(args.cele || 'venus,mars,earth').split(',')) {
      const wDol = args.wysoko ? await js(`const s=h.stats().kamera.cel, k=h.kule().find(c=>c.id==='${id}'); return Math.atan2(Math.hypot(k.x-s[0],-k.y-s[1]), s[2])*180/Math.PI`) : 88;
      if (!await kuCialu(id, 1000, wDol)) continue;
      await js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyH',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyH',bubbles:true})); await h.runFrames(6)");
      w[id] = await js(`const k=h.kule().find(c=>c.id==='${id}'), c=window.Core3D.cameraPersp, V=c.position.constructor, p=new V(k.x,-k.y,0), d=c.position.distanceTo(p), q=p.clone().project(c);
        return {x:Math.round((q.x+1)/2*innerWidth), y:Math.round((1-q.y)/2*innerHeight), r:Math.round(k.R/d*innerHeight/2/Math.tan(c.fov*Math.PI/360)), km:Math.round(d/1000), near:+c.near.toFixed(1), przod:q.z<1}`);
      console.log('tarcza', id, JSON.stringify(w[id]));
      await zrzut('40-tarcza-' + id);
      await js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyH',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyH',bubbles:true})); await h.runFrames(2)");
    }
    await js('h.pokazGracza(true)');
  }
  if (wyb.includes('start')) {
    const w = raport.sceny.start = {};
    await zrzut('01-start'); w.gra = await klatka();
    const R = await js("return h.kule().find(k=>k.id==='earth').R");
    await kadr(0, 0, R * 3.2); await zrzut('02-ziemia-z-gory'); w.kula = await klatka();
    await kuCialu('sun', 9000); await zrzut('03-ku-sloncu'); w.slonce = await klatka();
    if (await kuCialu('luna', 9000)) await zrzut('04-ku-lunie');
    if (await kuCialu('mars', 9000)) await zrzut('05-ku-marsowi');
    await js("h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(20)");
    console.log('start', JSON.stringify(w));
  }
  if (wyb.includes('ciala')) {
    const w = raport.sceny.ciala = {};
    for (const id of String(args.ciala || 'mercury,venus,earth,luna,mars,jupiter,saturn,uranus,neptune,sun').split(',')) {
      const k = await js(`return h.kule().find(c=>c.id==='${id}')`);
      if (!k) continue;
      // od strony Słońca z lekkim odchyleniem (widać terminator); Słońce — od strony Ziemi
      const cel = raport.kule.find((c) => c.id === (id === 'sun' ? 'earth' : 'sun'));
      let kx = cel.x - k.x, ky = -(cel.y - k.y); const l = Math.hypot(kx, ky), c = Math.cos(0.7), s = Math.sin(0.7);
      [kx, ky] = [(kx * c - ky * s) / l, (kx * s + ky * c) / l];
      const d = k.R * (id === 'sun' ? 4 : 3);
      await js(`h.ustaw({pauza:false}); await h.ustawGracza('${id}',${kx * d},${ky * d},0,0); await h.runFrames(10)`);
      await kuCialu(id, 6000, 86); await zrzut('10-' + id); w[id] = await klatka();
      console.log(id, JSON.stringify(w[id]));
    }
  }
  if (wyb.includes('ring')) {
    const w = raport.sceny.ring = {};
    // miejsce okrętu względem ringu: od osi kanału i nad płaszczyzną [m]
    const miejsce = () => js(`const s=h.stocznia.stan(), p=h.wnetrze.fiz.gracz.model.bodies[0].pos, u=h.wnetrze.u, x=u.X+p.x-s.srodekRingu.x, y=u.Y+p.y-s.srodekRingu.y;
      return {bok:Math.round(Math.hypot(x,y)-s.orbita.r), z:Math.round(p.z), x:Math.round(p.x), y:Math.round(p.y)}`);
    w.promien = await js('return h.stocznia.stan().orbita.r');
    w.start = await miejsce(); await zrzut('50-ring-start'); w.klatkaStartu = await klatka();
    await js("h.ustaw({klawisze:['KeyW']}); const t=performance.now(); while(performance.now()-t<14000) await h.runFrames(3)");
    w.wlot = await miejsce(); await zrzut('51-ring-wlot');
    await js("h.ustaw({klawisze:[]}); await h.runFrames(4)");
    for (const type of ['rawKeyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: 'F9', code: 'F9', windowsVirtualKeyCode: 120 });
    await js('const t=performance.now(); while(performance.now()-t<4000) await h.runFrames(3)');
    w.poF9 = await miejsce(); await zrzut('52-ring-f9');
    const odStartu = (p) => Math.hypot(p.x - w.start.x, p.y - w.start.y);
    if (odStartu(w.poF9) > 60 || odStartu(w.wlot) < 1000) { zle++; console.error('ring: wlot albo F9', JSON.stringify(w)); }
    for (const id of String(args.podejscia || 'TUNEL,DZIELNICA,PANORAMA,ORBITA,NOC').split(',').filter(Boolean)) {
      await js(`h.przelaczniki.ustaw('podejscieC','${id}'); const t=performance.now(); while(performance.now()-t<5000) await h.runFrames(3)`);
      w[id] = { ...await miejsce(), ...await klatka() }; await zrzut('53-ring-' + id);
    }
    await js("h.przelaczniki.ustaw('podejscieC','BRAMA'); await h.runFrames(60)");
    console.log('ring', JSON.stringify(w));
  }
  if (wyb.includes('podroze')) {
    const w = raport.sceny.podroze = [];
    if (wyb.includes('ciala')) { await js('await h.reset(); await h.runFrames(20)'); }
    for (const id of String(args.cele || 'mars,mercury,luna,venus,jupiter,earth').split(',')) {
      await js("h.ustaw({pauza:false,klawisze:[]}); h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(10)");
      const przed = await js('return h.stats().pipelineSync');
      await js(`await h.naped.lec('${id}')`);
      const zrobione = new Set(), t = Date.now(); let st = null;
      while (Date.now() - t < 240000) {
        st = await js('await h.runFrames(3); return h.naped.stan()');
        const e = st?.podroz?.etap;
        if (e === 'skok' && st.warp.speed > st.warp.cruise * 0.7 && !zrobione.has('skok')) { zrobione.add('skok'); await zrzut(`20-${id}-1-skok`); }
        if (e === 'rampa' && !zrobione.has('rampa' + st.podroz.i)) { zrobione.add('rampa' + st.podroz.i); await zrzut(`20-${id}-2-wyjscie${st.podroz.i}`); }
        if (!st?.podroz && Date.now() - t > 1500) break;
      }
      const poz = await js(`const p=h.wnetrze.fiz.gracz.model.bodies[0].pos, k=h.naped.celeSwiata().find(c=>c.id==='${id}');
        return {z:p.z, nad:Math.sqrt((p.x-k.x)**2+(p.y-k.y)**2+(p.z-(k.z||0))**2)-k.R}`);
      const o = st?.ostatniaPodroz, r = { id, czas: o?.czas, blad: o?.blad, skoki: o?.skoki, ...poz, sync: (await js('return h.stats().pipelineSync')) - przed, dolot: o?.id === id };
      await zrzut(`20-${id}-3-przylot`);
      await kuCialu(id === 'start' ? 'earth' : id, 9000, 78); await zrzut(`20-${id}-4-widok`);
      w.push(r); console.log('podróż', JSON.stringify(r));
      if (!r.dolot) zle++;
    }
  }
  if (wyb.includes('namiar')) {
    const w = raport.sceny.namiar = [];
    const mysz = (type, x, y, button = 'none', buttons = 0) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: button === 'none' ? 0 : 1 });
    for (const [widok, id] of [['gra', 'mars'], ['gra', 'mercury'], ['gra', 'jupiter'], ['wolna', 'luna'], ['wolna', 'earth']].filter(([, id]) => !args.cele || String(args.cele).split(',').includes(id))) {
      if (widok === 'gra') await js("h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(40)"); else await kuCialu(id, 6000);
      const q = await js(`return h.interfejs.stan().ciala.rzuty.find(r=>r.id==='${id}')`), r = { id, widok, tarcza: q?.rp, wKadrze: q?.wKadrze };
      // tarcza większa od ekranu: jej środek bywa poza kadrem, więc kursor idzie w pustą część kadru
      const p = q && (q.kraw ?? (q.rp > 1000 ? await js('return {x:Math.round(innerWidth*0.4),y:Math.round(innerHeight*0.25)}') : q));
      if (p) {
        await mysz('mouseMoved', p.x + 3, p.y); await mysz('mouseMoved', p.x, p.y);
        const t1 = Date.now();
        while (Date.now() - t1 < 5000 && !r.wybrany) { const s = await js('await h.runFrames(4); return h.interfejs.stan().ciala'); r.wybrany = s.wybrany === id; r.kandydat = s.kandydat; }
        r.radar = await js('const s=h.interfejs.radar3d?.stan?.(); return s && s.teren');
        await zrzut('40-namiar-' + id);
        if (r.wybrany) {
          await mysz('mousePressed', p.x, p.y, 'right', 2); await mysz('mouseReleased', p.x, p.y, 'right', 0);
          r.lot = await js("await h.runFrames(12); const c=h.naped.stan()?.podroz?.cel?.id; h.naped.przerwij(); await h.runFrames(30); return c");
        }
      }
      r.ok = r.wybrany && r.lot === id; if (!r.ok) zle++;
      w.push(r); console.log('namiar', JSON.stringify(r));
    }
  }
  if (wyb.includes('ladowania')) {
    const w = raport.sceny.ladowania = [];
    // najdłuższe odstępy klatek: [ms, z tego długie zadanie wątku strony, etap podróży, etap wymiany, wysokość nad gruntem, sekunda]
    const przestoje = (ile) => js(`const K=window.__kl; await new Promise(r=>setTimeout(r,60)); return K.max.map(([d,e,p,nad,s,a,b])=>[d,Math.round(K.zadania.reduce((m,[x,y])=>Math.max(m,Math.min(b,y)-Math.max(a,x)),0)),e,p,nad,s]).sort((x,y)=>y[0]-x[0]).slice(0,${ile})`);
    await js("window.__kl={od:performance.now(),max:[],zadania:[],ost:0}; new PerformanceObserver(l=>{for(const e of l.getEntries()) window.__kl.zadania.push([e.startTime,e.startTime+e.duration])}).observe({entryTypes:['longtask']}); const f=t=>{const K=window.__kl, d=t-K.ost; if(K.ost && d>40 && !K.zrzut) K.max.push([Math.round(d), h.naped.stan()?.podroz?.etap ?? 'lot', h.planeta21.wymiana()?.wToku?.praca ?? '', Math.round(h.planeta21.stan()?.nad ?? -1), Math.round((performance.now()-K.od)/100)/10, performance.now()-d, performance.now()]); K.ost=t; requestAnimationFrame(f)}; requestAnimationFrame(f)");
    for (const id of String(args.cele || 'venus,mars,mercury,luna,earth').split(',')) {
      const r = { id }, t0 = Date.now(), teren = ['mars', 'venus', 'mercury', 'luna', 'earth'].includes(id);
      await js("window.__kl.max.length=0; h.ustaw({pauza:false,klawisze:[]}); h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(10)");
      const przed = await js('return h.stats().pipelineSync');
      await js(`await h.naped.lec('${id}')`);
      let gotowe = null, dolot = null;
      while (Date.now() - t0 < 200000 && !((gotowe || !teren) && dolot)) {
        const s = await js('await h.runFrames(3); return {w:h.planeta21.wymiana(), p:!!h.naped.stan()?.podroz, a:!!h.planeta21.stan()}');
        if (!gotowe && (!s.w || s.w.aktywna === id)) gotowe = (Date.now() - t0) / 1000;
        if (!dolot && !s.p && Date.now() - t0 > 1500) dolot = (Date.now() - t0) / 1000;
      }
      r.dane = gotowe; r.dolot = dolot; r.sync = (await js('return h.stats().pipelineSync')) - przed;
      r.pamiecDolot = await pamiec();
      r.przestoje = await przestoje(12);
      await js("await h.runFrames(20)"); await zrzut(`30-${id}-1-orbita`);
      if (!teren) { w.push(r); console.log('lot', JSON.stringify(r)); if (!dolot) zle++; continue; }
      // po dolocie dziób celuje w planetę: Spacja wyrównuje, potem F z dopalaczem do przyziemienia; nad gruntem kamera z boku
      for (const type of ['rawKeyDown', 'keyUp']) { await cdp.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); await js('await h.runFrames(4)'); }
      await js("window.__kl.max.length=0; const t=performance.now(); while(performance.now()-t<12000 && Math.abs(h.planeta21.stan()?.kat ?? 0)>0.02) await h.runFrames(3)");
      await js("h.ustaw({klawisze:['KeyF','ShiftLeft']})");
      let s = null, nisko = false; const t1 = Date.now();
      while (Date.now() - t1 < 260000) {
        s = await js('await h.runFrames(3); return h.planeta21.stan()');
        if (s && !nisko && s.nad < 9000) { nisko = true; await js("h.kamera({tryb:'wolna',az:20,kat:68,przes:[0,0,0],zoom:innerHeight/5200}); await h.runFrames(8)"); await zrzut(`30-${id}-2-podejscie`); }
        if (s?.naGruncie || s?.rozbity) break;
      }
      await js("h.ustaw({klawisze:[]}); h.kamera({tryb:'wolna',az:35,kat:80,przes:[0,0,0],zoom:innerHeight/1400}); await h.runFrames(80)");
      await zrzut(`30-${id}-3-grunt`);
      s = await js('return h.planeta21.stan()');
      Object.assign(r, { naGruncie: !!s?.naGruncie, rozbity: !!s?.rozbity, powod: s?.powod, zejscie: (Date.now() - t1) / 1000, klatka: await klatka() });
      r.pamiec = await pamiec();
      r.przestojeZejscia = await przestoje(8);
      if (r.rozbity) await js('await h.reset(); await h.runFrames(30)');     // wrak nie poleci dalej
      // start: chwila na R, dalej okręt przestawiony 400 km nad ciało, żeby nie czekać na całe wznoszenie
      await js("h.ustaw({klawisze:['KeyR','ShiftLeft']})");
      const t2 = Date.now();
      while (Date.now() - t2 < 20000) { s = await js('await h.runFrames(3); return h.planeta21.stan()'); if (!s || s.nad > 1500) break; }
      r.wzlot = +(s?.nad ?? 0).toFixed(0);
      await js(`h.ustaw({klawisze:[]}); const k=h.kule().find(c=>c.id==='${id}'); await h.ustawGracza('${id}',-k.R-400000,0,0,0); await h.runFrames(30)`);
      r.syncRazem = (await js('return h.stats().pipelineSync')) - przed;
      r.razem = (Date.now() - t0) / 1000;
      w.push(r); console.log('lądowanie', JSON.stringify(r));
      if (!r.naGruncie || r.syncRazem) zle++;
    }
  }
  const s = await js('return h.stats()');
  raport.sync = s.pipelineSync; raport.syncNazwy = s.pipelineSyncNazwy; raport.bledy = [...new Set([...s.bledy, ...logs.errors()])];
  if (raport.sync) { zle++; console.error('pipeline w klatce:', raport.sync, raport.syncNazwy); }
  if (raport.bledy.length) { zle++; console.error(raport.bledy.slice(0, 12).join('\n')); }
} catch (e) {
  zle++;
  console.error(e, logs.errors().slice(0, 12));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
process.exit(zle ? 1 : 0);
