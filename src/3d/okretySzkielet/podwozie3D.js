// Podwozie okrętu gracza: cztery podpory. Początek w układzie płyt P0, wymiary w metrach. Klapy z pancerza: `klapy3D.js`.
import * as THREE from 'three/webgpu';
import { MeshBuilder3D, SHIP3D_MAT as M } from '../ships3d/meshBuilder3D.js';
import { createShipMaterial } from '../ships3d/shipMaterials3D.tsl.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { zastosujSwiatloKadluba } from './swiatloKadluba.js';
import { widokWAtmosferze } from './atmosfera.js';

const okucie = { mat: M.DARK, bevel: 2, bevelBottom: 2, corner: 5 };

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
export function podwozieOkretu(core, grupa, okrety, podpory) {
  const material = widokWAtmosferze(zastosujSwiatloKadluba(
    createShipMaterial({panelW:28,panelH:14,name:'okręt — mechanizacja'}), {tag:'klapy'}));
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
  const nogi = partia(golen(),4), stopy = partia(stopa(),4);
  core.warmup.add({name:material.name,objects:()=>siatki,layer:0,phase:'loading',variant:WARIANT_INSTANCJI});
  const m = new THREE.Matrix4(), skala = new THREE.Vector3();
  const wysuniecie = new Float64Array(4);
  /** `rozmiar` — grubość podpór względem superkapitału. */
  function ustaw(s, rozmiar = 1) {
    nogi.visible = stopy.visible = s.podwozie > 0.1;
    if (nogi.visible) {
      wysuniecie[0]=s.noga0; wysuniecie[1]=s.noga1; wysuniecie[2]=s.noga2; wysuniecie[3]=s.noga3;
      for (let i=0;i<4;i++) {
        const x=podpory[3*i], y=podpory[3*i+1], z=podpory[3*i+2]*s.podwozie-wysuniecie[i];
        m.makeTranslation(x,y,z).scale(skala.set(rozmiar,rozmiar,rozmiar));
        stopy.setMatrixAt(i,m);
        m.makeTranslation(x,y,z).scale(skala.set(rozmiar,rozmiar,Math.max(0.1,(-z-30*rozmiar)/100)));
        nogi.setMatrixAt(i,m);
      }
      stopy.instanceMatrix.needsUpdate = nogi.instanceMatrix.needsUpdate = true;
    }
  }
  return { ustaw, material };
}
