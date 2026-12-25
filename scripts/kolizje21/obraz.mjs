// CO NAPRAWDĘ RYSUJE GRA w wybranym miejscu ringu, jako trójkąty w osiach (luk, bok, z): listy egzemplarzy z `przesla21.js` i `metropolia21.js`
// zbudowane w Node, bez karty. Z tym porównuje się pole kolizji (`scripts/kolizje21-sprawdz.mjs`, `tests/kolizje21Pole.test.mjs`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { wczytajPrzesla21 } from '../../src/3d/ringStocznia/przesla21.js';
import { POCZATKI, TROJKATY, WIERZCHOLKI } from '../../src/3d/haloRing/terraNova/modele.js';
import { ukladRingu } from '../ring21-bryly/uklady.mjs';
import { dworce21 } from '../../src/game/dworzec21/miejsca21.js';
import DZIALKI from '../../src/game/dworzec21/dzialki21.json' with { type: 'json' };

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), asset = (p) => { const b = fs.readFileSync(path.join(REPO, 'assets', p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
globalThis.self ??= globalThis;
const siec = globalThis.fetch; globalThis.fetch = async (u, ...r) => { if (!String(u).startsWith('file:')) return siec(u, ...r); const p = fileURLToPath(String(u)); return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('', { status: 404 }); };

/** Partie, które należą do pola miasta; reszta to przęsła, ruch, zieleń, latarnie i jezdnie. */
export const PARTIE_MIASTA = /^(TN2-\d(-P)?|(Wieza|Arkadia|Pierzeja|Skwer|Pawilon|Bulwar|Loggia)-\d+|Konsola|Ogrod|Peron|Korona|Przystanek|Skorupa miasta)$/;

/** Układ jak po `modul.js` stoczni i dworców: odłączone przęsła i działki. */
export function uklad21(planeta, opcje = {}) {
  const u = ukladRingu(planeta, opcje); if (opcje.dworce) for (const d of dworce21(u.droga.orbita)) if (d.rodzaj === 'miejski') for (const i of DZIALKI.dzialki) try { u.droga.montaz.ustaw(u.droga.montaz.dzialka(d.okres, i), false); } catch { u.zaleglDzialki = true; }
  return u;
}

export async function obrazRingu(uklad) {
  const P = await wczytajPrzesla21(uklad, uniform(new T.Vector3(0, 0, 1)), asset('terra-nova/orbita-21.glb'), asset('terra-nova/frachtowiec-m03/M03-pokaz.glb'), (plik, lod) => asset(`ships3d/${plik}_lod${lod}.glb`));
  const { orbita: o, pula, montaz } = uklad.droga, S = uklad.srodekRingu;
  // działki dworca miejskiego odłącza dopiero moduł dworców, gdy miasto zna już swoje działki
  if (uklad.zaleglDzialki) for (const d of dworce21(o)) if (d.rodzaj === 'miejski') for (const i of DZIALKI.dzialki) montaz.ustaw(montaz.dzialka(d.okres, i), false);
  const tn = (() => { const b = gunzipSync(fs.readFileSync(path.join(REPO, 'assets/terra-nova/tn2.bin'))); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + WIERZCHOLKI * 16)); })();
  /** Trójkąty partii pasujących do `ktore` w promieniu `r` od punktu ringu → { t: Float32Array × 9 [luk, bok, z], nazwy: [nazwa partii na trójkąt] }. */
  function trojkaty(luk, bok, z, r, ktore = PARTIE_MIASTA) {
    const a = o.kat - luk / o.r, R = o.r + bok, X = S.x + R * Math.cos(a), Y = S.y + R * Math.sin(a), oko = { x: X, y: Y, z };
    pula.luk = luk; uklad.droga.pula.luk = luk; P.pozycja(X, Y, z, 1, true, { position: { ...oko, z }, fov: 50, aspect: 16 / 9, viewH: 1440 });
    const t = [], nazwy = [], w = new Float64Array(9);
    // scena → (luk, bok, z) z drogą liczoną od środka pytania
    const naRing = (x, y, zz, i) => { const dx = x - S.x, dy = y - S.y, kat = Math.atan2(dy, dx); let d = (a - kat); d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); w[i] = luk + d * o.r; w[i + 1] = Math.sqrt(dx * dx + dy * dy) - o.r; w[i + 2] = zz; };
    const dodaj = (nazwa) => { let bl = 1e18; for (let i = 0; i < 9; i += 3) bl = Math.min(bl, (w[i] - luk) ** 2 + (w[i + 1] - bok) ** 2 + (w[i + 2] - z) ** 2); const duzy = Math.max(Math.abs(w[0] - w[3]), Math.abs(w[1] - w[4]), Math.abs(w[2] - w[5]), Math.abs(w[3] - w[6]), Math.abs(w[4] - w[7]), Math.abs(w[5] - w[8])); if (Math.sqrt(bl) > r + duzy) return; t.push(...w); nazwy.push(nazwa); };
    for (const m of P.miasto.siatki.concat(P.siatki.filter((q) => !P.miasto.siatki.includes(q)))) {
      const nazwa = m.name.replace('RingStocznia:21:', ''); if (!ktore.test(nazwa) || !m.visible) continue; const g = m.geometry, px = m.position.x - pula.cx + S.x, py = m.position.y - pula.cy + S.y;
      if (nazwa === 'Skorupa miasta') { const p = g.attributes.position.array, ix = g.index.array; for (let q = 0; q < g.drawRange.count; q += 3) { for (let k = 0; k < 3; k++) { const v = ix[q + k] * 3; naRing(p[v] + px, p[v + 1] + py, p[v + 2], 3 * k); } dodaj(nazwa); } continue; }
      if (g.attributes.osadzenie) { const O = g.attributes.osadzenie.array, p = g.attributes.position, ix = g.index; for (let q = 0; q < g.instanceCount; q++) { const c = Math.cos(O[q * 4 + 3]), s = Math.sin(O[q * 4 + 3]); for (let e = 0; e < ix.count; e += 3) { for (let k = 0; k < 3; k++) { const v = ix.getX(e + k), x = p.getX(v), y = p.getY(v); naRing(O[q * 4] + x * c - y * s + px, O[q * 4 + 1] + x * s + y * c + py, O[q * 4 + 2] + p.getZ(v), 3 * k); } dodaj(nazwa); } } continue; }
      if (!g.attributes.miejsceTN) continue; const D = g.attributes.miejsceTN.data, d = D.array, st = D.stride;
      for (let q = 0; q < g.instanceCount; q++) {
        const e = q * st, ex = d[e] + px, ey = d[e + 1] + py, ez = d[e + 2]; if ((ex - X) ** 2 + (ey - Y) ** 2 + (ez - z) ** 2 > (r + 2900) ** 2) continue;
        const ax = d[e + 4], ay = d[e + 5], az = d[e + 6], nx = d[e + 8], ny = d[e + 9], nz = d[e + 10], bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax, wierzch = (x, y, zz, i) => naRing(ex + ax * x + bx * y + nx * zz, ey + ay * x + by * y + ny * zz, ez + az * x + bz * y + nz * zz, i);
        if (/^TN2/.test(nazwa)) { const nr = Math.floor(d[e + 3]), od = POCZATKI[2] + nr * TROJKATY[2] * 3; for (let i = 0; i < TROJKATY[2] * 3; i += 3) { if (tn[(od + i) * 4 + 3] === 0) continue; for (let k = 0; k < 3; k++) { const v = (od + i + k) * 4; wierzch(tn[v], tn[v + 1], tn[v + 2], 3 * k); } dodaj('TN2'); } continue; }
        const sx = Math.max(.03, d[e + 7]), sy = Math.max(.03, d[e + 11]), sz = d[e + 3] >= .01 ? d[e + 3] : 1, p = g.attributes.position, ix = g.index, skZ = sz > 8 ? 1 : sz;
        for (let i = 0; i < ix.count; i += 3) { for (let k = 0; k < 3; k++) { const v = ix.getX(i + k); wierzch(p.getX(v) * sx, p.getY(v) * sy, p.getZ(v) * skZ, 3 * k); } dodaj(nazwa); }
      }
    }
    return { t: Float64Array.from(t), nazwy };
  }
  return { P, trojkaty };
}
