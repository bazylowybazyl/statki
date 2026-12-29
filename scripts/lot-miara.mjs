// MIARA LOTU (narzędzie): prawdziwa scena fizyki, klawisze jak gracz, każdy okręt gracza. Bez karty i bez Chrome.
// node scripts/lot-miara.mjs [klucz…] [--json plik]
import { writeFileSync } from 'node:fs';
import { daneModelu } from '../tests/helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';

const argi = process.argv.slice(2), iJ = argi.indexOf('--json'), plik = iJ >= 0 ? argi.splice(iJ, 2)[1] : null;
const KLUCZE = argi.length ? argi : ['fregata-tn', 'custos', 'niszczyciel-tn', 'hasta', 'pancernik-tn', 'bellator', 'jacht-tn', 'atlas', 'supercapital-tn', 'supercapital-mars', 'augusta-tn', 'olimp-mars'];
const DEG = Math.PI / 180, DT = 1 / 60, zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a));

async function scena(klucz) {
  const d = await daneModelu(klucz);
  return () => {
    const sc = new ScenaSzkieletu({ [klucz]: d }, { gracz: klucz, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
    sc.wnetrznosci.ustaw(true);
    const g = sc.gracz, b = g.model.bodies[0], w = sc.wejscie;
    g.ustawPoze(0, 0, 0, 0, 0, 0, 0); sc.krok();
    const stan = () => {
      const R = g.model.D._refreshRot(b), v = Math.hypot(b.vel.x, b.vel.y), kurs = g.kurs();
      return { v, vz: b.vel.z, kurs, w: b.angVel.z / DEG, przechyl: Math.atan2(R[7], R[8]) / DEG, kat: Math.asin(R[6]) / DEG, slizg: v > 5 ? zawin(Math.atan2(b.vel.y, b.vel.x) - kurs) / DEG : 0 };
    };
    return { sc, g, b, stan,
      /** lec(sekundy, klawisze) → próbki co krok */
      lec(sek, ...kl) { for (const k in w) w[k] = kl.includes(k); const o = []; for (let n = Math.round(sek / DT); n > 0; n--) { sc.krok(); o.push(stan()); } return o; } };
  };
}
const kiedy = (S, war) => { const i = S.findIndex(war); return i < 0 ? NaN : (i + 1) * DT; };
const r = (x, n = 1) => (Number.isFinite(x) ? +x.toFixed(n) : null);

const wyniki = [];
for (const klucz of KLUCZE) {
  const nowa = await scena(klucz), M = MODELE_SZKIELETU[klucz];
  let S = nowa();
  const ob = S.g.d.obrys, L = ob.x1 - ob.x0, sp = S.sc.lot.spec, A = S.sc.momentDysz.alfa;
  const W = { klucz, nazwa: M.nazwa, klasa: M.klasa, tabela: sp.id || M.lotGracza || 'atlas (domyślna)', L: Math.round(L), vmax: sp.maxSpeed };
  // rozpęd
  let q = S.lec(20, 'naprzod');
  const vk = q[q.length - 1].v;
  W.vKoniec = r(vk, 0); W.dlNaS = r(vk / L, 2); W.t63 = r(kiedy(q, (s) => s.v > 0.63 * vk), 2); W.t95 = r(kiedy(q, (s) => s.v > 0.95 * vk), 2);
  W.a0 = r((q[1].v - q[0].v) / DT, 0); W.aMaks = r(Math.max(...q.slice(1).map((s, i) => (s.v - q[i].v) / DT)), 0);
  W.a50ms = r(((q[3].v - q[2].v) / DT) / W.aMaks, 2);   // ile pełnego ciągu jest po 50 ms
  // puszczony gaz
  q = S.lec(5); W.poPuszczeniu5s = r(q[q.length - 1].v / vk, 2);
  q = S.lec(15, 'naprzod'); q = S.lec(20, 'wstecz'); W.stop = r(kiedy(q, (s) => s.v < 25), 2);
  // skręt z miejsca
  S = nowa(); W.alfaKurs = r(A[4] / DEG, 1); W.alfaBeczka = r(A[0] / DEG, 1); W.alfaDziob = r(A[3] / DEG, 1);
  q = S.lec(60, 'lewo'); let k = 0, kat = 0, t45 = NaN, t90 = NaN, t180 = NaN;
  q.forEach((s, i) => { if (i) k += zawin(s.kurs - q[i - 1].kurs) / DEG; if (!(t45 > 0) && k > 45) t45 = i * DT; if (!(t90 > 0) && k > 90) t90 = i * DT; if (!(t180 > 0) && k > 180) t180 = i * DT; });
  W.wMaks = r(Math.max(...q.map((s) => s.w))); W.t45 = r(t45, 2); W.t90 = r(t90, 2); W.t180 = r(t180, 2);
  q = S.lec(30); W.stopObrotu = r(kiedy(q, (s) => Math.abs(s.w) < 0.05), 2); W.dokrecenie = r(Math.abs(q.reduce((a, s, i) => a + (i ? zawin(s.kurs - q[i - 1].kurs) / DEG : 0), 0)));
  // zakręt w biegu: W + A do 90°, potem samo W
  S = nowa(); S.lec(20, 'naprzod'); k = 0; let n = 0, zak = [], pop = S.stan().kurs;
  while (k < 90 && n < 3600) { const s = S.lec(DT, 'naprzod', 'lewo')[0]; k += zawin(s.kurs - pop) / DEG; pop = s.kurs; zak.push(s); n++; }
  const po = S.lec(20, 'naprzod');
  W.zakret90 = r(n * DT, 2); W.slizgMaks = r(Math.max(...zak.concat(po).map((s) => Math.abs(s.slizg))), 0); W.slizgDo10 = r(kiedy(po, (s) => Math.abs(s.slizg) < 10), 2);
  W.vMin = r(Math.min(...zak.concat(po).map((s) => s.v)) / vk, 2); W.przechylMaks = r(Math.max(...zak.map((s) => Math.abs(s.przechyl))));
  // dopalacz
  S = nowa(); S.lec(15, 'naprzod'); q = S.lec(15, 'naprzod', 'dopalacz'); const vb = q[q.length - 1].v; W.dopalacz = r(vb, 0); W.tDop = r(kiedy(q, (s) => s.v > 0.95 * vb), 2);
  q = S.lec(5, 'naprzod'); W.zDopalacza = r(kiedy(q, (s) => s.v < vk * 1.05), 2);
  // bok i pion
  S = nowa(); q = S.lec(2, 'bokL'); W.bok2s = r(q[q.length - 1].v, 0); S = nowa(); q = S.lec(2, 'gora'); W.pion2s = r(q[q.length - 1].vz, 0);
  wyniki.push(W);
  console.error('ok', klucz);
}
const pola = Object.keys(wyniki[0]);
for (const p of pola) console.log(p.padEnd(15) + wyniki.map((W) => String(W[p]).slice(0, 13).padStart(14)).join(''));
if (plik) writeFileSync(plik, JSON.stringify(wyniki, null, 1));
