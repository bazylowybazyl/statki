// Miasta próbne agentów (`dema/agenci-miasta/miasta/*.json`) od nowa z dzisiejszym układem osiedli. Uruchom po każdej zmianie `osiedleUklad.js`
// albo `drogiOsiedli.js`: budynki z dawnego układu stają na nowych wjazdach i całe osiedle zostaje z jedną bramą.
//
//   node scripts/agenci-miasta-miasta.mjs             zapisuje cztery miasta i pokazuje, jak się po nich jeździ
//   node scripts/agenci-miasta-miasta.mjs --sprawdz   tylko sprawdza zapisane
//
// Dobry układ: najgorsza brama do ok. 300 dojeżdżających, budynki mają po kilka bram do wyboru, a o 4:00 jeżdżą tylko dostawy i roboty (30–60 aut).
import { readFileSync, writeFileSync } from 'node:fs';
import { wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { zabudujOsiedle } from '../src/game/cityBuilder/osiedleUklad.js';
import { utworzAgentow, krokAgentow } from '../src/game/cityBuilder/agenciMiasta.js';
import { utworzOsiedle, wjazdyBudynku } from '../src/game/cityBuilder/agenciOsiedla.js';
import { stanRuchu } from '../src/game/cityBuilder/agenciOpis.js';
import { zasiedl } from '../dema/agenci-miasta/ludzie.js';
import { sieciOsiedli } from '../dema/agenci-miasta/osiedla.js';

const plik = (n) => new URL(`../dema/agenci-miasta/miasta/${n}.json`, import.meta.url), zapisz = !process.argv.includes('--sprawdz');
for (const [nazwa, ludzi, rezydencji] of [['male', 1000, 0], ['srednie', 5000, 3], ['duze', 20000, 8], ['mosty', 2000, 0]]) {
  const st = JSON.parse(readFileSync(plik(nazwa), 'utf8'));
  if (zapisz) {
    st.budynki = st.strefy.flatMap((s) => zabudujOsiedle(s, s.poziom, { ziarno: st.ziarno, styl: st.zabudowa?.[s.typ] || null }).map((b, i) => ({ id: `${s.klucz}/${i}`, strefa: s.klucz, ...b, poziom: s.poziom, postep: 1, stan: 0 })));
    writeFileSync(plik(nazwa), JSON.stringify(st));
  }
  const m = wczytajMiasto(JSON.stringify(st)), { G, krok } = zasiedl(m, ludzi, { rezydencji }), sieci = sieciOsiedli(m), M = utworzAgentow({ czas: G.czas, siecOsiedla: sieci, bufor: false });
  krok(1); krokAgentow(M, 1, G, m);
  // ile osób przypada na bramę i ile bram ma do wyboru budynek
  let bez = 0, dwie = 0, razem = 0, najgorsza = 0;
  for (const s of m.stan.strefy) {
    const D = sieci(s.klucz), wg = new Map();
    if (!D) continue;
    const O = utworzOsiedle(D, M.S);
    for (const id of Object.keys(D.budynki)) { const b = G.B[G.mapa.get(id)]; if (!b) continue; const w = wjazdyBudynku(O, id, 'auto'); razem++; if (!w.length) bez++; if (w.length > 1) dwie++; for (const q of w) wg.set(q.wj, (wg.get(q.wj) || 0) + (b.mieszka * 0.6 + b.pracuje) / w.length); }
    najgorsza = Math.max(najgorsza, ...wg.values());
  }
  let szczyt = 0, noc = 0;
  for (let i = 0; i < 1799; i++) { krok(1); krokAgentow(M, 1, G, m); const r = stanRuchu(M); szczyt = Math.max(szczyt, r.auta); if (r.doba * 24 > 3.8 && r.doba * 24 < 4) noc = r.auta; }
  const q = M.A.stat;
  console.log(`${nazwa.padEnd(8)} budynków ${razem}, bez drogi ${bez}, z dwiema bramami ${dwie}, najgorsza brama ${Math.round(najgorsza)} osób | aut w szczycie ${szczyt}, o 4:00 ${noc}, przejazd ${(q.sumaS / q.dojechalo).toFixed(0)} s (bez korka ${(q.sumaIdeal / q.dojechalo).toFixed(0)}), utknęło ${q.utknelo}`);
}
