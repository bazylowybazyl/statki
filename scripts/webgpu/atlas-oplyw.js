// Osobna próba po zakończeniu lotu. Żadnego odczytu pól podczas gry.
import { Matrix4, Vector3 } from 'three/webgpu';
import { Fn, clamp, float, instanceIndex, instancedArray, ivec3, texture3D, vec3, vec4 } from 'three/tsl';
import { przecieki } from '../../dema/planeta-seamless/rzutCisnienia.js';
import { oplywKadluba } from '../../src/gra/planeta21/oplywKadluba.js';
import { wirChmur } from '../../src/gra/planeta21/wirChmur.js';

export async function sprawdzOplyw(renderer, model, znacznik) {
  const op = oplywKadluba(model.mapa);
  const {predkosc, cisnienie, transport} = op.pola;
  const {width:X, height:Y, depth:Z} = predkosc.image;
  const sondy = instancedArray(X*Y*Z, 'vec4');
  const odczyt = (t,id) => texture3D(t,clamp(id,ivec3(0),ivec3(X-1,Y-1,Z-1))).setSampler(false).toVar();
  const pomiar = Fn(() => {
    const j = instanceIndex, id = ivec3(j.mod(X),j.div(X).mod(Y),j.div(X*Y)).toVar();
    const wektor = odczyt(predkosc,id);
    const osie = [[1,0,0],[0,1,0],[0,0,1]];
    const s = osie.map(os=>odczyt(predkosc,id.sub(ivec3(...os))));
    const [x,y,z] = osie.map((os,i)=>odczyt(predkosc,id.add(ivec3(...os))).xyz.sub(s[i].xyz));
    const wir = vec3(y.z.sub(z.y),z.x.sub(x.z),x.y.sub(y.x)).mul(0.5).length();
    const ruch = odczyt(transport,id);
    const powietrze = wektor.w.oneMinus();
    sondy.element(j).assign(vec4(odczyt(cisnienie,id).y,przecieki(wektor,s),wir,ruch.xyz.length()).mul(powietrze));
  })().compute(X*Y*Z,[128]).setName('pomiarOplywuAtlasa');
  // Prace diagnostyczne budujemy niezależnie od rozgrzewki gry.
  const jadra = [];
  op.warm({compute:k=>jadra.push(k)});
  for (const k of [...jadra,pomiar]) await renderer.computeAsync(k);
  const s = {klapy:0, predkosc:950, przeplywX:0, przeplywY:0, przeplywZ:1};
  const m = new Matrix4(), w = new Vector3();
  const d = {okret:{stan:{stan:[0]}},zasilanie:{sterowanie:true},glowne:[],lista:[]};
  for (const x of [-520,440]) for (const y of [-144,144]) {
    d.lista.push({p:[x,y,-100], d:[0,0,-1], r:17, stan:{power:1}, ster:1, plyta:0});
  }
  async function proba(dysze, iteracje=80) {
    const start=znacznik();
    for(let i=0;i<iteracje;i++) {
      op.ustaw(s,m,(i+0.1)/60,w,dysze,i===0);
      op.update(renderer);
    }
    const stop=znacznik();
    renderer.compute(pomiar);
    const buf=new Float32Array(await renderer.getArrayBufferAsync(sondy.value));
    const sum=[0,0,0,0];
    let maksimum=0;
    for(let i=0;i<buf.length;i+=4) {
      for(let j=0;j<4;j++) sum[j]+=buf[i+j]**2;
      maksimum=Math.max(maksimum,buf[i+3]);
    }
    const [przed,po,wirowosc,ruch]=sum.map(n=>Math.sqrt(n/(X*Y*Z)));
    return {przed,po,wirowosc,ruch,maksimum,ms:((await stop)-(await start))/iteracje};
  }
  const plasko=await proba(null);
  s.klapy=1;
  const klapy=await proba(null);
  s.klapy=s.predkosc=0;
  const dysze=await proba(d);
  const cisza=await proba(null,8);
  const bilans = await bilansKropel(renderer, model);
  return {plasko,klapy,dysze,cisza,bilans};
}

// Przepuszczamy jednorodną chmurę przez rzeczywisty transport 3D.
// Środek powinien się opróżnić, a obok powinien powstać wał. Osobno
// liczymy ubytek i przyrost, bo sama ciemna dziura przeszłaby test obrazu.
async function bilansKropel(renderer, model) {
  const R = 5675000, N = 192, warstwy = 5;
  const w = wirChmur({x:0, y:0, R}, new Matrix4());
  const m = new Matrix4(), u = {X:0, Y:0};
  const g = { d:{klucz:'atlas',obrys:model.obrys}, partie:{grupa:{matrix:m}} };
  const s = { klapy:0, predkosc:1000, rho:0.72, q:360000, cd:1.178,
    przeplywX:0, przeplywY:0, przeplywZ:1 };
  for (let i=0; i<=120; i++) {
    s.h=13000-100*i;
    m.makeTranslation(0,0,R+s.h);
    w.ustaw(s,g,u,i/10,0);
  }
  w.ustaw(null,g,u,19,0);
  const ile = N*N*warstwy;
  const sondy = instancedArray(ile, 'float');
  const przekroj = Fn(() => {
    const j = instanceIndex;
    const x = float(j.mod(N)).add(0.5).sub(N/2).mul(12/N);
    const y = float(j.div(N).mod(N)).add(0.5).sub(N/2).mul(12/N);
    const z = float(j.div(N*N)).mul(2).add(R/1000+2);
    sondy.element(j).assign(w.przeplyw(vec3(x,y,z)).w);
  })().compute(ile,[128]).setName('pomiarTransportuKropel');
  const prace = [];
  w.krok.update({renderer:{compute:k=>prace.push(...k)}});
  for (const k of [...prace,przekroj]) await renderer.computeAsync(k);
  const dane = new Float32Array(await renderer.getArrayBufferAsync(sondy.value));
  const wynik=[];
  for (let a=0; a<warstwy; a++) {
    let ubytek=0, wal=0;
    const j=a*N*N;
    for (let i=j; i<j+N*N; i++) {
      ubytek+=Math.max(0,1-dane[i]);
      wal+=Math.max(0,dane[i]-1);
    }
    wynik.push({ h:2+2*a, srodek:dane[j+N*(N/2)+N/2], ubytek, wal, stosunek:wal/ubytek });
  }
  return wynik;
}
