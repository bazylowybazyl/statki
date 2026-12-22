import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { daneModelu } from './helpers/aiScena.mjs';
import { rozstawPodpor } from '../src/okrety-szkielet/przyziemienie.js';
import { podwozieAtlasa } from '../src/3d/okretySzkielet/podwozie3D.js';
import { oplywAtlasa } from '../src/3d/okretySzkielet/oplyw3D.js';
import { podmuch } from '../src/3d/okretySzkielet/podmuch3D.js';
import { DyszeOkretu } from '../src/3d/okretySzkielet/dysze3D.js';
import { naciskDysz } from '../src/gra/planeta21/strugi.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { kadrNieba } from '../dema/planeta-seamless/nieboGry.js';
import { ustawPowloke } from '../dema/planeta-seamless/chmury.js';

const R = 5675000, k = { x: 12030000, y: -9123000, R };
const atlas = await daneModelu('atlas');
const woda = przygotujPole({width:32,height:16,data:new Uint8Array(32*16*4),
  heightM:new Int16Array(32*16).fill(-1400), temp:new Uint8Array(32*16), moist:new Uint8Array(32*16)},R,21);
// Obrót połączony z odejmowaniem początku kamery.
const lokalna = new THREE.Matrix4().set(0,1,0,0, 0,0,1,0, 1,0,0,-R, 0,0,0,1);
const u = { X: k.x-6140, Y: -k.y+1170 };

function dysze() {
  const pos = { x: R+6140+300,y:-1170,z:0 };
  const n = { plyta:1, os:[-1,0,0], wylot:[pos.x-90,pos.y+50,0], r:12, stan:{power:1}, ster:1, grupa:'dol' };
  const main = { ...n, wylot:[pos.x-60,pos.y-180,0], p:[-650,-110,0], plyta:2, r:28 };
  return { okret:{ model:{bodies:[{pos}]}, stan:{stan:new Uint8Array(3)} },
    zasilanie:{sterowanie:true}, lista:[n], glowne:[main] };
}
function rdzen() {
  const zgloszone = new Set();
  return { scene:new THREE.Scene(), zgloszone, warmup:{add(w) {
    assert.equal(w.phase,'loading');
    for (const o of w.objects()) zgloszone.add(o);
  }} };
}

test('horyzont zostaje na granicy przelotu, a w pionowym kadrze ziemi odpada praca nad niebem', () => {
  const c = new THREE.PerspectiveCamera(51,1.8,1,R*20);
  const a = new THREE.Vector4(), b = new THREE.Vector4();
  c.updateMatrixWorld();
  assert.equal(kadrNieba(a,c,R,141000),false);
  c.rotation.x=1.28;
  c.updateMatrixWorld();
  assert.equal(kadrNieba(a,c,R,141000),true);
  c.rotation.x=0;
  c.updateMatrixWorld();
  assert.equal(kadrNieba(a,c,R,6*R),true);
  assert.ok(a.x<0.24 && a.y<0.35 && a.z===0 && a.w===0);
  c.rotation.x=Math.PI;
  c.updateMatrixWorld();
  assert.equal(kadrNieba(a,c,R,6*R),false);
  ustawPowloke(a,R,12000,true);
  ustawPowloke(b,R,119990,true);
  assert.equal(a.x,b.x);
  assert.equal(a.y,b.y);
  assert.equal(a.w,b.w);
  assert.ok(b.z>a.z);
});

test('ciśnienie na wodzie trafia pod czynne dysze boczne i MAIN, niezależnie od kamery', () => {
  const s = { nad:300 }, d=dysze(), p=naciskDysz(k,woda);
  p.ustaw(s,d,lokalna,u,0);
  assert.ok(p.ustaw(s,d,lokalna,u,0.2)>0.42);
  for(const [i,x] of [[0,50],[7,-180]]) {
    assert.equal(p.rodzaj[i].x,1);
    const v=p.miejsca[i];
    assert.ok(Math.abs(v.z)<0.02 && Math.abs(v.x-x)<0.02 && v.w>0.42,JSON.stringify(v));
  }
  const inna=lokalna.clone(); inna.elements[12]=-380;
  const start=p.miejsca[0].w;
  p.ustaw(s,d,inna,u,0.2);
  assert.ok(Math.abs(p.miejsca[0].x+330)<0.01 && p.miejsca[0].w===start);
  d.okret.stan.stan[1]=1;
  for(let i=1;i<20;i++) p.ustaw(s,d,lokalna,u,0.2+i*0.2);
  assert.equal(p.miejsca[0].w,0);
  assert.ok(p.miejsca[7].w>0.42);
  d.glowne[0].os=[0,-1,0];
  for(let i=1;i<20;i++) p.ustaw(s,d,lokalna,u,4+i*0.2);
  assert.equal(p.miejsca[7].w,0);
});

test('po przyziemieniu strugi główne wygasają aż do startu', () => {
  const d=new DyszeOkretu({ d:atlas, stan:{M:atlas.M} },{});
  const jalowy=d.ciag;
  assert.ok(jalowy>0);
  for (let i=0;i<180;i++) d.steruj({glowny:0},1/60,null,true);
  assert.ok(d.ciag<0.003);
  for (let i=0;i<60;i++) d.steruj({glowny:1},1/60);
  assert.ok(d.ciag>jalowy);
});

test('kolejny rozbryzg powstaje tam, gdzie śródokręcie uderza w wodę', () => {
  const p=naciskDysz(k,woda);
  const s={rozbity:true,czasWraku:6,nad:68,vz:-75,kontaktWoda:true,kontaktX:R,kontaktY:0,kontaktZ:0,uderzenie:240,poslizg:21};
  const rama=lokalna.clone().invert().setPosition(R+68+6140,-1170,0);
  p.ustaw(s,null,lokalna,u,6,rama);
  const v=p.miejsca[5];
  assert.ok(v.w>0.8 && Math.abs(v.x+84)<0.02 && Math.abs(v.z)<0.02);
  assert.equal(p.miejsca[0].w,0,'para nie wgniata fali');
  s.vz=4;
  for(let i=1;i<=16;i++) p.ustaw(s,null,lokalna,u,6+i*0.25,rama);
  assert.equal(p.miejsca[5].w,0);
});

test('ślad po wodowaniu jest przy burtach także bez czynnych silników', () => {
  const p=naciskDysz(k,woda);
  const a={naGruncie:true,woda:true,nad:71,piasek:0,snieg:0,v:42,udar:0};
  const rama=lokalna.clone().invert().setPosition(R+71+6140,-1170,0);
  const moc=p.ustaw(a,null,lokalna,u,1,rama);
  assert.ok(moc>0.6 && p.trafienia[2].w>0.6);
  assert.ok(p.trafienia[2].z<0 && p.trafienia[3].z>0);
  assert.equal(p.miejsca[2].w,0,'brak dołka po nieczynnej dyszy');
  a.v=0;
  for(let i=1;i<=16;i++) p.ustaw(a,null,lokalna,u,1+i*0.25,rama);
  assert.equal(p.trafienia[2].w,0);
});

test('cztery stopy pokrywają się z końcami goleni z fizyki, obie klapy wychylają się w dół', () => {
  const core=rdzen(), r=rozstawPodpor(atlas.obrys,new Float64Array(12));
  const okrety={envMapNowy:new THREE.Texture(),obrotOtoczenia:new THREE.Euler()};
  const ustaw=podwozieAtlasa(core,core.scene,okrety,r);
  const a={klapy:1,podwozie:1,noga0:0,noga1:12,noga2:26,noga3:83};
  ustaw(a);
  const m=new THREE.Matrix4(), [skrzydla,klapy,nogi,stopy]=core.scene.children;
  assert.equal(core.zgloszone.size,4);
  assert.equal(skrzydla.material.envMap,okrety.envMapNowy,'to samo niebo co płyty');
  assert.equal(skrzydla.material.envMapRotation,okrety.obrotOtoczenia,'łuna idzie za Słońcem');
  for(const o of core.scene.children) {
    assert.ok(o.visible && o.material===skrzydla.material && core.zgloszone.has(o));
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  }
  for(let i=0;i<4;i++) {
    stopy.getMatrixAt(i,m);
    const v=new THREE.Vector3().setFromMatrixPosition(m);
    assert.ok(Math.abs(v.z-r[3*i+2]+a['noga'+i])<0.0001);
    assert.ok(Math.abs(v.x-r[3*i])<0.0001 && Math.abs(v.y-r[3*i+1])<0.0001);
    nogi.getMatrixAt(i,m);
    assert.equal(m.elements[14],v.z);
  }
  for(let i=0;i<2;i++) {
    klapy.getMatrixAt(i,m);
    assert.ok(m.determinant()>0);
    assert.ok(new THREE.Vector3(-100,0,0).applyMatrix4(m).z< -90);
  }
  ustaw({klapy:0,podwozie:0});
  assert.ok(core.scene.children.every(o=>!o.visible));
});

test('smugi i podmuch budują grafy w rozgrzewce i znikają w próżni', () => {
  const core=rdzen(), d=dysze(), p=naciskDysz(k,woda), s={ nad:300, predkosc:4500,
    zar:0.91, mach:11, q:7100, rho:0.001, elektrony:1e19, przeplywX:-1, przeplywY:0,
    przeplywZ:0, klapy:0, odstepFali:4, nosna:3, alfa:0.02 };
  const gaz=oplywAtlasa(core,core.scene,atlas);
  const pyl=podmuch(core,p);
  gaz(s,0.2,0.9);
  p.ustaw(s,d,lokalna,u,0);
  const moc=p.ustaw(s,d,lokalna,u,0.2);
  pyl.ustaw(moc,0.2,0.9,core.scene,lokalna);
  assert.equal(core.zgloszone.size,2);
  const canvas={width:1,height:1,style:{},addEventListener(){},removeEventListener(){},getContext(){return null;}};
  const renderer=new THREE.WebGPURenderer({canvas});
  renderer.hasFeature=()=>false;
  for(const o of core.zgloszone) {
    assert.ok(o.visible && o.geometry.isInstancedBufferGeometry);
    assert.ok(o.geometry.instanceCount>1000);
    for(const a of Object.values(o.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
    const b=renderer.backend.createNodeBuilder(o,renderer);
    b.material=b.context.material=o.material;
    b.camera=new THREE.PerspectiveCamera();
    b.scene=core.scene;
    b.build();
    assert.match(b.fragmentShader,/inverseSqrt/);
    assert.match(b.vertexShader,/vGazBarwa/);
    assert.doesNotMatch(b.vertexShader+b.fragmentShader,/\b(NaN|Infinity|undefined)\b/);
  }
  gaz({...s,rho:0,q:0},0.3,1);
  pyl.ustaw(0,4,0.9,core.scene,lokalna);
  assert.ok(core.scene.children.every(o=>!o.visible));
});
