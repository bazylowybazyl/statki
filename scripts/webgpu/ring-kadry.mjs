// Kod dla strony. Kadr C korzysta bezpośrednio z kamery gry. Pozostałe kadry mają oko ustawione
// w metrach, po obrocie kamery planety i przed pierwszym modułem korzystającym z jej rzutu.
export async function naStronie() {
  const h = window.__gra, { Core3D: C, kam, F, u } = h.wnetrze;
  const { modulPlanety } = await import('/src/gra/planeta21/modul.js');
  const { kwaternionBazy, zastosujKadr } = await import('/src/gra/kamera.js');
  const oryginal = modulPlanety.poKamerze;
  let kadr = null, ctx, ostatniNear = 0;
  modulPlanety.poKamerze = function (gra, t) {
    ctx = gra;
    oryginal.call(this, gra, t);
    if (!kadr) return;
    const c = t.cam, { oko, przod, prawo, gora, d } = kadr;
    c.position.x = oko[0]; c.position.y = oko[1]; c.position.z = oko[2];
    for (let i = 0; i < 3; i++) {
      c.przod[i] = przod[i]; c.prawo[i] = prawo[i]; c.gora[i] = gora[i];
      c.cel[i] = oko[i] + d * przod[i];
    }
    c.odleglosc = d;
    if (kadr.fov) c.fov = kadr.fov;
    c.pxNaJednostke = c.zoom = c.viewH / (2 * d * Math.tan(c.fov * Math.PI / 360));
    kwaternionBazy(c, c.quaternion);
    zastosujKadr(c, null, gra.kule);
    // Bliska płaszczyzna to jedna dziesiąta odległości celu, czyli ponad 100 m: nisko nad gruntem i przy ścianach wycinała pierwszy plan. Ta sama zasada co w kamerze czynności, z mniejszym progiem dla kadrów z ulicy.
    const W = kam.czyn?.we, nad = W?.grunt ? W.grunt(oko[0], oko[1], oko[2]) : Infinity, sciana = W?.wolne ? W.wolne(oko[0] - u.X, oko[1] - u.Y, oko[2]) : Infinity;
    if (nad < 5 * c.near) c.near = Math.max(4, nad * .2);
    if (sciana * .8 < c.near) c.near = Math.max(4, sciana * .8);
    if (kadr.near) c.near = kadr.near;      // taras miasta leży wysoko nad lądem, od którego gra liczy wysokość
    ostatniNear = c.near;
  };
  // Headless bez VSync nie może wyprzedzić GPU o dziesiątki klatek.
  const q = C.renderer.backend.device.queue, raf = requestAnimationFrame.bind(window), konce = [];
  let petla;
  window.requestAnimationFrame = f => petla && petla !== f ? raf(f) : raf(async t => {
    if (petla && petla !== f) return f(t);
    if (konce.length >= 4) await konce.shift();
    const przed = C.gpuFrameId;
    f(performance.now());
    if (C.gpuFrameId !== przed) { petla = f; konce.push(q.onSubmittedWorkDone()); }
  });
  h.ustaw({pauza:false,klawisze:[]});
  if (h.przelaczniki.wartosc('podejscieC') !== 'BRAMA') {
    h.przelaczniki.ustaw('podejscieC','BRAMA');
    await h.runFrames(25);
  }
  document.body.classList.add('bez-hud');
  await h.runFrames(10);
  const { SUN, planets } = ctx.uklad;
  const ziemia = planets.find(p => p.id === 'earth'), ring = ziemia.ringTN;
  const { srodek: s, orbita: o } = ring.plan;
  const rad = Math.PI / 180, slonce = Math.atan2(-SUN.y - s.y, SUN.x - s.x);
  const punkt = (a, r, z = 0) => [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, z];
  const norm = v => { const m = Math.hypot(...v); return v.map(x => x / m); };
  const iloczyn = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const Z = [0, 0, 1];
  const ujecie = (oko, kierunek, pion, d = 4000) => {
    const przod = norm(kierunek), prawo = norm(iloczyn(przod, pion));
    kadr = { oko, przod, prawo, gora: iloczyn(prawo, przod), d };
  };
  window.__koniecKadrow = () => {
    kadr = null; if (kam.czyn) kam.czyn.wl = true;
    h.pokazGracza(true);
    document.body.classList.remove('bez-hud');
  };
  window.__polozenie = () => {
    const b = ctx.fiz.gracz.model.bodies[0].pos, p = h.naped.celeSwiata().find(q => q.id === 'start');
    const R = ctx.okr3d.obrazGracza().rama.R, x = b.x + u.X - s.x, y = b.y + u.Y - s.y;
    return {
      odPrzylotu: Math.round(Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z)),
      odBramy: Math.round(Math.hypot(u.X + b.x - ring.port.x, u.Y + b.y + ring.port.y, b.z)),
      z: Math.round(b.z), horyzont: ctx.fiz.horyzontStan?.t ?? 0,
      pionOkretu: +R[8].toFixed(4)
    };
  };
  window.__ustawKadr = async id => {
    kadr = null; if (kam.czyn) kam.czyn.wl = false;      // kamera czynności (za rufą, skośna) ustawia się po module planet i zabrałaby kadr
    const opis = {};
    if(id==='c') {
      h.pokazGracza(true);
      await F.ustawGracza(ring.port.x-u.X,-ring.port.y-u.Y,0,ring.port.kurs);
    } else {
      h.pokazGracza(false);
      if(kam.ring) kam.ring.podglad=false;
      // Kamery względem kanału. składowe kierunku w kolejności styczna, promień na zewnątrz, +Z.
      const widok = (luk,bok,z,t,b,g,pion=[0,0,1],odl=4000) => {
        const a=o.kat-luk/o.r,R=[Math.cos(a),Math.sin(a),0],T=[R[1],-R[0],0];
        const os=(t,b,g)=>R.map((x,i)=>x*b+T[i]*t+Z[i]*g);
        ujecie(punkt(a,o.r+bok,z),os(t,b,g),os(...pion),odl);
        Object.assign(opis,{luk,bok,z});
      };
      // Dowolne miejsce nad lądem: s i d [km], wysokość nad zerem lądu [m], kurs od +s ku dolnej krawędzi i pochylenie [°].
      if(typeof id==='object' && !id.oko) {
        const k=(id.kurs||0)*rad,p=(id.kat||0)*rad;
        widok(id.s*1000,-6000-id.nad,-150000+id.d*1000,Math.cos(k)*Math.cos(p),-Math.sin(p),-Math.sin(k)*Math.cos(p),[0,-1,0],id.odl||1100);
        kadr.fov=id.fov; kadr.near=id.near;
      }
      if(id==='d') widok(1100000,-11200,-75000,1,.43,0,[0,-1,0],1100);
      if(id==='e') widok(2060000,-1500,-166000,0,1,.4,[0,0,-1],1100);
      if(id==='port') widok(-46000,-52800,24500,1,.78,-.60);
      if(id==='port2') widok(-85000,-37000,9800,1,.43,-.35);
      if(id==='kanal') widok(77400,1020,2050,.52,-1,-.28);
      if(id==='kanal2') widok(82100,0,1850,.32,-1,-.22);
      // W stronę Ziemi przez przerwy między tarasami, z wysokości kanału i znad jego wylotu.
      if(id==='kanal3') widok(78500,1100,1380,1.3,-1,-.38);
      if(id==='kanal4') widok(83300,550,1060,-1.7,-1,-.41);
      if(id==='kanal5') widok(82500,650,4080,.87,-1,-.82);
      if(id==='kanal6') widok(83900,-8610,2340,-.23,-.33,-1,[0,-1,0]);
      if(id==='kanal7') widok(84100,-12300,4450,-.49,-.16,-1,[0,-1,0]);
      if(id==='kanal8') widok(199800,350,1950,1.05,-1,-.29);
      if(id==='rondo') widok(2040000,-76200,-95000,0,1,0,[0,0,1],47000);
      if(id==='rondo2') widok(2027000,-73300,-118000,.2,1,.35,[0,0,1],44000);
      if(id==='slonce') widok((o.kat-slonce+98*rad)*o.r,-15100,-77500,1,.65,.3,[0,-1,0]);
      if(id==='slonce2') widok((o.kat-slonce+98*rad)*o.r,-25100,-112200,-1,.78,-.34,[0,-1,0]);
      if(id==='cien') widok(-21000,-21500,-50600,.9,.70,.70,[0,-1,0]);
      if(id==='cien2') widok(41000,-22500,-28300,1,.55,.49,[0,-1,0]);
      if(id==='caly') {
        const oko=punkt(slonce-.68,18600000,Math.sqrt(20000000**2-18600000**2));
        ujecie(oko,[s.x-oko[0],s.y-oko[1],-oko[2]],Z,20000000);
      }
      if(typeof id==='object' && id.oko) {
        // Ujęcie w osiach ringu [km]: droga od R01, bok, z. Środek Ziemi bierze się ze świata gry, w Node wychodzi gdzie indziej.
        const [s0,b0,z0]=id.oko,a=o.kat-s0*1000/o.r,R=[Math.cos(a),Math.sin(a),0],T=[R[1],-R[0],0];
        const os=v=>R.map((x,i)=>x*v[1]+T[i]*v[0]+Z[i]*v[2]),k=id.cel.map((v,i)=>v-id.oko[i]);
        ujecie(punkt(a,o.r+b0*1000,z0*1000),os(k),os(id.pion),Math.min(4000,Math.hypot(...k)*1000));
        Object.assign(opis,{luk:s0*1000});
      }
      if(!kadr) throw Error('Nieznane ujęcie '+id);
      const [x,y,z]=kadr.oko;
      await F.ustawGracza(x-u.X,y-u.Y,z,o.kat-(opis.luk||0)/o.r-Math.PI/2);
      opis.czekaj = typeof id==='object' ? id.klatki : 0;
    }
    await h.runFrames(id==='c'?110:opis.czekaj||75);
    if(id==='c')opis.polozenie=window.__polozenie();
    opis.lad=h.ringSzeroki?.stan();
    const stat=h.stats(), oko=stat.kamera.pozycja;
    return {...opis,near:+ostatniNear.toFixed(1),oko:[oko[0]-s.x,oko[1]-s.y,oko[2]],przod:kam.cam.przod.slice(),sync:stat.pipelineSync};
  };
  window.__zmierzKadr = async n => {
    // Pomiary wyłącznie na klatkach gry, przed odczytem PNG. To te same odstępy co pod P.
    h.perf.wyczysc();
    const od = C.gpuFrameId;
    await h.runFrames(n);
    const doId = C.gpuFrameId, m = h.perf.stan(), wyniki = [];
    await h.runFrames(24); // wyniki znaczników pojawiają się z opóźnieniem
    for (let f = od; f < doId; f++) {
      const ms = C.gpuFrameMsOf(f);
      if (ms >= 0) wyniki.push(ms);
    }
    wyniki.sort((a, b) => a - b);
    const j = wyniki.length >> 1;
    const gpu = wyniki.length ? (wyniki[j] + wyniki[(wyniki.length - 1) >> 1]) / 2 : null;
    return { klatkaMs: m.medianaMs, gpuMs: gpu === null ? null : +gpu.toFixed(3), klatki: m.probki, probkiGPU: wyniki.length,
      rysunki: h.stats().klatka.rysunki, trojkaty: C.lastFrameRenderInfo?.total?.triangles };
  };
  return { R: o.r, katR01: o.kat, slonce, start: h.stats().kamera.stan, ladowanieMs: h.stats().czasy.ladowanieMs };
}

export async function kadry({js, zdjecie, args, raport, zapisz}) {
  raport.swiat = await js('return (' + naStronie + ')()');
  raport.kadry = {};
  const co = args.sceny ? args.sceny.split(',') : [
    ...(args.pomiar ? ['c','d','e'] : []),
    ...(args.kadry ? ['port','port2','kanal','kanal2','kanal3','kanal4','kanal5','kanal6','kanal7','kanal8','rondo','rondo2','caly','slonce','slonce2','cien','cien2'] : [])
  ];
  for (const id of co) {
    const k = await js('return window.__ustawKadr('+JSON.stringify(id)+')');
    const mierz = ['c','d','e'].includes(id);
    if (mierz) Object.assign(k, await js('return window.__zmierzKadr(180)'));
    await zdjecie(id);
    if (mierz) {
      const {pamiecUstalona}=await import('./pamiec-procesow.mjs');
      k.procesy=await pamiecUstalona();
      k.pamiec=k.procesy.ram;
      console.log(id,JSON.stringify(k));
    }
    raport.kadry[id]=k;
    zapisz();
  }
  await js('window.__koniecKadrow();return 1');
}
