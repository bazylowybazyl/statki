// node scripts/webgpu/atlas-planeta21.mjs --width 2611 --height 1279 [--podroz] [--lot]
// --chmury [--kontrola] [--kadry dolina,stok,front,bok,nisko,wejscie,wysoko,orbita]
// --chmury --kadry podejscie,gory60,gory100,goryBok --gory (dodatkowo zejście na sterach)
// --chmury --gory --lot przedłuża pomiar do dolnego pułapu nad górami.
// --chmury --ruch [--rozmiar] obraca kamerę i wraca do tej samej pozycji i fazy pogody.
// --chmury --zaslona --kadry podFrontem,wLawicy,przedFrontem porównuje ujęcia z okrętem i bez niego.
// --ladowanie [--kadry klapy,piasek,woda,laka,beczka,nurkowanie,szybowanie,dobieg,rozbicie,zderzenieWoda,skala] [--bezHud]
// --ladowanie --kadry przebicie porównuje lot i widok Y z ziemi z nienaruszoną chmurą.
// --ladowanie --lawica startuje jak z F2 nad lasem. --gaz mierzy też opływ, klapy i dysze.
// --oszczednie przy --ladowanie przepuszcza do 25 klatek/s przy testach obrazu podczas gry na tej samej karcie.
// --spoczynek czeka na ustanie ruchu, --poPozarze sprawdza wrak 42 s po uderzeniu.
// --ladowanie --podroz --kadry przylot sprawdza TRAVEL TO, utrzymanie dziobu i stery po skoku.
// --lot przedłuża go do przyziemienia i powrotu nad atmosferę, --powrot do Ziemi.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

// --kosmos mierzy te same pozycje i stery po włączeniu i wyłączeniu planety.
const args = parseArgs(), out = args.out || '.tmp/atlas21';
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5622);
let chrome, cdp, logs;
async function otworzPrzegladarke() {
  chrome = await startChrome({ width: Number(args.width || 1440), height: Number(args.height || 900) });
  cdp = chrome.cdp;
  logs = await attachLogs(chrome);
}
await otworzPrzegladarke();
const js = (s, ms = 60000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const raport = [];
async function kadr(nazwa, ile = 48) {
  const w = await js(`await h.runFrames(14);
    const C=window.Core3D, poczatek=C.gpuFrameId, t=window.__znacznikKarty();
    await h.runFrames(${ile});
    const koniec=C.gpuFrameId, stop=window.__znacznikKarty(), s=h.stats(), lot=h.planeta21.stan();
    const ms=((await stop)-(await t))/(koniec-poczatek);
    const probki=[];
    for (let i=poczatek; i<koniec; i++) {
      const koszt=C.gpuFrameMsOf(i);
      if (koszt>=0) probki.push(koszt);
    }
    probki.sort((a,b)=>a-b);
    const p=q=>+probki[Math.floor(q*probki.length)].toFixed(3);
    const gpuRazem=probki.length ? {n:probki.length,mediana:p(0.5),p95:p(0.95)} : null;
    return {ms,...s.klatka,klatki:koniec-poczatek,seria:ms>0 ? Math.round(1000/ms) : null,gpuRazem,lot,sync:s.pipelineSync,bledy:s.bledy}`);
  raport.push({ nazwa, ...w });
  console.log(nazwa, JSON.stringify(w).slice(0,600));
  await screenshotPng(cdp, join(out,nazwa+'.png'));
  assert.deepEqual(w.bledy, []);
}
async function sprawdzKompilacje() {
  const { pipelineSync, pipelineSyncNazwy } = await js('return h.stats()');
  if(pipelineSync>0) console.warn(JSON.stringify(await js(`const r=window.Core3D.warmup.stats;
    return {tarcze:r.lista.filter(x=>/tarcze/.test(x.nazwa)),bledy:r.bledy}`)));
  assert.equal(pipelineSync, 0, 'Kompilacje w grze ' + JSON.stringify(pipelineSyncNazwy));
}
async function uruchom(tryb) {
  await cdp.send('Page.navigate', { url: base + '/gra.html?ukladPlanet=dzisiejszy&planeta21=' + tryb });
  assert(await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 200000), 'Start gry');
  assert.equal(await js('return h.error'),null);
  await js(`const device=window.Core3D.renderer.backend.device;
    window.__bledyChmur=[];
    device.addEventListener('uncapturederror', e=>window.__bledyChmur.push(e.error.message));
    const q=device.queue;
    window.__znacznikKarty=()=>q.onSubmittedWorkDone().then(()=>performance.now())`);
  assert.equal(await js("return h.naped.cele().some(c=>c.id==='planeta21')"),tryb !== 'wyl');
  await ograniczKolejke();
  if(args.ladowanie){
    const w=await js(`const r=h.stats(), u=window.Core3D.warmup.stats;
      return {ms:r.czasy.ladowanieMs,flush:r.warmup?.flush,pipeline:r.pipelineSyncNazwy,
        tarcze:u.lista.filter(x=>/tarcze/.test(x.nazwa)).map(x=>[x.nazwa,x.siatki,x.t,x.ms]),bledy:u.bledy}`);
    console.log('Rozgrzewka',JSON.stringify(w));
  }
}
// Chrome bez VSync może wysłać setki klatek przed wynikiem z GPU. Ograniczamy
// tylko pętlę rysującą grę. Pozostałe wywołania rAF (three, narzędzia) nie
// zajmują kolejki. Dwa znaczniki ukończenia oddzielają serię od rozgrzewki.
async function ograniczKolejke() {
  await js(`const C=window.Core3D, q=C.renderer.backend.device.queue;
    const raf=window.__przywrocRaf=requestAnimationFrame.bind(window);
    const konce=[];
    const minMs=${args.ladowanie && args.oszczednie ? 40 : 0};
    let petla, ostatnia=0;
    window.requestAnimationFrame=f=>petla && petla!==f ? raf(f) : raf(async t=>{
      if(petla && petla!==f) return f(t);
      if(konce.length>=8) await konce.shift();
      if(minMs && petla){
        const zostalo=minMs+ostatnia-performance.now();
        if(zostalo>0) await new Promise(resolve=>setTimeout(resolve,zostalo));
        ostatnia=performance.now();
      }
      const przed=C.gpuFrameId;
      f(performance.now());
      if(C.gpuFrameId!==przed){
        petla=f;
        konce.push(q.onSubmittedWorkDone());
      }
    });
    await h.runFrames(10);
    if(!petla) throw Error('Brak klatek Core3D');
    await q.onSubmittedWorkDone()`);
}
async function kosmos() {
  let pozycja;
  for (const tryb of ['sol','wyl']) {
    // Przy dużym buforze po samej nawigacji GPU nadal trzymało
    // zasoby pierwszej gry. Każda seria zaczyna z pustym profilem.
    if (pozycja) {
      await chrome.close();
      await otworzPrzegladarke();
    }
    await uruchom(tryb);
    if (!pozycja) pozycja = await js(`const ks=h.kule(), p=ks.find(k=>k.id==='planeta21'), s=ks.find(k=>k.id==='sun');
      return {x:p.x-s.x,y:s.y-p.y,R:p.R}`);
    const {x,y,R} = pozycja;
    await js("await h.runFrames(540);h.ustaw({klawisze:['KeyR']})");
    await kadr(tryb+'-ziemia', 960);
    for (const [n,dy,az] of [['glob',3*R,180],['pas',-3*R,0]]) {
      await js(`h.ustaw({klawisze:[]});
        await h.ustawGracza('sun',${x},${y+dy},0,0);
        h.kamera({tryb:'wolna',kat:89,az:${az}});
        h.ustaw({klawisze:['KeyW']});
        await h.runFrames(540)`);
      await kadr(tryb+'-'+n, 960);
      const k=raport.at(-1);
      assert.ok(k.gpuRazem?.n>=100 && k.klatki>=960, 'Za mało ukończonych klatek ' + k.nazwa);
    }
    await sprawdzKompilacje();
    assert.deepEqual(await js('return window.__bledyChmur'), []);
    assert.deepEqual(logs.errors(), []);
  }
}
// Znacznik GPU dostajemy z opóźnieniem. Kojarzymy go z wysokością
// w chwili rysowania po numerze klatki Core3D, tak jak w panelu P.
async function zacznijZejscie(prog) {
  await js(`const C=window.Core3D, lot=[], wysokosc=new Float64Array(1024);
    const raf=window.__przywrocRaf;
    let kolejny=C.gpuFrameId;
    function mierz() {
      const s=h.planeta21.stan(), f=C.gpuFrameId-1;
      if(!s || f<0) return;
      wysokosc[f%1024]=s.h;
      while(kolejny<=f) {
        const ms=C.gpuFrameMsOf(kolejny);
        if(ms===-2) break;
        if(ms>=0) lot.push([wysokosc[kolejny%1024],ms]);
        kolejny++;
      }
      if(s.h>${prog} && s.zapas>30) raf(mierz);
    }
    window.__pomiarLotu=lot;
    raf(mierz);
    h.ustaw({pauza:false,klawisze:['KeyF','ShiftLeft']})`);
}

async function raportZejscia() {
  const probki = await js("return window.__pomiarLotu");
  writeFileSync(join(out, 'zejscie.json'), JSON.stringify(probki));
  for (const [dol,gora] of [[120000,135000],[85000,120000],[40000,85000],[12000,40000],[1240,12000],[600,1240]]) {
    const ms=probki.filter(([h])=>h>=dol && h<gora).map(([,t])=>t).sort((a,b)=>a-b);
    if(!ms.length) continue;
    const p=q=>+ms[Math.floor(q*ms.length)].toFixed(2);
    const wyn={nazwa:'lot-'+dol+'-'+gora,probki:ms.length,gpuMs:p(0.5),p95:p(0.95)};
    raport.push(wyn);
    console.log(wyn);
  }
}

// Ruch w obie strony i powrót do tej samej klatki. Pomiar obejmuje okna
// po bokach kadłuba. Pomijamy radar, celownik, silniki oraz animowane HUD-y.
async function obrot(nazwa, kat, chmury, poleWidzenia) {
  const [w, h] = await js('return [innerWidth,innerHeight]');
  async function rozmiar(width, height) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    assert(await waitFor(cdp, 'innerWidth===' + width + ' && innerHeight===' + height, 5000));
    await js('await h.runFrames(4)');
  }
  for (const znak of [1, -1]) {
    if (args.rozmiar) {
      if (znak === 1) await rozmiar((w - 30) | 1, (h - 20) | 1);
      else await rozmiar(w, h);
    }
    await js(`for(let i=1;i<=16;i++) {
      const t=${znak}>0 ? i/16 : 1-i/16;
      h.kamera({az:t*23,kat:${kat}-t*8,zoom:innerHeight/(${poleWidzenia}+t*200)});
      h.planeta21.pomiar({chmury:${chmury},czas:t});
      await h.runFrames(1)
    }
    await h.runFrames(${znak < 0 ? 32 : 3})`);
    const suf = znak > 0 ? '-obrot' : '-powrot';
    await screenshotPng(cdp,join(out,nazwa+suf+'.png'));
  }
  const a=readPng(join(out,nazwa+'.png')), b=readPng(join(out,nazwa+'-powrot.png'));
  assert.equal(a.width,b.width);
  assert.equal(a.height,b.height);
  let suma=0, zmienione=0, liczba=0;
  for (let y=Math.floor(a.height*0.25);y<a.height*0.70;y++) {
    for (let x=Math.floor(a.width*0.12);x<a.width*0.88;x++) {
      if (x>a.width*0.36 && x<a.width*0.65) continue;
      const i=(y*a.width+x)*4;
      const e=Math.max(Math.abs(a.data[i]-b.data[i]), Math.abs(a.data[i+1]-b.data[i+1]), Math.abs(a.data[i+2]-b.data[i+2]));
      suma+=e;
      if (e>2) zmienione++;
      liczba++;
    }
  }
  const wroc={nazwa:nazwa+'-powrot',srednia:+(suma/liczba).toFixed(4),powyzej2:zmienione,piksele:liczba};
  raport.push(wroc);
  console.log(wroc);
  // W małych oknach w pola pomiaru wchodzi ruchomy HUD. W pełnym kadrze
  // zostawiamy 0,5% na korony drzew, które odświeżają się po ruchu.
  if (a.width >= 1920 && a.height >= 1080) {
    assert(zmienione <= liczba * 0.005,
      `${nazwa} po powrocie kamery zmieniło się ${zmienione} z ${liczba} pikseli o więcej niż 2/255`);
  }
  await sprawdzKompilacje();
  assert.deepEqual(await js('return window.__bledyChmur'), []);
}

// Stała faza pogody, ta sama pozycja i ta sama kamera do pomiaru kosztu i różnic obrazu.
// GPU klatki i compute są osobnymi licznikami. Zbieramy tylko nowe wyniki.
// Warunki startowe ustawia hak gry. Cały dalszy ruch, włącznie z F9
// po utracie okrętu, idzie przez zwykłe wejście i worker.
async function ladowanie() {
  await uruchom(args.podroz ? 'sol' : args.lawica ? 'lawica' : 'orbita');
  const R = await js("return h.kule().find(k=>k.id==='planeta21').R");
  const dolina = [28.518*Math.PI/180,20.4415*Math.PI/180];
  const pustynia = [0.711262175,0.290642722];
  const ocean = await js(`for(let j=0;j<20;j++) for(let i=0;i<16;i++) {
    const lon=0.46-i*0.03,lat=0.22-j*0.027;
    if(h.planeta21.grunt(lon,lat).teren < -180) return [lon,lat];
  } throw Error('Nie znaleziono otwartej wody');`);
  const kadry = args.kadry || (args.lawica ? 'przebicie' : '');
  const wybrane = n => !kadry || String(kadry).split(',').includes(n);
  const klik = kod => js(`for (const typ of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(typ,{code:'${kod}',bubbles:true}));`);
  if (args.bezHud) await klik('KeyH');
  async function kamera(kat, az, pole) {
    await js(`h.kamera({tryb:'wolna',kat:${kat},az:${az},przes:[0,0,0],zoom:innerHeight/${pole}});`);
  }
  async function start([lon,lat], wys, kat=55, az=37, pole=2200, pogoda=1) {
    await kamera(kat,az,pole);
    const grunt = await js(`return h.planeta21.grunt(${lon},${lat});`);
    const m = new Float64Array(9);
    osieGlobu(lon,lat,m);
    const xyz = m.slice(6).map(v=>v*(R+wys+grunt.h));
    await js(`h.ustaw({pauza:false,klawisze:[]}); h.planeta21.pomiar({chmury:${pogoda},czas:0});
      await h.ustawGracza('planeta21',${xyz.join(',')}); await h.runFrames(14);`);
    await warunek('a && Math.abs(a.h-'+(grunt.h+wys)+')<50');
  }
  async function warunek(war, klatki = args.oszczednie ? 1 : 3) {
    await js(`for (let i=0;i<22000;i++) {
      const a=h.planeta21.stan();
      if(${war}) return;
      if(a?.rozbity && !('${war}').includes('rozbity')) throw Error('Niespodziewana katastrofa '+JSON.stringify(a));
      await h.runFrames(${klatki});
    } throw Error('Brak stanu '+JSON.stringify(h.planeta21.stan()))`,130000);
  }
  const trzymaj = (...k) => js('h.ustaw({pauza:false,klawisze:'+JSON.stringify(k)+'})');
  async function zdjecie(nazwa) {
    await js('h.ustaw({pauza:true}); await h.runFrames(4);');
    const w=await js(`const s=h.stats(), a=h.planeta21.stan();
      return {lot:a,kamera:s.kamera,sync:s.pipelineSync,bledy:s.bledy,martwy:h.wnetrze.fiz.gracz.zniszczony,
        panel:document.querySelector('#lot-planetarny')?.innerText};`);
    raport.push({nazwa,...w});
    const a=w.lot;
    console.log(nazwa, 'prześwit',Math.round(a.zapas),'v',Math.round(a.predkosc),'kąt',Math.round(a.kat*180/Math.PI),'ciąg',a.ciagDol.toFixed(2),a.woda?'woda':a.piasek.toFixed(2),a.rozbity?'katastrofa':a.naGruncie?'dotyk':'');
    await screenshotPng(cdp,join(out,nazwa+'.png'));
    assert.deepEqual(w.bledy,[]);
    return w;
  }
  if (args.podroz) {
    await js("await h.runFrames(50);return h.naped.lec('planeta21')");
    if (!await waitFor(cdp, 'window.__gra.naped.stan()?.ostatniaPodroz?.id === "planeta21" && window.__gra.planeta21.stan()?.h < 160000', 200000)) {
      console.error(await js('return h.naped.stan()'));
      assert.fail('TRAVEL TO nie dotarł nad planetę');
    }
    const w=await zdjecie('przylot');
    assert.ok(w.lot.h>130000 && !w.lot.naGruncie);
    await trzymaj();
    await js('const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+4) await h.runFrames(2);',60000);
    const g=await zdjecie('gotowy');
    assert.ok(g.lot.przylot && g.lot.kat < -0.5 && Math.abs(g.lot.kat-w.lot.kat)<0.02);
    const odleglosc=await js("return h.naped.cele().find(c=>c.id==='planeta21').odleglosc");
    assert.ok(Math.abs(odleglosc-g.lot.h)<5, 'Niezgodna wysokość po skoku '+odleglosc+' / '+g.lot.h);
    await trzymaj('KeyW','ShiftLeft');
    await warunek('a.reczny && a.vz < -500');
    await zdjecie('zanurkuj');
    await trzymaj('KeyW','ShiftLeft');
    await warunek('a.zar>0.55 || a.h<33000');
    const grzanie=await zdjecie('wejscie');
    assert.ok(grzanie.lot.zar>0.5);
    await klik('Space');
    await klik('KeyK');
    await trzymaj();
    await warunek('Math.abs(a.kat)<0.04 && a.klapy>0.1');
    await zdjecie('szybowanie');
    await trzymaj('KeyS');
    await warunek('!a.reczny && a.v<2');
    await zdjecie('zawis');
    if (args.lot) {
      // Ten sam kadłub i pozycja co po skoku, żadnego ustawGracza.
      await trzymaj('KeyF','ShiftLeft');
      await warunek('a.zapas<2400');
      await zdjecie('podejscie');
      await trzymaj('KeyF','ShiftLeft');
      await warunek('a.zapas<70');
      await zdjecie('ostatnie-metry');
      await trzymaj('KeyF');
      await warunek('a.naGruncie || a.rozbity');
      await trzymaj();
      await js('const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+6) await h.runFrames(10);',60000);
      const koniec=await zdjecie('przyziemienie');
      assert.ok(koniec.lot.naGruncie && !koniec.martwy,JSON.stringify(koniec.lot));
      await trzymaj('KeyR','ShiftLeft');
      await warunek('a.h>137000');
      await trzymaj();
      await warunek('Math.abs(a.vz)<1');
      await zdjecie('ponad-atmosfera');
      if (args.powrot) {
        await trzymaj();
        await js("return h.naped.lec('earth')");
        assert.ok(await waitFor(cdp,'window.__gra.naped.stan()?.ostatniaPodroz?.id === "earth"',200000),'Nie wrócił nad Ziemię');
        await kadr('powrot-ziemia');
        assert.equal(await js("return h.planeta21.stan()"),null);
      }
    }
  }
  if (wybrane('przebicie')) {
    // --lawica startuje jak z F2, wiatr i zegar gry bez zmian. Druga
    // próba nad oceanem zawsze zaczyna się w tej samej fazie pogody.
    if (!args.lawica) await start([0.916,0.69],14400,0,0,9800);
    else {
      await warunek('a && a.h > 13900 && a.h < 14500');
      await zdjecie('nad-frontem');
    }
    const pogoda = args.lawica ? '{}' : '{czas:0}';
    // Ten sam czas i ta sama kamera, z transportem kropel i bez niego.
    const para = async (nazwa, prog = 0) => {
      const w = await zdjecie(nazwa);
      const slad = await js('return h.planeta21.slad()');
      assert.ok(slad.przekroje >= 3 && slad.kafle > 0);
      await js(`h.planeta21.pomiar({...${pogoda},slad:false}); await h.runFrames(6)`);
      await screenshotPng(cdp,join(out,nazwa+'-bez-sladu.png'));
      await js(`h.planeta21.pomiar(${pogoda}); await h.runFrames(6)`);
      const a = readPng(join(out,nazwa+'.png')), b = readPng(join(out,nazwa+'-bez-sladu.png'));
      let zmiany=0, maks=0, wyrazne=0, blekit=0;
      for(let i=0;i<a.data.length;i+=4) {
        const e=Math.max(Math.abs(a.data[i]-b.data[i]), Math.abs(a.data[i+1]-b.data[i+1]), Math.abs(a.data[i+2]-b.data[i+2]));
        if(e>8) zmiany++;
        if(e>40) wyrazne++;
        if(a.data[i+2]-a.data[i] > 45 && a.data[i+2]-b.data[i+2] > a.data[i]-b.data[i]+30) blekit++;
        maks=Math.max(maks,e);
      }
      const r = {nazwa:nazwa+'-kontrola',...slad,zmiany,wyrazne,maks,blekit};
      raport.push(r);
      console.log(r);
      assert.ok(wyrazne >= prog*a.width*a.height, 'Brak prześwitu '+nazwa);
      if (nazwa === 'z-ziemi') assert.ok(blekit > 0.002*a.width*a.height, 'Nie widać nieba przez wyrwę');
      return w;
    };
    await trzymaj('KeyF','ShiftLeft');
    await warunek('a.h<8100');
    await para('wlot');
    await trzymaj('KeyF','ShiftLeft');
    await warunek('a.h<3800');
    await para('przelot',args.lawica ? 0.01 : 0);
    if (args.lawica) {
      await klik('KeyY');
      await para('przelot-z-ziemi');
      // Ostatni fragment podstawy nadal oddziela kamerę od Atlasa.
      // W szczególności nie wolno wycinać cienia w blasku Słońca za chmurą.
      await zaslona('przelot-z-ziemi',4400);
      await klik('KeyY');
    }
    await kamera(args.lawica ? 14 : 44,25,2400);
    await para('za-kadlubem');
    if (args.lawica) {
      // W głębi chmury poszycie jest odrzucane. Tuż przed wyjściem
      // przechodzi już przez shader i nie może rzucać cienia w poświacie.
      await trzymaj('KeyF','ShiftLeft');
      await warunek('a.zapas<2830');
      await klik('KeyY');
      await zdjecie('spod-lawicy');
      await zaslona('spod-lawicy',4400);
      // Tuż przed ukazaniem się dziobu jasne pierścienie najlepiej
      // widać z lewej strony. Ujęcie niżej zawiera też poszycie.
      for (const wys of [2560,2150]) {
        await trzymaj('KeyF','ShiftLeft');
        await warunek('a.zapas<'+wys,1);
        const nazwa = 'wyjscie-'+wys;
        await zdjecie(nazwa);
        const a = readPng(join(out,nazwa+'.png'));
        const pasy = prazkiPodSlonce(a);
        raport.push({nazwa:nazwa+'-prazki',...pasy});
        console.log(nazwa, 'prążki', pasy);
        assert.ok(pasy.ostre < (wys===2560 ? 0.075 : 0.23), 'Prążki na spodzie chmury');
      }
      await klik('KeyY');
    }
    await trzymaj('KeyF','ShiftLeft');
    await warunek('a.zapas<80');
    await trzymaj('KeyF');
    await warunek('a.naGruncie || a.rozbity');
    await kamera(0,0,12500);
    const gora=await para('z-gory',0.01);
    await klik('KeyY');
    const ziemia=await para('z-ziemi',0.01);
    assert.ok(ziemia.lot.naGruncie && !ziemia.martwy);
    assert.equal(ziemia.lot.woda, !args.lawica);
    assert.equal(ziemia.kamera.near,2);
    await klik('KeyY');
    const powrot=await zdjecie('ponownie-z-gory');
    assert.deepEqual(powrot.kamera,gora.kamera);
    if (args.lawica) {
      // Przelot korzysta z mapy pięter. Sprawdzamy tę samą wyrwę po
      // przejęciu obrazu przez glob oraz zasłonięcie okrętu bez wyrwy.
      await kamera(0,0,138000);
      await para('otwor-z-orbity', 0.00004);
      await js('h.planeta21.pomiar({slad:false}); await h.runFrames(6)');
      await zaslona('otwor-z-orbity-bez-sladu',138000);
      await js('h.planeta21.pomiar({})');
      await klik('F9');
      await trzymaj();
      await warunek('a && Math.abs(a.h-14400)<50');
      const poRestarcie = await js('await h.runFrames(10); return h.planeta21.slad()');
      assert.equal(poRestarcie.przekroje,0);
      assert.equal(poRestarcie.kafle,0);
    }
    await sprawdzKompilacje();
    if (args.gaz) {
      const oplyw = await js(`const { sprawdzOplyw } = await import('/scripts/webgpu/atlas-oplyw.js');
        return await sprawdzOplyw(h.wnetrze.Core3D.renderer,h.wnetrze.okr3d.fiz.modele.atlas,window.__znacznikKarty);`);
      raport.push({nazwa:'przeplyw',oplyw});
      console.log('Gaz',JSON.stringify(oplyw));
      const { plasko, klapy, dysze, cisza } = oplyw;
      for (const p of [plasko, klapy, dysze]) {
        assert.ok(p.po < 0.5*p.przed, 'Korekta ciśnienia nie ograniczyła rozbieżności pola');
        assert.ok(p.wirowosc > 0 && p.ruch > 2, 'Brak wirów lub ruchu kropel');
      }
      assert.ok(klapy.ruch > plasko.ruch);
      assert.equal(cisza.ruch,0);
      for (const p of oplyw.bilans) {
        assert.equal(p.srodek,0);
        assert.ok(p.ubytek>200 && Math.abs(p.stosunek-1)<0.12, 'Bilans kropel na wysokości '+p.h+' km');
      }
    }
  }
  if (wybrane('skala')) {
    for (const wys of [141000,122000,118000,89000,61000,28000,12000,5000,1800]) {
      await start(dolina,wys,83,56,2480);
      await zdjecie('skala-'+wys);
    }
  }
  if (wybrane('klapy')) {
    await start(dolina,1900,54,38,1900,0);
    await klik('KeyK');
    await warunek('a.klapy>0.99');
    await zdjecie('klapy');
  }
  for (const [n, miejsce] of [['piasek',pustynia],['woda',ocean],['laka',dolina]]) {
    if (!wybrane(n)) continue;
    await start(miejsce,1000,72,56,1450,0);
    await trzymaj('KeyF','ShiftLeft');
    await warunek('a.zapas<110');
    await zdjecie(n+'-hamowanie');
    await trzymaj('KeyF');
    await warunek('a.zapas<20');
    await zdjecie(n+'-zawis');
    await trzymaj('KeyF');
    await warunek('a.naGruncie || a.rozbity');
    await trzymaj();
    await js('await h.runFrames(40)');
    const w=await zdjecie(n+'-grunt');
    assert.ok(w.lot.naGruncie && !w.martwy, n+' '+JSON.stringify(w.lot));
    assert.equal(w.lot.woda,n==='woda');
    if (args.spoczynek) {
      await trzymaj();
      await js('const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+5.4) await h.runFrames(10);',60000);
      const postoj = await zdjecie(n+'-postoj');
      if (n==='woda') assert.ok(postoj.lot.zanurzenie>30, 'Atlas nadal nad powierzchnią');
    }
    await trzymaj('KeyR','ShiftLeft');
    await warunek('!a.naGruncie && a.zapas>40');
    const r=await zdjecie(n+'-start');
    assert.ok(r.lot.vz>0 && r.lot.ciagDol>0.8);
  }
  if (wybrane('beczka')) {
    await start(dolina,14000,55,43,2350);
    const kurs = await js('return h.planeta21.stan().kurs');
    // Prawdziwe zdarzenia okna. Sprawdzamy też blokadę przewijania.
    const ster = (code, typ) => js(`const e = new KeyboardEvent('${typ}', {code:'${code}',cancelable:true});
      window.dispatchEvent(e); if(!e.defaultPrevented) throw Error(e.code);`);
    // ↑ = opuść dziób (klawisze odwrócone 2026-12-21: ↓ = dziób ku dachowi). Najpierw dziób, potem beczka — strzałka
    // dziobu przy przechyle skręca kurs (drążek), a kurs ma zostać. Obrót z momentu dysz (2026-12-21): po puszczeniu
    // dysze hamują beczkę ~1,1 rad, więc ← puszczamy przy 1,9 rad (staje ~3 rad — na plecach).
    await ster('ArrowUp','keydown');
    await warunek('a.kat < -0.16');
    await ster('ArrowUp','keyup');
    await ster('ArrowLeft','keydown');
    await warunek('a.przechyl < -1.05');
    const bok = await zdjecie('beczka-lewa');
    assert.ok(Math.cos(bok.lot.kurs-kurs)>0.9999 && !bok.lot.reczny);
    await trzymaj('ArrowLeft');
    await warunek('Math.abs(a.przechyl)>1.9');
    await trzymaj();
    await warunek('Math.cos(a.przechyl) < -0.99');
    await trzymaj('KeyR');
    await warunek('a.vz > 80');
    const plecy = await zdjecie('beczka-plecy');
    assert.ok(Math.cos(plecy.lot.przechyl)<-0.9 && plecy.lot.kat < -0.2);
    await trzymaj('KeyF');
    await warunek('a.vz < -60');
    await trzymaj();
    await klik('Space');
    await warunek('Math.abs(a.kat)<0.01 && Math.abs(a.przechyl)<0.015 && Math.abs(a.vz)<1');
    const poziom = await zdjecie('beczka-poziom');
    assert.ok(Math.cos(poziom.lot.kurs-kurs)>0.9999);
  }
  if (wybrane('szybowanie')) {
    await start(dolina,1900,62,54,2320,0);
    await klik('KeyK');
    await trzymaj('KeyW');
    await warunek('a.reczny && a.mach >= 1.07');
    const fala=await zdjecie('przelamanie');
    assert.ok(fala.lot.klapy>0.95 && fala.lot.mach<1.28);
    await trzymaj();
    await warunek('a.mach<0.92');
    const lot=await zdjecie('szybowanie');
    assert.ok(lot.lot.reczny && lot.lot.nosna>5 && lot.lot.v>240 && lot.lot.ciagDol===0);
  }
  if (wybrane('dobieg')) {
    for(const [n,miejsce] of [['piasek',pustynia],['woda',ocean]]) {
      await start(miejsce,760,73,53,1600,0);
      await trzymaj('KeyF','ShiftLeft');
      await warunek('a.zapas<5.2');
      await trzymaj('KeyW','KeyF');
      await warunek(n==='woda'?'a.v>41':'a.v>17.5');
      await trzymaj('KeyF');
      await warunek('a.naGruncie || a.rozbity');
      await trzymaj();
      await js('await h.runFrames('+(args.oszczednie?4:22)+')');
      const styk=await zdjecie(n+'-dobieg');
      assert.ok(styk.lot.naGruncie && styk.lot.v>5 && !styk.lot.rozbity);
      await trzymaj('KeyS');
      await warunek('a.v<0.1');
      const p=await zdjecie(n+'-zatrzymanie');
      assert.equal(p.lot.poslizg,styk.lot.poslizg);
      assert.ok(p.lot.naGruncie && !p.martwy);
    }
  }
  if (wybrane('nurkowanie')) {
    await start(dolina,74000,56,63,2300);
    await trzymaj('KeyW','ArrowUp','ShiftLeft');
    await warunek('a.reczny && a.kat < -0.84');
    await trzymaj('KeyW','ShiftLeft');
    await warunek('a.zar>0.64');
    await zdjecie('nurkowanie');
    await trzymaj('KeyW','ShiftLeft');
    await warunek('a.h<39000');
    await zdjecie('zar');
    await klik('Space');
    await klik('KeyK');
    await trzymaj();
    await warunek('Math.abs(a.kat)<0.04 && a.klapy>0.1');
    await zdjecie('wyrownanie');
    await trzymaj('KeyS');
    await warunek('!a.reczny && a.v<2');
    await zdjecie('hamulec');
  }
  for (const mokro of [false,true]) {
    if (!wybrane(mokro?'zderzenieWoda':'rozbicie')) continue;
    const kadr = n => zdjecie((mokro?'ocean-':'')+n);
    await start(mokro?ocean:dolina,1850,68,64,2050,0);
    await trzymaj('KeyW','ArrowUp','ShiftLeft');
    await warunek('a.reczny && a.zapas<340');
    await kadr('przed-zderzeniem');
    await trzymaj('KeyW','ArrowUp','ShiftLeft');
    await warunek('a.rozbity');
    await trzymaj();
    await js('await h.runFrames(30)');
    const wynik = await kadr('katastrofa');
    assert.ok(wynik.martwy && wynik.lot.uderzenie>100);
    assert.equal(wynik.lot.kontaktWoda,mokro);
    assert.ok(wynik.lot.powod);
    if (args.spoczynek) {
      await trzymaj();
      await warunek('a.rozbity && a.czasWraku > 4');
      const spadek=await kadr('upadek');
      assert.ok(spadek.lot.h < wynik.lot.h-60);
      await trzymaj();
      if (mokro) {
        await warunek('a.rozbity && a.czasWraku>6.8');
        await kadr('rozbryzg');
        await trzymaj();
      }
      await warunek('a.rozbity && a.czasWraku > 14');
      await kadr('wrak');
      if (args.poPozarze) {
        await trzymaj();
        await warunek('a.rozbity && a.czasWraku > 42');
        const koniec=await kadr('po-pozarze');
        assert.equal(koniec.lot.uderzenie,wynik.lot.uderzenie);
        assert.equal(koniec.lot.powod,wynik.lot.powod);
        if (mokro) assert.ok(koniec.lot.zanurzenie>35, 'Wrak nie nabiera wody');
      }
    }
    await trzymaj();
    await klik('F9');
    await warunek('a && !a.rozbity && a.h>130000');
    assert.equal((await kadr('ponowienie')).martwy,false);
  }
  await sprawdzKompilacje();
  assert.deepEqual(logs.errors(),[]);
}

// To samo światło, pogoda i piksele, zmieniamy tylko rysowanie gracza.
// Pod nieprzezroczystą chmurą nie może zostać obrys ani świecąca dysza.
// Próba kontrolna z okrętem z przodu wyklucza zniknięcie modelu na stałe.
async function zaslona(nazwa, poleWidzenia) {
  const obraz=join(out,nazwa+'-bez-statku.png');
  await js('h.pokazGracza(false); await h.runFrames(14)');
  try {
    await screenshotPng(cdp,obraz);
  } finally {
    await js('h.pokazGracza(true); await h.runFrames(14)');
  }
  const a=readPng(join(out,nazwa+'.png')), b=readPng(obraz);
  const r=Math.ceil(a.height*Math.min(0.25,1430/poleWidzenia));
  const cx=a.width>>1, cy=a.height>>1;
  let zmiany=0, maks=0;
  for(let y=cy-r;y<cy+r;y++) for(let x=cx-r;x<cx+r;x++){
    const i=(y*a.width+x)*4;
    const e=Math.max(Math.abs(a.data[i]-b.data[i]), Math.abs(a.data[i+1]-b.data[i+1]), Math.abs(a.data[i+2]-b.data[i+2]));
    if(e>8) zmiany++;
    maks=Math.max(maks,e);
  }
  const w={nazwa:nazwa+'-zaslona',piksele:4*r*r,zmiany,maks};
  raport.push(w);
  console.log(w);
  if(nazwa==='przedFrontem') assert(zmiany>w.piksele*0.02,'Brak Atlasa przed frontem');
  else assert(zmiany<=w.piksele*0.0005,'Prześwit Atlasa przez chmurę w ujęciu '+nazwa);
}

// Druga różnica jasności w pionie. Odstęp i obszar w jednostkach
// wysokości ekranu przy stałym polu widzenia obserwatora. Liczymy
// udział bardzo ostrych pasów, żeby pominąć łagodną zmianę światła.
function prazkiPodSlonce(a) {
  const x = a.width>>1, y = a.height>>1, h = a.height;
  const r = Math.round(h*0.023)*4*a.width;
  const y0=y+Math.round(h*0.036), y1=y+Math.round(h*0.221);
  const x0=Math.max(0,x-Math.round(h*0.39)), x1=x-Math.round(h*0.019);
  let suma=0, n=0, ostre=0;
  for(let j=y0;j<y1;j++) for(let k=x0;k<x1;k++) {
    const i=4*(j*a.width+k)+1;
    const d=Math.abs(2*a.data[i]-a.data[i-r]-a.data[i+r]);
    suma+=d;
    n++;
    if(d>=38) ostre++;
  }
  return {srednia:suma/n, ostre:ostre/n};
}

async function chmury() {
  await uruchom('orbita');
  const R = await js("return h.kule().find(k=>k.id==='planeta21').R");
  const dolina = [28.518*Math.PI/180,20.4415*Math.PI/180];
  const gory = [0.624807081,0.222799269], front = [0.916,0.69];
  const kadry = [
    ['dolina',dolina,4200,40], ['stok',gory,6800,40], ['front',front,6400,40],
    ['bok',front,3800,82], ['nisko',dolina,420,82], ['wejscie',dolina,94500,40],
    ['wysoko',dolina,23000,40], ['orbita',dolina,141000,40],
    ['podejscie',gory,82600,40], ['grzbiet',gory,4500,40], ['niz',front,78600,40],
    ['gory60',gory,60000,40], ['gory100',gory,100000,40], ['goryBok',gory,82600,71],
    ['gory36',gory,36000,40], ['gory20',gory,20000,40], ['gory12',gory,12000,40],
    ['pod',dolina,420,40], ['horyzont',dolina,4100,82], ['podFrontem',front,600,40,20800],
    ['przedFrontem',front,14500,40,20800], ['wLawicy',front,3300,40,6400]
  ];
  for (const [n, [lon,lat], wys, kat, poleWidzenia = 3200] of kadry) {
    if (args.kadry && !String(args.kadry).split(',').includes(n)) continue;
    const m = new Float64Array(9);
    osieGlobu(lon,lat,m);
    const xyz = m.slice(6).map(v=>v*(R+wys));
    // Tryb wolny domyślnie przejmuje wyprzedzenie poprzedniego ujęcia.
    await js(`h.ustaw({pauza:false}); h.kamera({tryb:'wolna',kat:${kat},az:0,przes:[0,0,0],zoom:innerHeight/${poleWidzenia}});
      await h.ustawGracza('planeta21',${xyz.join(',')});
      await h.runFrames(12)`);
    assert(await waitFor(cdp,'window.__gra.planeta21.stan() && window.__gra.stats().fizyka.czas > 0',10000));
    await js("h.ustaw({pauza:true}); await h.runFrames(3)");
    for (const wl of args.kontrola ? [1,0] : [1]) {
      const w = await js(`h.planeta21.pomiar({chmury:${wl},czas:0});
        await h.runFrames(32);
        const C=window.Core3D, r=[], k=[], t=window.__znacznikKarty(), n=96, start=C.gpuFrameId;
        let a=C.gpuFrameSamples,b=C.gpuComputeSamples;
        for (let i=0;i<n;i++) {
          await h.runFrames(1);
          if(a!==C.gpuFrameSamples){a=C.gpuFrameSamples;r.push(C.gpuFrameMs)}
          if(b!==C.gpuComputeSamples){b=C.gpuComputeSamples;k.push(C.gpuComputeMs)}
        }
        const koniec=C.gpuFrameId, stop=window.__znacznikKarty();
        const ms=((await stop)-(await t))/(koniec-start);
        function med(v){return +(v.sort((x,y)=>x-y)[v.length>>1]||0).toFixed(3)}
        const s=h.stats();
        const {pozycja,ofs,kat,az,zoom}=s.kamera;
        if(ofs.some(v=>v!==0))throw Error("Przesunięty środek ujęcia pomiarowego");
        return {render:med(r),compute:med(k),probki:[r.length,k.length],klatki:koniec-start,ms:+ms.toFixed(2),fps:Math.round(1000/ms),
          kamera:{pozycja,kat,az,zoom},
          wys:Math.round(h.planeta21.stan().h),sync:s.pipelineSync,kompilacje:s.pipelineSyncNazwy,bledy:s.bledy}`);
      const nazwa = n+(wl?'':'-bez');
      console.log(nazwa,JSON.stringify(w));
      raport.push({nazwa,...w});
      if (wl || args.ruch) {
        await screenshotPng(cdp,join(out,nazwa+'.png'));
        if (wl && args.zaslona && ['podFrontem','wLawicy','przedFrontem'].includes(n)) await zaslona(n,poleWidzenia);
        if (args.ruch) await obrot(nazwa, kat, wl, poleWidzenia);
      }
      assert.deepEqual(w.bledy,[]);
      assert.ok(w.probki.every(p=>p>=3), 'Brak świeżych pomiarów GPU');
      assert.equal(w.sync,0, JSON.stringify(w.kompilacje));
    }
  }
  if (args.lot || args.gory) {
    const m = new Float64Array(9);
    osieGlobu(...(args.gory ? gory : front), m);
    const xyz = m.slice(6).map(v=>v*(R+(args.gory ? 112000 : 11950)));
    await js(`
      h.planeta21.pomiar(null); h.kamera({tryb:'gra'}); h.ustaw({pauza:false});
      await h.ustawGracza('planeta21',${xyz.join(',')});
      await h.runFrames(32)`);
    const doWys = args.gory ? (args.lot ? 600 : 35000) : 3100;
    // Czas kompilacji, liczba kadrów i wolniejsza wersja A/B nie mogą
    // przesunąć frontu przed dolotem. Wiatr wciąż wieje w czasie gry.
    await js(`const {SimClock}=await import('/src/game/simClock.js');
      const start=SimClock.render;
      h.planeta21.pomiar({get czas(){return SimClock.render-start}})`);
    await zacznijZejscie(doWys);
    assert(await waitFor(cdp,`window.__gra.planeta21.stan()?.h < ${args.gory ? 85000 : 6200}`,40000));
    await kadr(args.gory ? 'lot-gory' : 'lot-front', 96);
    if (args.gory && args.lot) {
      assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.h < 12000',60000));
      await kadr('lot-gran', 12);
    }
    assert(await waitFor(cdp,`window.__gra.planeta21.stan()?.h < ${doWys} || window.__gra.planeta21.stan()?.zapas < 30`,60000));
    await js('h.ustaw({klawisze:[]})');
    await raportZejscia();
    if (args.gory) {
      const pasma = ['lot-40000-85000','lot-85000-120000'];
      if (args.lot) pasma.push('lot-12000-40000','lot-1240-12000');
      for (const nazwa of pasma) {
        assert.ok(raport.some(w=>w.nazwa===nazwa && w.probki>=5), 'Za mało pomiarów GPU w ' + nazwa);
      }
    }
    await sprawdzKompilacje();
  }
  assert.deepEqual(logs.errors(),[]);
}
async function lot() {
  await uruchom(args.podroz ? 'sol' : 'orbita');
  if (args.podroz) {
    await kadr('ziemia', 720);
    console.log(await js("return h.naped.lec('planeta21')"));
    if (!await waitFor(cdp, 'window.__gra.naped.stan()?.ostatniaPodroz?.id === "planeta21" && window.__gra.planeta21.stan()?.h < 160000', 200000)) {
      console.error(await js('return h.naped.stan()'));
      assert.fail('TRAVEL TO nie dotarł na orbitę');
    }
    console.log(await js('return h.naped.stan().ostatniaPodroz'));
    // Zwykły lot poziomy po TRAVEL TO. Wejście na dziób sprawdza --ladowanie --podroz.
    await js("if(h.planeta21.stan()?.przylot) for(const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t,{code:'Space',bubbles:true}));");
  }
  await js("h.ustaw({klawisze:['KeyW']})");
  assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.v > 100',10000));
  await kadr('orbita', 960);
  await js('h.ustaw({klawisze:[]})');
  if (args.lot) {
    await zacznijZejscie(600);
    for (const [n,prog] of [['wejscie',95000],['atmosfera',23000],['chmury',4300],['grunt',600]]) {
      assert(await waitFor(cdp, 'window.__gra.planeta21.stan()?.h < '+prog, 90000), n);
      await kadr(n, 12);
    }
    await raportZejscia();
    await js("h.ustaw({klawisze:[]}); h.kamera({tryb:'wolna',kat:80,zoom:1})");
    await kadr('horyzont');
    assert.match(await js("return h.naped.lec('earth')"), /137 km/);
    await js("h.ustaw({klawisze:['KeyW']})");
    assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.v > 100',10000));
    await kadr('przelot');
    await js("h.kamera({tryb:'gra'}); h.ustaw({klawisze:['KeyR','ShiftLeft']})");
    assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.h > 137000',120000));
    await js('h.ustaw({klawisze:[]})');
    await kadr('powrot', 480);
    if (args.powrot) {
      assert(await waitFor(cdp,'Math.abs(window.__gra.planeta21.stan()?.vz) < 1',45000), 'Wyhamowanie pionu');
      console.log(await js("return h.naped.lec('earth')"));
      assert(await waitFor(cdp,'window.__gra.naped.stan()?.ostatniaPodroz?.id === "earth"',200000), 'Powrót do Ziemi');
      await kadr('powrot-ziemia', 480);
      assert.equal(await js("return h.planeta21.stan()"), null);
    }
  } else if (args.podroz) {
    // Po prawdziwym dolocie dodatkowy kadr całej kuli w polu widzenia.
    await js("await h.ustawGracza('planeta21',0,-3*h.kule().find(k=>k.id==='planeta21').R,0);h.kamera({tryb:'wolna',kat:89,az:0});h.ustaw({klawisze:['KeyW']});await h.runFrames(180)");
    await kadr('glob', 960);
  } else {
    for (const h of [26000,4800,550]) {
      await js("await h.ustawGracza('planeta21',h.kule().find(k=>k.id==='planeta21').R+"+h+",0,0);await h.runFrames(18)");
      await kadr('wys-'+h);
    }
  }
  const s = await js('return h.stats()');
  assert.equal(s.pipelineSync,0, JSON.stringify(s.pipelineSyncNazwy));
  assert.deepEqual(logs.errors(),[]);
}
try {
  if (args.ladowanie) await ladowanie();
  else if (args.chmury) await chmury();
  else if (args.kosmos) await kosmos();
  else await lot();
  assert.deepEqual(await js('return window.__bledyChmur'), []);
} catch (e) {
  console.error(e.message.slice(0,700), logs.errors().slice(-3));
  try { await screenshotPng(cdp,join(out,'blad.png')); } catch {}
  process.exitCode = 1;
} finally {
  writeFileSync(join(out,'wynik.json'),JSON.stringify({raport,bledy:logs.errors()},null,2));
  await chrome.close();
  await server.close();
}
