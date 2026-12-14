// Pomiar celności wież przy zasięgach pod 3D (rdzeń walki bez przeglądarki: `ScenaSzkieletu` + `Walka`).
//
// Atlas (gracz, stoi) strzela burtą (+X) do Bellatora (kukła, wrak bez sterów) na 50% i 90% zasięgu broni po mnożniku;
// cel stoi albo leci w poprzek linii strzału (+Y, `--v` j/s — lista). Pociski z okna liczone do końca lotu. Dla każdej broni (Tempest — grupa 1, Yamato L — grupa 2),
// mnożnika (×1, ×2, ×3) i trybu prędkości (rośnie z zasięgiem / stała): strzały grupy w oknie `--okno` s po 2 s
// obracania wież, trafienia w cel, odsetek, czas lotu do celu, rozrzut kątowy w j. na celu. Nowy cel do każdego przebiegu.
//
//   node scripts/walka-celnosc.mjs [--v 150,300] [--okno 10] [--cel bellator | frachtowiec | iron-skull] [--out .tmp/walka-celnosc.json]
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const V_CELU = String(arg('v', '150,300')).split(',').map(Number), OKNO = Number(arg('okno', 10)), OUT = arg('out', '.tmp/walka-celnosc.json'), CEL = arg('cel', 'bellator');

const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
const { daneModelu: dm, ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
const { bronOkretu, lotBroni, nastawyWalki } = await import('../src/okrety-szkielet/walka/bronie.js');
const { indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
const { DT } = await import('../src/okrety-szkielet/stale.js');

const _d = new Map();
function dane(k) {
  if (_d.has(k)) return _d.get(k);
  const p = plikiModelu(k), f = (u) => '.' + u;
  if (!existsSync(f(p.glb))) throw new Error(`brak danych ${k}`);
  const ab = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const rz = existsSync(f(p.rzadki.szkielet)) ? { sj: JSON.parse(readFileSync(f(p.rzadki.szkielet), 'utf8')), pj: JSON.parse(readFileSync(f(p.rzadki.plyty), 'utf8')) } : null;
  const d = dm(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(ab(f(p.glb))),
    { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz });
  _d.set(k, d);
  return d;
}

function przebieg(bronId, grupa, k, tryb, ulamek, v) {
  const sc = new ScenaSzkieletu({ atlas: dane('atlas'), [CEL]: dane(CEL) },
    { gracz: 'atlas', kukly: [CEL], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  const W = sc.walka, g = sc.gracz, cel = sc.kukly[0], bg = g.model.bodies[0];
  const n = W.ustawNastawy({ zasiegDzial: k, predkosc: tryb });
  const lot = lotBroni(bronOkretu(bronId), n);
  const D = lot.zasieg * ulamek;
  // cel burtą (+X od gracza), długą osią wzdłuż Y — leci wzdłuż własnej osi = w poprzek linii strzału
  cel.dzialajacy = false;
  cel.ustawPoze(bg.pos.x + D, bg.pos.y, bg.pos.z, Math.PI / 2, 0, v, 0);
  sc.krok();
  W.ogien(g.id, grupa, false, { okret: cel.id, lokalny: [0, 0, 0] });
  const bi = indeksBroni(bronId);
  let strz = 0, traf = 0, trafInne = 0;
  // 2 s obrotu wież, okno spustu, potem bez spustu aż pociski z okna dolecą albo zgasną (najwyżej 4 s)
  const kroki = Math.round((2 + OKNO + 4) / DT), koniecOkna = Math.round((2 + OKNO) / DT);
  for (let s = 0; s < kroki; s++) {
    if (s === koniecOkna) W.ogien(g.id, grupa, false);
    if (s > koniecOkna && W.n === 0 && !g.walka.salwa.some((x) => x > 0)) break;
    bg.vel.x = 0; bg.vel.y = 0; bg.vel.z = 0; bg.angVel.x = 0; bg.angVel.y = 0; bg.angVel.z = 0;
    const vc = cel.model.bodies[0].vel; vc.x = 0; vc.y = v; vc.z = 0;
    if (s === Math.round(2 / DT)) W.ogien(g.id, grupa, true);
    sc.krok();
    for (let q = 0; q < W.nStrzalow; q++) if (W.strzaly[q * 15 + 9] === bi) strz++;
    for (let q = 0; q < W.nTrafien; q++) {
      const o = q * 14;
      if (W.trafienia[o + 9] !== bi || W.trafienia[o + 13] !== g.id) continue;
      if (W.trafienia[o + 10] === cel.id) traf++; else trafInne++;
    }
  }
  const B = bronOkretu(bronId);
  return {
    bron: bronId, k, tryb, ulamek, vCelu: v, odleglosc: Math.round(D), zasieg: Math.round(lot.zasieg), predkosc: Math.round(lot.predkosc),
    czasLotuDoCelu: +(D / lot.predkosc).toFixed(3), rozrzutNaCeluJ: +(D * B.rozrzut * 0.5).toFixed(1),
    przesuniecieCeluWLocieJ: +(v * D / lot.predkosc).toFixed(1),
    strzaly: strz, trafienia: traf, odsetek: strz ? +(traf / strz).toFixed(3) : null, trafInne
  };
}

const wyniki = [];
for (const [bronId, grupa] of [['railgun_mk2', 1], ['special_yamato_l', 2]]) {
  for (const k of [1, 2, 3]) for (const tryb of ['zZasiegiem', 'stala']) {
    if (k === 1 && tryb === 'stala') continue;   // ×1 — oba tryby to samo
    for (const ulamek of [0.5, 0.9]) for (const v of [0, ...V_CELU]) {
      const t0 = Date.now();
      const r = przebieg(bronId, grupa, k, tryb, ulamek, v);
      wyniki.push(r);
      console.log(`${bronId.padEnd(17)} ×${k} ${tryb.padEnd(10)} ${String(Math.round(ulamek * 100)).padStart(2)}% ${String(r.odleglosc).padStart(5)} j. v ${String(v).padStart(3)}  ` +
        `lot ${r.czasLotuDoCelu.toFixed(2)} s  rozrzut ±${r.rozrzutNaCeluJ} j.  strzały ${String(r.strzaly).padStart(3)}  trafienia ${String(r.trafienia).padStart(3)}  ${r.odsetek == null ? '—' : Math.round(r.odsetek * 100) + '%'}  (${Date.now() - t0} ms)`);
    }
  }
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ cel: CEL, vCelu: V_CELU, oknoS: OKNO, wyniki }, null, 1));
console.log(`→ ${OUT}`);
void nastawyWalki;
