// Rzadka siatka 3D. Każdy zajęty kafel ma listę przecinających go
// przekrojów. Od najnowszego, żeby pierwszeństwo miał okręt i jego dysze.
// Nagłówki i przekroje w GPU są w km. Do momentu pakowania operujemy w m.
export const BOK = 128, PION = 12, KAFEL = 1600, DOL = 3;
export const PULA = 1024, WEZLY = 16, WEKTORY = 6;
const ODCINKI = 1100, LISTA = 64;
const OSIE = [1,0,0, 0,1,0, 0,0,1];
const kw = x => x*x;

// Półrozpiętość wzdłuż osi układu stycznego z zapasem na wiry i grzbiet wału.
function zasieg(R, i, a, b, c) {
  return 2.35 * Math.sqrt(kw(R[i]*a) + kw(R[3+i]*b) + kw(R[6+i]*c));
}

export function poleSladu() {
  const ksztalt = new Float32Array(ODCINKI * WEKTORY * 4);
  const spis = new Uint32Array(PULA * (LISTA+5));
  const mapa = new Uint16Array(BOK*BOK*PION);
  const listy = new Uint16Array(PULA*LISTA);
  const ile = new Uint8Array(PULA);
  const min = new Float64Array(3), max = new Float64Array(3);
  let n = 0, kafle = 0, zajete = 0;

  function dopisz(x,y,z, i) {
    const j = (z*BOK + y)*BOK + x;
    let k = mapa[j]-1;
    if (k < 0) {
      if (kafle === PULA) return;
      k = kafle++;
      mapa[j] = k+1;
      spis[k*4] = x; spis[k*4+1] = y; spis[k*4+2] = z;
      ile[k] = 0;
      min[0] = Math.min(min[0],x); min[1] = Math.min(min[1],y); min[2] = Math.min(min[2],z);
      max[0] = Math.max(max[0],x+1); max[1] = Math.max(max[1],y+1); max[2] = Math.max(max[2],z+1);
    }
    if (ile[k] < LISTA) listy[k*LISTA + ile[k]++] = i;
  }

  function dodaj(x,y,z, dx,dy,dz, R, a,b,c, a1,b1,c1) {
    if (n >= ODCINKI) return;
    const rx = Math.max(a,a1), ry = Math.max(b,b1), rz = Math.max(c,c1);
    const ex = zasieg(R,0,rx,ry,rz), ey = zasieg(R,1,rx,ry,rz), ez = zasieg(R,2,rx,ry,rz);
    const x0 = Math.max(0, BOK/2 + Math.floor((x+Math.min(0,dx)-ex)/KAFEL));
    const x1 = Math.min(BOK-1, BOK/2 + Math.floor((x+Math.max(0,dx)+ex)/KAFEL));
    const y0 = Math.max(0, BOK/2 + Math.floor((y+Math.min(0,dy)-ey)/KAFEL));
    const y1 = Math.min(BOK-1, BOK/2 + Math.floor((y+Math.max(0,dy)+ey)/KAFEL));
    const z0 = Math.max(0, DOL + Math.floor((z+Math.min(0,dz)-ez)/KAFEL));
    const z1 = Math.min(PION-1, DOL + Math.floor((z+Math.max(0,dz)+ez)/KAFEL));
    if (z1<z0 || x1<x0 || y1<y0) return;
    for (let k=z0; k<=z1; k++) for (let v=y0; v<=y1; v++) for (let u=x0; u<=x1; u++) dopisz(u,v,k,n);

    // Rzut na odcinek w metryce elipsoidy. Przy opadaniu płasko bierze
    // rozpiętość, przy nurkowaniu bierze przekrój dziobu.
    const u = (dx*R[0]+dy*R[1]+dz*R[2])/kw(rx);
    const v = (dx*R[3]+dy*R[4]+dz*R[5])/kw(ry);
    const w = (dx*R[6]+dy*R[7]+dz*R[8])/kw(rz);
    const tx = u*R[0]+v*R[3]+w*R[6], ty = u*R[1]+v*R[4]+w*R[7], tz = u*R[2]+v*R[5]+w*R[8];
    const f = 1000/Math.max(1e-6, dx*tx+dy*ty+dz*tz);
    const i = n++ * WEKTORY*4;
    ksztalt[i] = x/1000; ksztalt[i+1] = y/1000; ksztalt[i+2] = z/1000; ksztalt[i+3] = a/1000;
    ksztalt[i+4] = dx/1000; ksztalt[i+5] = dy/1000; ksztalt[i+6] = dz/1000; ksztalt[i+7] = b/1000;
    ksztalt[i+8] = tx*f; ksztalt[i+9] = ty*f; ksztalt[i+10] = tz*f; ksztalt[i+11] = c/1000;
    for (let j=0; j<9; j++) ksztalt[i+12+j+Math.floor(j/3)] = R[j];
    ksztalt[i+15] = (a1-a)/1000; ksztalt[i+19] = (b1-b)/1000; ksztalt[i+23] = (c1-c)/1000;
  }
  function odcinek(a,b) {
    dodaj(a.x,a.y,a.z, b.x-a.x,b.y-a.y,b.z-a.z, b.R, a.rx,a.ry,a.rz, b.rx,b.ry,b.rz);
  }
  function dysza(x,y,z, dx,dy,dz, r,dl) {
    const a = 2*r + 0.035*dl, b = 2*r + 0.19*dl;
    dodaj(x,y,z, dx,dy,dz, OSIE, a,a,a, b,b,b);
  }

  function wyczysc() {
    // Po zmianie początku, wygaśnięciu albo ponownym użyciu kafla nie może
    // zostać odsyłacz do poprzedniego fragmentu toru.
    for (let i=0; i<kafle*4; i+=4) mapa[(spis[i+2]*BOK+spis[i+1])*BOK+spis[i]] = 0;
    n = kafle = zajete = 0;
    min.fill(Infinity); max.fill(-Infinity);
  }

  function zbierz(tor, t, m, dysze) {
    wyczysc();
    tor.przekroje(t, odcinek, dysza, m, dysze);
    zajete = kafle * 4;
    for (let i=0; i<kafle; i++) {
      spis[i*4+3] = zajete;
      spis[zajete++] = ile[i];
      for (let j=0; j<ile[i]; j++) spis[zajete++] = listy[i*LISTA+j] * WEKTORY;
    }
    return kafle;
  }

  return { ksztalt, spis, min, max, zbierz, wyczysc, get liczba() { return n; },
    get wpisy() { return zajete; }, get kafle() { return kafle; } };
}
