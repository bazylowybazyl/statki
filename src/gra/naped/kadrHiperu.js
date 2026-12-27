// Kamera za rufą w ręcznym locie. Kadr planety jest już obrócony. Czytamy jego bazę,
// żeby dziób i kamera używały tego samego interpolowanego horyzontu co stery.
import { KRES } from '../../game/planeta21/uklad.js';
import { KAMERA_GRY, bazaWolnej, kwaternionBazy, zastosujKadr } from '../kamera.js';
import { obroc } from '../planeta21/widokZGruntu.js';

const DEG = Math.PI / 180;
const gladko = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
const krotko = x => ((x + 180) % 360 + 360) % 360 - 180;

export function utworzKadrHiperu() {
  return { t: 0, ped: 0, az: 0, kat: 0, obrot: 0, powrotKat: 0, kurs: [0, 1, 0], ofs: [0, 0, 0], oddalenie: 1, fov: 0 };
}

// Utrzymuj horyzont na ok. 30% wysokości obrazu. Od poziomu lokalnego trzeba
// opuścić wzrok o kąt do stycznej kuli i jeszcze o 1/5 wysokości kadru.
function sklon(c, h) {
  if (!c.promienLotu || !Number.isFinite(h?.h)) return 11;
  const R = c.promienLotu, kat = Math.acos(R / (R + Math.max(0, h.h))) / DEG;
  const nad = Math.atan(0.4 * Math.tan(c.fov * DEG / 2)) / DEG;
  return 11 + (Math.min(36, kat + nad) - 11) * (1 - gladko((h.h - KRES) / 90000));
}

export function kadrHiperu(q, k, c, h, rama, u, kule, dt) {
  const czynny = h?.reczny3D;
  if (!czynny && !q.t) return;
  const start = !q.t;
  q.t = Math.min(1, Math.max(0, q.t + (czynny ? dt / 0.85 : -dt / 0.75)));
  if (!q.t) { q.ped = 0; return; }
  const w = gladko(q.t);
  if (czynny) {
    const cel = Math.sqrt(Math.min(1, h.speed / Math.max(1, h.vmax)));
    q.ped += (cel - q.ped) * (1 - Math.exp(-dt / 0.32));
  }
  // Zachowaj wybór kółka. Ogranicz tylko najbliższe położenie oka przy rufie.
  const dl = k.okret?.[0] || 0;
  q.oddalenie = 1 + w * Math.max(0.48 * q.ped, 2.45 * dl / c.odleglosc - 1);
  q.fov = 4 * w * q.ped;
  zastosujKadr(c, q, kule);

  // R/F zmieniają tor, ale kamera nadal prowadzi za dziobem, również przy locie
  // pionowo w górę. Przechył okrętu i beczki nie przechylają horyzontu.
  const m = c.bazaLotu, R = rama.R, x = R[0], y = R[3], z = R[6];
  const fx = m ? m[0]*x + m[1]*y + m[2]*z : x;
  const fy = m ? m[3]*x + m[4]*y + m[5]*z : y;
  const fz = m ? m[6]*x + m[7]*y + m[8]*z : z;
  // Kurs kamery pamiętamy w świecie. Przy przelocie obok bieguna południowego
  // lokalna północ potrafi obrócić się o pół obrotu w klatkę mimo prostego lotu.
  const V = q.kurs;
  if (!start) {
    const vx = m ? m[0]*V[0] + m[1]*V[1] + m[2]*V[2] : V[0];
    const vy = m ? m[3]*V[0] + m[4]*V[1] + m[5]*V[2] : V[1];
    if (vx*vx + vy*vy > 1e-8) q.az = Math.atan2(-vx, vy) / DEG;
  }
  const poziom = Math.sqrt(fx*fx + fy*fy);
  const az = poziom > 1e-4 ? Math.atan2(-fx, fy) / DEG : start ? k.az : q.az;
  const kat = Math.max(3, Math.min(155, 90 - sklon(c, h) + Math.atan2(fz, poziom) / DEG));
  if (start) { q.az = az; q.kat = kat; q.obrot = q.powrotKat = 0; }
  const a = czynny ? 1 - Math.exp(-dt / 0.14) : 0;
  q.az += krotko(az - q.az) * a;
  q.kat += (kat - q.kat) * a;
  V[0] = -Math.sin(q.az * DEG); V[1] = Math.cos(q.az * DEG); V[2] = 0;
  if (m) obroc(m, V);
  if (k.tryb === 'wolna') { q.obrot = q.powrotKat = 0; return; }
  // Alt rozpoczyna wolną kamerę od bieżącego kadru. W drodze powrotnej mieszamy
  // od tej samej pozy co kamera gry, co zapobiega skręceniu przez północ.
  const powrot = k.powrotT >= 0;
  const p = powrot ? gladko(k.powrotT / KAMERA_GRY.powrotS) : 1;
  const bazowy = powrot ? k.powrotZ : k;
  if (w === 1 && p === 1) q.obrot = krotko(q.az - k.az);
  else q.obrot += krotko(q.az - bazowy.az - q.obrot);
  k.az += (bazowy.az + q.obrot * p - k.az) * w;
  if (powrot) {
    // Najkrótszy łuk do faktycznego kadru, także podczas włączania i wygaszania pościgu.
    const cel = bazowy.celKat + krotko(q.kat - bazowy.celKat) * w;
    q.powrotKat += krotko(cel - bazowy.kat - q.powrotKat);
    k.kat = bazowy.kat + q.powrotKat * p;
  } else k.kat += (q.kat - k.kat) * w;
  bazaWolnej(k.az, k.kat, c);
  const nad = 0.085 * c.viewH / c.pxNaJednostke;
  for (let i = 0; i < 3; i++) {
    k.ofs[i] += (bazowy.ofs[i] + (c.gora[i] * nad - bazowy.ofs[i]) * p - k.ofs[i]) * w;
    q.ofs[i] = k.ofs[i];
  }
  if (m) { obroc(m, q.ofs); obroc(m, c.przod); obroc(m, c.prawo); obroc(m, c.gora); }
  kwaternionBazy(c, c.quaternion);
  c.cel[0] = u.X + rama.pos[0] + q.ofs[0]; c.cel[1] = u.Y + rama.pos[1] + q.ofs[1]; c.cel[2] = rama.pos[2] + q.ofs[2];
  c.position.x = c.cel[0] - c.przod[0] * c.odleglosc;
  c.position.y = c.cel[1] - c.przod[1] * c.odleglosc;
  c.position.z = c.cel[2] - c.przod[2] * c.odleglosc;
  zastosujKadr(c, null, kule);
}
