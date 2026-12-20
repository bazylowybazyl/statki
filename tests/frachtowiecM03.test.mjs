import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, LoopOnce, Vector3, Box3, Triangle } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const dir = new URL('../assets/terra-nova/frachtowiec-m03/', import.meta.url);
const spec = JSON.parse(readFileSync(new URL('gniazda.json', dir)));
const glbXYZ = ([x,y,z]) => [x,z,-y];

async function load(file) {
  const b = readFileSync(new URL(file, dir));
  assert.equal(b.readUInt32LE(8), b.length);
  const bytes = b.readUInt32LE(12);
  const gltf = JSON.parse(b.subarray(20,20+bytes));
  // Node nie ma dekodera obrazu. Pomijamy dwa nadruki, zachowujemy siatki, klipy i cały bufor binarny.
  if (gltf.textures) {
    for (const mat of gltf.materials) delete mat.pbrMetallicRoughness?.baseColorTexture;
    delete gltf.textures;
    delete gltf.images;
    const desc = Buffer.from(JSON.stringify(gltf));
    assert.ok(desc.length <= bytes);
    b.fill(32,20,20+bytes);
    desc.copy(b,20);
  }
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength), '');
}

function near(value, expected, who) {
  assert.ok(value.distanceTo(new Vector3(...expected)) < .0001, who+' '+value.toArray()+' ≠ '+expected);
}

function play({scene,animations}, name) {
  const mixer = new AnimationMixer(scene);
  const clip = animations.find(a=>a.name===name);
  assert.ok(clip,name);
  const action = mixer.clipAction(clip);
  action.setLoop(LoopOnce,1);
  action.clampWhenFinished = true;
  action.play();
  return frame => {
    mixer.setTime((frame-1)/spec.fps);
    scene.updateMatrixWorld(true);
  };
}

function pos(scene,name) {
  const o = scene.getObjectByName(name);
  assert.ok(o, name);
  return o.getWorldPosition(new Vector3());
}

// Pełna obwiednia przesuwu od środka kieszeni do |y|=135. Odejmujemy tolerancję
// styku z podporą. Uproszczone bryły LOD również muszą pozostawić wolne przejście.
function sprawdzDrogiBoczne(scene) {
  const tri = new Triangle();
  const slots = spec.ladownia.gniazda.map(({id,xyz:[x,y,z]})=>{
    const a = glbXYZ([x-27,y>0?14.5:-151.5,z-14]);
    const b = glbXYZ([x+27,y>0?151.5:-14.5,z+14]);
    return [id,new Box3().setFromPoints([new Vector3(...a),new Vector3(...b)]).expandByScalar(-1e-4)];
  });
  for (const root of scene.getObjectByName('TN_M').children) {
    if(root.name.startsWith('detal__kontener')) continue;
    root.traverse(o=>{
      if(!o.isMesh) return;
      const {index,attributes:{position}} = o.geometry;
      const bounds = new Box3().setFromObject(o);
      const boxes = slots.filter(([,b])=>b.intersectsBox(bounds));
      if(!boxes.length) return;
      for(let i=0; i<index.count; i+=3) {
        tri.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
        tri.a.applyMatrix4(o.matrixWorld);
        tri.b.applyMatrix4(o.matrixWorld);
        tri.c.applyMatrix4(o.matrixWorld);
        for(const [id,b] of boxes) {
          if(b.intersectsTriangle(tri)) assert.fail(root.name+' blokuje wyjazd z gniazda '+id);
        }
      }
    });
  }
}

for (const {lod,plik,trojkaty} of spec.lod) {
  test('TN M03 • LOD'+lod+' • budżet, gniazda, otwarcie i powrót',async()=>{
    const asset = await load(plik);
    const {scene} = asset;
    let count = 0;
    scene.traverse(o=>{ if(o.isMesh) count += o.geometry.index.count/3; });
    assert.equal(count,trojkaty);
    assert.ok(count <= [34000,7000,2000][lod]);
    assert.deepEqual(asset.animations.map(a=>a.name), spec.klipy.map(k=>k.nazwa));
    assert.equal(spec.ladownia.gniazda.length,32);
    assert.equal(spec.ladownia.gniazda.filter(g=>g.lakier).length,22);
    for (const g of spec.ladownia.gniazda) {
      near(pos(scene,'SLOT_'+g.id),glbXYZ(g.xyz),g.id);
      if (g.lakier) near(pos(scene,'detal__kontener-'+g.id),glbXYZ(g.xyz),g.id);
    }
    const seek = play(asset,'Cykl_M03');
    const top = scene.getObjectByName('TN_DZIOB_G');
    const bottom = scene.getObjectByName('TN_DZIOB_D');
    const panel = scene.getObjectByName('detal__pokrywa-2-P');
    seek(32);
    assert.ok(Math.abs(top.rotation.z-Math.PI/15)<1e-5);
    assert.ok(Math.abs(bottom.rotation.z+Math.PI/15)<1e-5);
    seek(96);
    near(pos(scene,'DOCK_TCP'),[492,-13.75,0],'sprzęg');
    seek(140);
    near(panel.position,[78,51.78,73.5],'luk otwarty');
    for (const side of ['P','L']) {
      for (const op of ['Otwieranie','Zamykanie']) {
        const clip = asset.animations.find(a=>a.name===op+'_burty_'+side);
        assert.equal(clip.tracks.length,24);
        assert.ok(clip.tracks.every(t=>t.name.startsWith('BURTA_'+side+'_')));
      }
    }
    seek(440);
    sprawdzDrogiBoczne(scene);
    near(panel.position,[78,51.78,24.5],'luk zamknięty');
    for (const s of [1,-1]) {
      for (let k=1; k<=4; ++k) {
        for (const [part,h] of [['G',43],['D',-36.8]]) {
          for(let i=1;i<=3;i++) {
            const name='BURTA_'+(s>0?'L':'P')+'_'+k+'_'+part+i;
            near(pos(scene,name),[358-k*140,h,-s*spec.burty.absY[i-1]],name);
          }
        }
      }
    }
    seek(680);
    near(pos(scene,'BURTA_P_2_G1'),[78,9.34,53.15],'burta zamknięta');
    near(pos(scene,'DOCK_TCP'),[492,-13.75,0],'sprzęg podczas obsługi');
    seek(spec.klatki[1]);
    near(pos(scene,'DOCK_TCP'),[436,-13.75,0],'sprzęg schowany');
    assert.ok(top.quaternion.angleTo(bottom.quaternion)<1e-5);
  });
}

test('M03 • przeładunek od góry i z boku oraz powrót obu skrzyń',async()=>{
  const asset = await load('M03-pokaz.glb');
  const {scene} = asset;
  const seek = play(asset,'Przeladunek_M03');
  const name = 'detal__kontener-21-P-G';
  const bok = 'detal__kontener-'+spec.burty.przyklad;
  for(let f=1; f<=spec.klatki[1]; ++f) {
    seek(f);
    if(f===440) sprawdzDrogiBoczne(scene);
    if(f>=96 && f<=684) near(pos(scene,'DOCK_TCP'),pos(scene,'M03_KOLNIERZ').toArray(),'dok');
    if(f<=400 || f>=680) near(pos(scene,'BURTA_P_2_G1'),[78,9.34,53.15],'burta zamknięta');
    if(f>=396) near(pos(scene,'detal__pokrywa-2-P'),[78,51.78,24.5],'dach zamknięty');
    near(pos(scene,'detal__kontener-22-P-G'),pos(scene,'SLOT_22-P-G').toArray(),'nad skrzynią');
    if(f<=482 || f>=598) near(pos(scene,bok),pos(scene,'SLOT_22-P-D').toArray(),'powrót z boku');
    if(f>=526 && f<=554) {
      near(pos(scene,bok),glbXYZ(spec.burty.stol),'stół boczny');
      near(pos(scene,bok),pos(scene,'M03_BOK_ODBIOR').toArray(),'stół boczny');
    }
    if((f>=474 && f<=526) || (f>=554 && f<=606)) {
      for(const key of ['AG','AD','BG','BD']) {
        near(pos(scene,'BOK_22-P-D_'+key),pos(scene,'BOK_MAG_'+key).toArray(),key+' klatka '+f);
      }
    }
    if(f===540) assert.ok(pos(scene,'BOK_MAG_AG').z-pos(scene,'BOK_22-P-D_AG').z>8);
    if(f<=184 || f>=332) near(pos(scene,name),pos(scene,'SLOT_21-P-G').toArray(),'gniazdo');
    if(f>=254 && f<=262) near(pos(scene,name),pos(scene,'M03_ODBIOR').toArray(),'stół');
    if((f>=184 && f<=254) || (f>=262 && f<=332)) {
      for(const key of ['AL','AP','BL','BP']) {
        near(pos(scene,'TW_21-P-G_'+key),pos(scene,'TW_M03_'+key).toArray(),key+' klatka '+f);
      }
    }
  }
});

test('M03 • cykl boczny w pliku stanowiska działa niezależnie od suwnicy',async()=>{
  const asset = await load('M03-stanowisko.glb');
  const {scene} = asset;
  const seek = play(asset,'Odbior_bok');
  const start = pos(scene,'M03_TRAWERSA');
  for(const [f,y] of [[440,-156],[474,-47.5],[526,-147.5],[540,-156],[598,-47.5],[640,-156]]) {
    seek(f-440+1);
    near(pos(scene,'M03_BOK_CHWYTAK'),glbXYZ([49+2/3,y,-15.75]),'odbiór boczny '+f);
    near(pos(scene,'M03_TRAWERSA'),start.toArray(),'suwnica w spoczynku');
  }
});

test('M03 • cztery kontenery wymienne i zaczepy trawersy',async()=>{
  for (const paint of ['cegla','miod','petrol','kreda']) {
    const {scene} = await load('K03-'+paint+'.glb');
    const bounds = new Box3().setFromObject(scene,true);
    near(bounds.getSize(new Vector3()),[54,28,33],paint);
    near(bounds.getCenter(new Vector3()),[0,0,0],paint);
    for (const key of ['AL','AP','BL','BP']) {
      near(pos(scene,'TW_'+key+'_'+paint),[key[0]==='A'?25:-25,14,key[1]==='L'?-14.5:14.5],key);
    }
    for (const s of ['L','P']) {
      for (const key of ['AG','AD','BG','BD']) {
        near(pos(scene,'BOK_'+s+'_'+paint+'_'+key),
             [key[0]==='A'?25:-25,key[1]==='G'?12.16:-12.16,s==='L'?-16.5:16.5],key);
      }
    }
  }
});
