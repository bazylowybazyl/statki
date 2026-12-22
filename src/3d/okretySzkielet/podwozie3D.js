// Atlas – dwie wysuwane powierzchnie nośne, hamulce na krawędzi spływu
// i cztery podpory. Początek w układzie płyt P0, wymiary w metrach.
import * as THREE from 'three/webgpu';
import { MeshBuilder3D, SHIP3D_MAT as M } from '../ships3d/meshBuilder3D.js';
import { createShipMaterial } from '../ships3d/shipMaterials3D.tsl.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { zastosujSwiatloKadluba } from './swiatloKadluba.js';
import { widokWAtmosferze } from './atmosfera.js';
import { SKRZYDLO, polozenieSkrzydla, dlugoscKlapy, poczatekKlapy } from '../../okrety-szkielet/skrzydlaAtlasa.js';

const poszycie = { mat: M.PANEL, wallMat: M.METAL, bevelMat: M.STEEL, bevel: 3, bevelBottom: 3, bottom: true };
const okucie = { mat: M.DARK, bevel: 2, bevelBottom: 2, corner: 5 };
const { zawias, poziom, gruboscKlapy } = SKRZYDLO;

function skrzydlo() {
  const b = new MeshBuilder3D();
  b.prism([[-369,-55],[-33,-55],[-25,-28],[-252,319],[-292,365],[-369,365]], -11, 11, poszycie);
  b.prism([[-40,-32],[-22,-29],[-248,323],[-293,372],[-309,367],[-267,312]], -13, 13,
    { ...poszycie, mat: M.STEEL });
  // Skrajna szyna oraz cienkie paski pozycyjne na obu powierzchniach.
  b.box(-342,361,0,124,23,29,{...okucie, mat:M.PAINT});
  b.box(-303,373,0,32,3,7,{mat:M.E_ICE});
  for (const strona of [-1,1]) {
    const z = strona*12;
    for (let i=0; i<5; i++) {
      const y = 52 + i*55;
      const x = -103 - i*36;
      b.prism([[-357,y],[x,y],[x-33,y+50],[-357,y+50]], z-2, z+2,
        { mat:i === 4 ? M.TRIM : i%2 ? M.PAINT : M.PANEL, bottom:true, bevel:1, bevelBottom:1 });
    }
    b.box(-329,160,z,29,325,9,okucie);
    b.box(-329,226,z+4*strona,8,105,4,{mat:M.STEEL});
    for (let i=0; i<3; i++) b.box(-329,90+32*i,z+5*strona,11,14,2,{mat:M.E_AMBER});
  }
  for (const y of [65,190,317]) {
    b.cylinder([zawias,y-19,0],[zawias,y+19,0],14,14,{mat:M.METAL,seg:12});
    b.box(-356,y,0,37,29,31,okucie);
  }
  return b;
}

function klapa() {
  const b = new MeshBuilder3D();
  for (let i=0;i<3;i++) {
    const y = poczatekKlapy(i), x = -dlugoscKlapy(i);
    b.prism([[x,y],[-8,y],[-8,y+114],[x+26,y+114]],-gruboscKlapy,gruboscKlapy,{...poszycie,mat:M.PAINT});
    b.box(-26,y+56,0,44,28,21,okucie);
    for (const z of [-8,8]) {
      b.prism([[x+14,y+5],[x+25,y+5],[x+48,y+107],[x+37,y+107]],z-1,z+1,{mat:M.TRIM,bottom:true});
      for (let j=0;j<4;j++) b.box(-62,y+16+j*25,z,38,8,4,{mat:M.DARK,bevel:1});
    }
  }
  return b;
}

function golen() {
  const b = new MeshBuilder3D();
  b.cylinder([0,0,9],[0,0,106],14,18,{mat:M.BRIGHT});
  b.cylinder([0,0,48],[0,0,114],23,31,{mat:M.PANEL});
  for (const z of [40,51,82]) b.cylinder([0,0,z],[0,0,z+7],25,25,{mat:z===51?M.STEEL:M.METAL});
  for (const s of [-1,1]) {
    b.cylinder([13*s,0,8],[66*s,0,107],6,9,{mat:M.STEEL,seg:8});
    b.cylinder([31*s,0,43],[66*s,0,107],11,13,{mat:M.DARK,seg:8});
  }
  return b;
}

function stopa() {
  const b = new MeshBuilder3D();
  b.box(0,0,7,130,79,14,{...okucie,corner:15});
  b.box(0,0,17,107,63,12,{...okucie,mat:M.STEEL,corner:12});
  b.cylinder([0,-31,22],[0,31,22],18,18,{mat:M.PANEL,seg:12});
  for (const s of [-1,1]) {
    b.box(0,39*s,9,48,3,5,{mat:M.E_AMBER});
    b.box(44*s,0,22,12,52,5,{mat:M.METAL});
  }
  return b;
}

/** `okrety` — `SwiatOkretow3D`: niebo „kosmos” i obrót łuny za Słońcem, te same co na płytach nowego wyglądu. */
export function podwozieAtlasa(core, grupa, okrety, podpory) {
  const material = widokWAtmosferze(zastosujSwiatloKadluba(
    createShipMaterial({panelW:28,panelH:14,name:'Atlas – mechanizacja'}), {tag:'klapy'}));
  material.envMap = okrety.envMapNowy;
  material.envMapRotation = okrety.obrotOtoczenia;
  const siatki = [];
  function partia(model, n) {
    const mesh = new THREE.InstancedMesh(model.toGeometry(THREE),material,n);
    mesh.frustumCulled = false;
    mesh.visible = false;
    grupa.add(mesh);
    siatki.push(mesh);
    return mesh;
  }
  const nosne = partia(skrzydlo(),2), stery = partia(klapa(),2);
  const nogi = partia(golen(),4), stopy = partia(stopa(),4);
  core.warmup.add({name:material.name,objects:()=>siatki,layer:0,phase:'loading',variant:WARIANT_INSTANCJI});
  const m = new THREE.Matrix4(), r = new THREE.Matrix4(), skala = new THREE.Vector3();
  const wysuniecie = new Float64Array(4);
  return function ustaw(s) {
    const k = s.klapy;
    nosne.visible = stery.visible = k > 0.001;
    if (nosne.visible) {
      // Druga burta obrócona, a nie odbita ujemną skalą instancji.
      for (let i=0; i<2; i++) {
        const znak = i === 0 ? 1 : -1;
        const y = znak*polozenieSkrzydla(k);
        m.makeRotationX(i*Math.PI).setPosition(0,y,poziom);
        nosne.setMatrixAt(i,m);
        r.makeRotationY(-znak*SKRZYDLO.kat*k);
        m.setPosition(zawias,y,poziom).multiply(r);
        stery.setMatrixAt(i,m);
      }
      nosne.instanceMatrix.needsUpdate = stery.instanceMatrix.needsUpdate = true;
    }
    nogi.visible = stopy.visible = s.podwozie > 0.1;
    if (nogi.visible) {
      wysuniecie[0]=s.noga0; wysuniecie[1]=s.noga1; wysuniecie[2]=s.noga2; wysuniecie[3]=s.noga3;
      for (let i=0;i<4;i++) {
        const x=podpory[3*i], y=podpory[3*i+1], z=podpory[3*i+2]*s.podwozie-wysuniecie[i];
        m.makeTranslation(x,y,z);
        stopy.setMatrixAt(i,m);
        m.scale(skala.set(1,1,Math.max(0.1,(-z-30)/100)));
        nogi.setMatrixAt(i,m);
      }
      stopy.instanceMatrix.needsUpdate = nogi.instanceMatrix.needsUpdate = true;
    }
  };
}
