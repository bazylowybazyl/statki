// Test prawdziwej gry w kolejce Chrome, bez dodatkowego renderera.
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {startVite,startChrome,evaluate,parseArgs,attachLogs,screenshotPng,waitFor} from './wspolne.mjs';
const args=parseArgs(), out=args.out || '.tmp/ring-do-ziemi';
const width=+args.szer||1600, height=+args.wys||900, raport={width,height};
mkdirSync(out,{recursive:true});
const zapisz=()=>writeFileSync(join(out,'raport.json'), JSON.stringify(raport,null,2));
const chrome=await startChrome({width,height,webgpu:!args.arkusz}), {cdp}=chrome;
const js=(kod,t=120000)=>evaluate(cdp,'(async(h)=>{'+kod+'})(window.__gra)',t);
const zdjecie=async id=>{await screenshotPng(cdp,join(out,id+'.png')); console.log('kadr',id);};
const klawisz=async(key,kod,code=key)=>{for(const type of ['rawKeyDown','keyUp'])await cdp.send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:kod});};
let server,logi;
try {
  if (args.arkusz) {
    const { arkusz } = await import('./ring-arkusz.mjs');
    await arkusz(cdp, out);
  } else {
    logi=await attachLogs(chrome);
    const vite=await startVite(5689);server=vite.server;
    // Porównanie startuje przy tej samej bramie co pomiar przed budową.
    // Przeniesienie przez F2 z jadącej platformy zmieniłoby kąt kamery na pierwszych klatkach.
    const brama = args.pomiar && !args.jazda && !args.lot && !args.proba;
    await cdp.send('Page.navigate',{url:vite.base+'/gra.html'+(brama?'?podejscieC=BRAMA':args.jazda||args.proba?'?podejscieC=KOLEJ_LADU':'')});
    if(!await waitFor(cdp,"window.__gra?.ready || window.__gra?.error",420000)) throw Error('Gra nie wystartowała');
    const blad=await js('return h.error');
    if(blad)throw Error(blad);
    raport.start=await js(`await h.runFrames(20);
      window.__stan=()=>{const t=h.wnetrze.fiz.torStan,T=h.tor.trasaCzysta(),q=t?.trzyma?T.odcinek(t.s):null;
      return {id:q?.id,u:q?t.s-q.s0:0, v:t?.v,wybor:t?.wybor,wyjscie:t?.wyjscie,stan:t?.stan,z:h.stats().gracz.z, czas:h.wnetrze.fiz.czas,pipeline:h.stats().pipelineSync};};
      return { ...window.__stan(), miejsce:h.przelaczniki.wartosc('podejscieC'),lista:h.przelaczniki.lista().map(q=>q.id), bledy:h.stats().bledy }; `);
    console.log('Start',JSON.stringify({...raport.start,lista:raport.start.lista.length}));zapisz();
    await zdjecie('start');
    if(args.jazda || args.proba) {
      const {jazda}=await import('./ring-jazda.mjs');
      raport.jazda=await jazda({cdp,js,klawisz,zdjecie,proba:args.proba});zapisz();
    }
    if(args.lot) {
      const {lot}=await import('./ring-lot.mjs');
      raport.lot=await lot(cdp,out);
      if(!raport.lot.ok){process.exitCode=1;console.log(raport.lot.bledy);}
      zapisz();
    }
    if(args.zderzenia) {
      const {zderzenia}=await import('./ring-konstrukcja-zderzenia.mjs');
      raport.zderzenia=await zderzenia({cdp,evaluate,zdjecie,ktore:args.zderzenia});
      if(!raport.zderzenia.ok){process.exitCode=1;console.log('Zderzenia:',raport.zderzenia.bledy);}
      zapisz();
    }
    // Kadry przestawiają miejsce startu, więc idą po przejeździe: F9 stawia okręt tam, gdzie było ostatnie podejście.
    if(args.konstrukcja) {
      const {konstrukcja}=await import('./ring-konstrukcja-kadry.mjs');
      await konstrukcja({js,zdjecie,args,raport,zapisz});
    }
    if(args.kadry || args.pomiar) {
      const {kadry}=await import('./ring-kadry.mjs');
      await kadry({js,zdjecie,args,raport,zapisz});
    }
    const s=await js('return h.stats()');
    raport.pipeline=s.pipelineSync;raport.nazwy=s.pipelineSyncNazwy;
    raport.bledy=[...new Set([...s.bledy,...logi.errors()])];
    console.log('Pipeline w klatce',s.pipelineSync,'błędy',raport.bledy.length);
    if(s.pipelineSync||raport.bledy.length){process.exitCode=1;console.error(raport.nazwy,raport.bledy.slice(0,8));}
  }
} catch(e) {
  raport.bledy=[e.stack,...logi?.errors()??[]];process.exitCode=1;
  console.error(raport.bledy.slice(0,12));
} finally {
  if(!args.arkusz)zapisz();
  await chrome.close();await server?.close();
}
