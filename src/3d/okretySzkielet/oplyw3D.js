// Sprężenie, ślad plazmowy i kondensacja okrętu gracza. Prędkość, kierunek,
// strumień ciepła i stan jonizacji pochodzą z kroku lotu w workerze.
// Bryły gazu poruszają się w metrach, we wspólnej ramie płyt P0.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, dot, float, fract, max, mix, modelViewMatrix, normalize,
  sin, smoothstep, step, texture3D, uniform, vec3, vec4
} from 'three/tsl';
import { cloudNoiseTexture } from '../planetGen/planetGenNoise3D.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { geometriaObloczkow, obloczki } from '../tsl/obloczki.js';
import { widokWAtmosferze } from './atmosfera.js';
import { klapyModelu } from '../../okrety-szkielet/klapy.js';

const TAU = 2*Math.PI;
const sat = v => Math.max(0, Math.min(1, v));

// Przekroje z mapy płyt. W każdym wycinku łapiemy zewnętrzną część
// pokładu i dna. Wąskie anteny nie mogą zmienić wysokości całego czoła.
function przekroj(m, x) {
  let y0=Infinity, y1=-Infinity, z0=Infinity, z1=-Infinity;
  const ix = Math.floor((x-m.x0)/m.cell);
  for (let j=0;j<m.H;j++) {
    const y = m.y0 + (j+0.5)*m.cell;
    for (let i=Math.max(0,ix-4);i<=Math.min(m.W-1,ix+4);i++) {
      const o = j*m.W+i;
      if (!Number.isFinite(m.bot[o]) || !Number.isFinite(m.top[o])) continue;
      y0=Math.min(y0,y); y1=Math.max(y1,y);
      z0=Math.min(z0,m.bot[o]); z1=Math.max(z1,m.top[o]);
    }
  }
  if (!(y0 < y1)) return null;
  return {x, y:(y0+y1)/2, z:(z0+z1)/2, ry:(y1-y0)/2, rz:(z1-z0)/2};
}

function gazOkretu(d) {
  const zrodla=[], osie=[], dane=[];
  // rodzaj 0 – warstwa przy płytach, 1 – unoszone pasma, 2 – wir za brzegiem klapy,
  // 3 – stożek kondensacji. Wspólny bufor, jeden rysunek.
  function dodaj(x,y,z,faza,nx,ny,nz,rodzaj,r,dl,zar,para) {
    const l = Math.sqrt(nx*nx+ny*ny+nz*nz);
    zrodla.push(x,y,z,faza);
    osie.push(nx/l,ny/l,nz/l,rodzaj);
    dane.push(r,dl,zar,para);
  }
  // Wymiary wzorcowe są z superkapitału (1704 m), mniejszy okręt ma mniejsze kłęby.
  const ob=d.obrys, przod=ob.x1, L=przod-ob.x0, f0=L/1704, W=(ob.y1-ob.y0)/2, H=(ob.z1-ob.z0)/2;
  const nos=przekroj(d.mapa,przod-47*f0);
  for (let i=0;i<34;i++) {
    const a=TAU*i/34, y=Math.cos(a), z=Math.sin(a);
    // Zakrzywiona fala przed dziobem, potem rozszerzenie wzdłuż burt.
    for (let j=0;j<6;j++) {
      const t=(j+0.5)/6, r=Math.sin(t*1.41), x=Math.cos(t*1.41);
      dodaj(przod+(66*x-47)*f0, nos.y+(nos.ry+13*f0)*y*r, nos.z+(nos.rz+9*f0)*z*r,
        i/34, x, y*r, z*r, 0, (10+9*t)*f0, (15+22*t)*f0, 0.19*t, 0.022*t);
    }
  }
  for (let j=0;j<31;j++) {
    const t=j/31, x=przod-61*f0-t*L;
    const c=przekroj(d.mapa,x);
    if (!c) continue;
    const c1=przekroj(d.mapa,x+42*f0) ?? c;
    const n=20+Math.floor(c.ry/(19*f0));
    for(let i=0;i<n;i++) {
      const a=TAU*(i+j*0.37)/n, y=Math.cos(a), z=Math.sin(a);
      const yp=Math.sign(y)*Math.abs(y)**0.68, zp=Math.sign(z)*Math.abs(z)**0.68;
      const nx=((c.ry-c1.ry)*y*y + (c.rz-c1.rz)*z*z)/(42*f0);
      const py=c.y+yp*(c.ry+10*f0), pz=c.z+zp*(c.rz+10*f0);
      const f=1-0.8*t;
      dodaj(x,py,pz,t, nx,y,z,0, (19+13*t)*f0,(52+41*t)*f0, 0.085*f,0.041*f);
      if (i%2 === 0) {
        const k = (j*31+i)*0.61803398875;
        dodaj(x,py,pz,k%1, nx,y,z,1, (3+(k*17)%9)*f0,(35+k%55)*f0,0.24*f,0.06*f);
      }
    }
  }
  // Za wolnym brzegiem największych klap ciągną się smugi pary.
  for(const k of [...klapyModelu(d).klapy].sort((a,b)=>b.pole-a.pole).slice(0,64)) {
    const c=Math.cos(k.kat)*k.dl, s=Math.sin(k.kat)*k.dl;
    for(let i=0;i<9;i++) {
      const u=(i+(k.o*0.37)%1)/9;
      dodaj(k.h[0]-k.m[0]*c+k.n[0]*s, k.h[1]-k.m[1]*c+k.n[1]*s, k.h[2]-k.m[2]*c+k.n[2]*s, u, k.n[0],k.n[1],k.n[2],2,
        (5+u*19)*f0,(20+u*46)*f0,0,0.17*(1-u)**1.6);
    }
  }
  for(let i=0;i<58;i++) {
    const a=TAU*i/58, y=Math.cos(a), z=Math.sin(a);
    for(let j=0;j<6;j++) {
      const t=j/6;
      dodaj(ob.x0+L*0.604-t*0.387*L,(0.72+t*1.03)*W*y,(0.57+t*1.65)*H*z,t,0,y,z,3,
        (24+34*t)*f0,(47+45*t)*f0,0,0.05*(1-t));
    }
  }
  return geometriaObloczkow([['atPunkt',zrodla,4],['atOs',osie,4],['atDane',dane,4]]);
}

function material(oplyw, moce, stan) {
  const pola=obloczki(), szum=cloudNoiseTexture();
  const m=new THREE.MeshBasicNodeMaterial({ transparent:true, depthWrite:false,
    toneMapped:false, side:THREE.DoubleSide, forceSinglePass:true });
  m.name='okręt — fala, jonizacja i kondensacja';
  m.vertexNode=Fn(()=>{
    const punkt=attribute('atPunkt','vec4'), o=attribute('atOs','vec4'), g=attribute('atDane','vec4');
    const wiatr=oplyw.xyz, droga=oplyw.w;
    const klapa=step(1.5,o.w).sub(step(2.5,o.w)), pasmo=step(0.5,o.w).sub(step(1.5,o.w));
    const stozek=step(2.5,o.w);
    const wiek=mix(punkt.w,fract(punkt.w.add(droga.div(2048))),pasmo).toVar();
    const napor=dot(wiatr,o.xyz).negate().saturate().toVar();
    const odstep=stan.x.add(5).mul(napor);
    const p=punkt.xyz.add(o.xyz.mul(odstep)).toVar();
    // Wir odrywa się od wolnego brzegu klapy. Ślad wyciąga strumień, a nie kierunek kamery.
    const kat=wiek.mul(22).sub(droga.mul(TAU/512));
    p.y.addAssign(klapa.mul(wiek).mul(sin(kat)).mul(21));
    p.z.addAssign(klapa.mul(wiek).mul(sin(kat.add(1.57))).mul(21));
    p.addAssign(wiatr.mul(wiek).mul(pasmo.mul(2048).add(klapa.mul(620))));
    p.addAssign(o.xyz.mul(pasmo).mul(wiek).mul(230));
    p.addAssign(wiatr.add(vec3(1,0,0)).mul(stozek).mul(wiek).mul(660));

    // Turbulencje przemieszczają się z gazem. Po 8192 m obie próbki
    // trafiają w ten sam okres tekstury i strumień się nie urywa.
    const uvw=p.mul(vec3(1/512,1/219,1/219)).add(vec3(droga.div(512),0,0)).toVar();
    const n=texture3D(szum,uvw,float(0)).toVar();
    const f=texture3D(szum,uvw.mul(3),float(0)).toVar();
    const wir=n.arg.sub(0.5).add(f.gra.sub(0.5).mul(0.48)).toVar();
    const szarpanie=mix(17,134,wiek).mul(napor.mul(-0.74).add(1));
    p.addAssign(wir.mul(szarpanie));
    const os=normalize(wiatr.add(o.xyz.mul(pasmo.mul(0.145).add(stozek.mul(0.51)))).add(wir.mul(0.12)));
    const plama=smoothstep(0.34,0.64,n.r.mul(0.69).add(f.a.mul(0.31))).toVar();
    const wlokno=mix(1,smoothstep(0,0.12,wiek).mul(smoothstep(0.21,1,wiek).oneMinus()),pasmo);
    const naplyw=smoothstep(-0.53,0.15,dot(wiatr,o.xyz).negate());
    const cieplo=moce.x.mul(g.z).mul(napor.mul(1.18).add(0.64)).mul(naplyw).toVar();
    const wilgoc=mix(mix(moce.y,moce.z,klapa),moce.w,stozek).mul(g.w).toVar();
    const tau=cieplo.add(wilgoc).mul(wlokno).mul(plama.mul(1.35).add(0.16)).toVar();
    const para=vec3(0.74,0.91,1.10).mul(stan.w).toVar();
    const front=napor.mul(0.63).add(plama.mul(0.34)).add(wiek.oneMinus().mul(0.31)).saturate();
    const ogien=mix(vec3(1.75,0.113,0.006),vec3(4.9,1.15,0.135),smoothstep(0.23,0.74,front));
    const jon=mix(vec3(0.76,0.46,3.8),vec3(4.4,5.6,8),smoothstep(0.48,0.95,front));
    const rgb=mix(para,mix(ogien,jon,stan.z.mul(smoothstep(0.53,0.96,front))),
      cieplo.div(max(cieplo.add(wilgoc),0.00001)));
    return pola.rzut(modelViewMatrix.mul(vec4(p,1)).xyz.toVar(),modelViewMatrix.mul(vec4(os,0)).xyz.toVar(),
      g.x, g.y, rgb, tau);
  })();
  m.fragmentNode=Fn(pola.calka)();
  return widokWAtmosferze(m,false,pola.pozycja);
}

export function oplywOkretu(core, grupa, d) {
  const oplyw=uniform(new THREE.Vector4()), moce=uniform(new THREE.Vector4()), stan=uniform(new THREE.Vector4());
  const gaz=new THREE.Mesh(gazOkretu(d),material(oplyw,moce,stan));
  gaz.name=gaz.material.name;
  gaz.frustumCulled=false;
  gaz.visible=false;
  grupa.add(gaz);
  core.warmup.add({name:gaz.name,objects:()=>[gaz],layer:0,phase:'loading',variant:WARIANT_INSTANCJI});
  let t=0, droga=0;
  return function ustaw(s, czas, slonce) {
    const dt=Math.max(0,Math.min(0.25,czas-t));
    t=czas;
    gaz.visible=s.predkosc>84 && s.q>12 && !s.naGruncie;
    if (!gaz.visible) return;
    const para = sat((s.mach-0.44)/0.38)*sat((s.q-1100)/16500)*sat((s.rho-0.007)/0.28);
    const stozek = Math.exp(-((s.mach-1.09)**2)/0.067);
    const smugi = para*(0.2+0.8*sat(Math.abs(s.nosna)/13 + Math.abs(s.alfa)*1.6));
    const skraplanie = para*stozek, wir=para*s.klapy*(0.41+0.59*sat(Math.abs(s.nosna)/10));
    const zar = s.zar*sat(s.q/600);
    gaz.visible=zar+smugi+skraplanie+wir>0.004;
    if (!gaz.visible) return;
    droga=(droga+dt*s.predkosc)%8192;
    oplyw.value.set(s.przeplywX,s.przeplywY,s.przeplywZ,droga);
    moce.value.set(zar,smugi,wir,skraplanie);
    const jony=sat((Math.log10(1+s.elektrony)-15.8)/4.5);
    stan.value.set(s.odstepFali,s.klapy,jony,0.12+0.88*sat((slonce+0.1)*2.8));
  };
}
