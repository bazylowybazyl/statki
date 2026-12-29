// MIASTO PRÓBNE city buildera do pomiarów: siatka ulic co `krok` metrów dookoła cytadeli, wszystkie strefy zabudowane. Liczy je ta sama czysta logika co strona.
//   node scripts/miasto-probne.mjs [--bok 36] [--out .tmp/miasto-grupy/ogromne.json]      `bok` — kwartałów na bok; 36 to ok. 5,6 × 5,6 km
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { przelicz, utworzMiasto, wykonaj, zapiszMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => a.trim().split(' ')));
const BOK = Number(args.bok || 36), KROK = 156, WYJ = args.out || '.tmp/miasto-grupy/ogromne.json', t0 = Date.now();
const m = utworzMiasto({ ziarno: 417, zabudowa: { ...ZABUDOWA_DOMYSLNA, biurowa: 'terranova-biura' }, osiedla: true }), bl = {};
const daj = (p) => { const r = wykonaj(m, p); if (!r.ok) bl[`${p.typ}: ${r.blad}`] = (bl[`${p.typ}: ${r.blad}`] || 0) + 1; return r; };
// Bramy cytadeli stoją na osiach, wyloty kończą się 182 m od środka. Oś ulic: ±182, dalej co KROK.
const osie = [0]; for (let k = 0; k < BOK / 2; k++) osie.push(182 + k * KROK, -(182 + k * KROK)); osie.sort((a, b) => a - b);
const kres = osie.at(-1), klasa = (o) => (o && Math.round((Math.abs(o) - 182) / KROK) % 6 === 3 ? 'arteria' : 'ulica'), droga = (a, b, kl = 'ulica') => daj({ typ: 'droga', klasa: kl, ksztalt: 'prosta', punkty: [a, b] });
for (const s of [1, -1]) { droga([s * 182, 0], [s * kres, 0]); droga([0, s * 182], [0, s * kres]); }
for (const o of osie) if (o) { droga([o, -kres], [o, kres], klasa(o)); droga([-kres, o], [kres, o], klasa(o)); }
console.log('drogi', m.stan.krawedzie.length, ((Date.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(bl));
// Strefy zapisuje się na odcinkach dróg (`strefy.L` / `strefy.P`: [od, do, rząd po rzędzie]), więc całe miasto maluje się naraz i liczy raz.
const TYPY = ['m', 'm', 'h', 'm', 'b', 'm', 'h', 'b', 'm', 'p'], nrOsi = (v) => { let i = 0; while (i + 1 < osie.length - 1 && osie[i + 1] < v) i++; return i; };
for (const k of m.stan.krawedzie) {
  const A = m.stan.wezly[k.a], B = m.stan.wezly[k.b], dx = B.x - A.x, dy = B.y - A.y, l = Math.sqrt(dx * dx + dy * dy) || 1, sx = (A.x + B.x) / 2, sy = (A.y + B.y) / 2;
  const typ = (z) => {
    const x = sx - z * dy / l * 40, y = sy + z * dx / l * 40; if (Math.abs(x) > kres || Math.abs(y) > kres || (Math.abs(x) < 182 && Math.abs(y) < 182)) return null;
    const i = nrOsi(x), j = nrOsi(y), r = Math.sqrt(x * x + y * y) / kres, t = TYPY[(i * 3 + j * 7) % TYPY.length];
    return t === 'p' && r < 0.7 ? 'm' : t === 'm' && r < 0.25 && (i + j) % 2 ? 'b' : t;      // biura gęstsze w środku, fabryki na obrzeżu
  };
  const L = typ(1), P = typ(-1); k.strefy = { L: L ? [[0, 1, L.repeat(3) + '---']] : [], P: P ? [[0, 1, P.repeat(3) + '---']] : [] };
}
const t1 = Date.now(); przelicz(m); console.log('zabudowa', ((Date.now() - t1) / 1000).toFixed(1), 's');
mkdirSync(dirname(WYJ), { recursive: true }); writeFileSync(WYJ, JSON.stringify(zapiszMiasto(m)));
const ile = {}; for (const b of m.stan.budynki) ile[b.klocek] = (ile[b.klocek] || 0) + 1;
console.log('gotowe:', m.stan.budynki.length, 'budynków,', m.stan.strefy.length, 'stref,', Object.keys(ile).length, 'rodzajów,', ((Date.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(bl));
