// Przebicia szkieletu przez poszycie (reguła gra-3d): belki fizyki RYSOWANE przez obraz (bez niewidocznych stężeń obiektów
// rzadkiego), próbkowane co 2 j. wzdłuż długości (z połową grubości) względem mapy wysokości płyt z GLB (góra / dół
// w komórce 4 j.) — ile belek wychodzi nad poszycie i pod dno, o ile, gdzie (środek belki, układ modelu − com).
// Obraz = fizyka: belki się nie chowa — wynik to lista do poprawy danych w Blenderze.
//   node scripts/okrety-przebicia.mjs
import { readFileSync, existsSync } from 'node:fs';
import { daneModelu, wariantRzadki } from '../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
const rd = (p) => readFileSync('.' + p);
const wynik = {};
for (const k of ['atlas', 'bellator', 'frachtowiec', 'iron-skull']) {
  const p = plikiModelu(k), m = MODELE_SZKIELETU[k];
  const rz = existsSync('.' + p.rzadki.szkielet) ? { sj: JSON.parse(rd(p.rzadki.szkielet)), pj: JSON.parse(rd(p.rzadki.plyty)) } : null;
  const d0 = daneModelu(JSON.parse(rd(p.szkielet)), JSON.parse(rd(p.plyty)), parsujGlb(rd(p.glb).buffer.slice(rd(p.glb).byteOffset)), { uklad: m.uklad, klucz: k, nazwa: m.nazwa, rzadki: rz });
  for (const [wariant, d] of [['pelny', d0], ['rzadki', wariantRzadki(d0)]]) {
    const sz = d.szS, mp = d.mapa, com = d.com;
    const top = (x, y) => { const i = Math.floor((x - mp.x0) / mp.cell), j = Math.floor((y - mp.y0) / mp.cell); if (i < 0 || j < 0 || i >= mp.W || j >= mp.H) return [NaN, NaN]; return [mp.top[j * mp.W + i], mp.bot[j * mp.W + i]]; };
    let nad = 0, pod = 0, pozaObrysem = 0, maksNad = 0, maksPod = 0; const najgorsze = [];
    let niewid = 0; const klasy = {};
    for (let e = 0; e < sz.a.length; e++) {
      if (sz.niewid && sz.niewid[e]) { niewid++; continue; }      // obraz tej belki nie rysuje (stężenie obiektu w rzadkim)
      const a = sz.a[e], b = sz.b[e];
      const ax = sz.pos[a * 3] - com[0], ay = sz.pos[a * 3 + 1] - com[1], az = sz.pos[a * 3 + 2] - com[2];
      const bx = sz.pos[b * 3] - com[0], by = sz.pos[b * 3 + 1] - com[1], bz = sz.pos[b * 3 + 2] - com[2];
      const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(L / 2));
      const pol = 0.5 * Math.sqrt(sz.przekroj[e]);
      let wNad = 0, wPod = 0, poza = false;
      for (let s = 0; s <= n; s++) {
        const t = s / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
        const [tp, bt] = top(x, y);
        if (!Number.isFinite(tp)) { poza = true; continue; }
        wNad = Math.max(wNad, z + pol - tp); wPod = Math.max(wPod, bt - (z - pol));
      }
      if (poza) pozaObrysem++;
      if (wNad > 1) { nad++; klasy[sz.klasa[e]] = (klasy[sz.klasa[e]] || 0) + 1; najgorsze.push({ e, nad: +wNad.toFixed(1), klasa: sz.klasa[e], srodek: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2].map((v) => Math.round(v)) }); }
      if (wPod > 1) pod++;
      maksNad = Math.max(maksNad, wNad); maksPod = Math.max(maksPod, wPod);
    }
    najgorsze.sort((p, q) => q.nad - p.nad);
    wynik[`${k}/${wariant}`] = { belki: sz.a.length, rysowane: sz.a.length - niewid, nadKlasy: klasy, nadPoszyciem: nad, podDnem: pod, pozaObrysem, maksNad: +maksNad.toFixed(1), maksPod: +maksPod.toFixed(1), top5: najgorsze.slice(0, 5) };
  }
}
for (const [k, w] of Object.entries(wynik)) console.log(k.padEnd(22), JSON.stringify({ ...w, top5: undefined }), '\n   top:', w.top5.map((t) => `${t.nad} j. kl${t.klasa} @${t.srodek}`).join(' | '));
