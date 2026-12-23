// Obserwator stoi na powierzchni. Alt lub Y oddaje sterowanie poprzedniej
// kamerze. Zmieniamy wyłącznie kadr, bez przestawiania okrętu czy pogody.
import { CIALA_LOTU, geografia, gestoscPowietrza, osieGlobu } from '../../game/planeta21/uklad.js';
import { bazaWolnej, kwaternionBazy, przelaczTryb, zastosujKadr } from '../kamera.js';

const DEG = 180/Math.PI;
const d2r = 1/DEG;
export const WYSOKOSC_OBSERWACJI = 18000;

export function obroc(m,v) {
  const x = v[0], y = v[1], z = v[2];
  v[0] = m[0]*x + m[3]*y + m[6]*z;
  v[1] = m[1]*x + m[4]*y + m[7]*z;
  v[2] = m[2]*x + m[5]*y + m[8]*z;
}

export function widokZGruntu(planeta, grunt) {
  const osie = new Float64Array(9), g = {}, oko = [0,0,0];
  const pola = ['tryb','powrotT','az','azCel','kat','katCel','zoom','zoomCel'];
  const poprzedni = { przes: [0,0,0], przesCel: [0,0,0], ofs: [0,0,0] };
  let aktywny = false;
  function zapamietaj(z, doKogo) {
    for (const pole of pola) doKogo[pole] = z[pole];
    for (let i=0; i<3; i++) {
      doKogo.przes[i] = z.przes[i];
      doKogo.przesCel[i] = z.przesCel[i];
      doKogo.ofs[i] = z.ofs[i];
    }
  }

  function wlacz(k, s, rama, u) {
    if (!rama || !s || (s.nad ?? s.h) > WYSOKOSC_OBSERWACJI || aktywny) return false;
    const { x, y, R } = planeta;
    const a = rama.pos[0]+u.X-x, b = rama.pos[1]+u.Y+y, c = rama.pos[2];
    const d = Math.sqrt(a*a+b*b+c*c);
    const gruntPodOkretem = s.h - (s.nad ?? s.h);
    if (d < R-3000 || d > R+gruntPodOkretem+WYSOKOSC_OBSERWACJI+500) return false;
    const nx = a/d, ny = b/d, nz = c/d;
    // Kilkaset metrów za końcem skrzydła, żeby nie patrzeć w spód kadłuba.
    const bx = rama.R[1], by = rama.R[4], bz = rama.R[7];
    const pion = nx*bx+ny*by+nz*bz;
    const bok = 845 / Math.sqrt(Math.max(0.001,1-pion*pion));
    const dx = nx*R + (bx-nx*pion)*bok;
    const dy = ny*R + (by-ny*pion)*bok;
    const dz = nz*R + (bz-nz*pion)*bok;
    geografia(dx,dy,dz,g);
    osieGlobu(g.lon,g.lat,osie);
    const h = grunt(g.lon,g.lat).h;
    const r = R + h + 5;
    oko[0] = x + osie[6]*r; oko[1] = -y + osie[7]*r; oko[2] = osie[8]*r;
    const e = nx*osie[0]+ny*osie[1]+nz*osie[2];
    const n = nx*osie[3]+ny*osie[4]+nz*osie[5];
    zapamietaj(k,poprzedni);
    przelaczTryb(k,'wolna');
    k.az = k.azCel = Math.atan2(-e,n)*DEG;
    // Pod niebem z chmurami patrzymy w ich pułap nad okrętem. W próżni i pod pokrywą Wenus, która wisi 48 km wyżej, na sam okręt.
    const pulap = gestoscPowietrza(planeta) > 0 && !CIALA_LOTU[planeta.id]?.poziom ? Math.max(1650,4300-h) : Math.max(130,s.nad ?? s.h);
    k.kat = k.katCel = Math.atan2(pulap,845)*DEG;
    k.zoom = k.zoomCel = 1;
    aktywny = true;
    return true;
  }
  function wylacz(k) {
    if (aktywny) zapamietaj(poprzedni,k);
    aktywny = false;
  }
  function ustaw(k, s, kule) {
    if (!aktywny) return false;
    if (!s || (s.nad ?? s.h) > WYSOKOSC_OBSERWACJI+2000) { wylacz(k); return false; }
    const c = k.cam;
    bazaWolnej(k.az,90+k.kat,c);
    obroc(osie,c.prawo); obroc(osie,c.gora); obroc(osie,c.przod);
    kwaternionBazy(c,c.quaternion);
    c.position.x = oko[0]; c.position.y = oko[1]; c.position.z = oko[2];
    c.fov = Math.max(30,Math.min(90,60/k.zoom));
    c.odleglosc = 4300;
    for (let i=0; i<3; i++) c.cel[i] = oko[i]+c.przod[i]*c.odleglosc;
    c.zoom = c.pxNaJednostke = c.viewH/(2*c.odleglosc*Math.tan(c.fov*d2r/2));
    zastosujKadr(c,null,kule);
    c.near = 2;
    return true;
  }
  return { wlacz, wylacz, ustaw, get aktywny() { return aktywny; } };
}
