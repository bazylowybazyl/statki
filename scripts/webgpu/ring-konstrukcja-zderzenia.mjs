// KONSTRUKCJA TWARDA W PRAWDZIWEJ GRZE: okręt gracza napiera na dolną ścianę, plecy, pas klamry i generator tarczy, a potem przelatuje pod łukiem klamry.
//   node scripts/webgpu/ring-do-ziemi.mjs --zderzenia [sciana,plecy,…] [--lot]
import { GENERATOR } from '../../src/game/ringSzeroki/konstrukcjaGenerator.js';
import { FILAROW } from '../../src/game/ringSzeroki/konstrukcjaMaszyny.js';
import { petlaKlamry } from '../../src/game/ringSzeroki/konstrukcjaPetla.js';
import { rytmKonstrukcji } from '../../src/game/ringSzeroki/konstrukcja.js';

const R = rytmKonstrukcji(6721000), K = R.s0 + 60 * R.krok, SR = R.s0 + 65.5 * R.krok;      // klamra przy żebrze 60 i środek zwykłego przęsła
const szczyt = petlaKlamry().reduce((a, q) => (Math.abs(q.p[2] + 75) < Math.abs(a.p[2] + 75) && q.p[1] < 0 ? q : a)).p;      // pas klamry nad środkiem lądu
/** kierunek: s — wzdłuż obwodu na ciągu; b i z — dziobem wzdłuż ringu, w bryłę pcha ten z klawiszy R i F, który do niej zbliża (na spodzie i plecach góra okrętu jest obrócona). `przez` — ma przelecieć, reszta ma stanąć na bryle. */
const PROBY = [
  { id: 'sciana', s: SR, b: 0, z: -156500, kierunek: 'z' }, { id: 'generator', s: K + GENERATOR.filar * R.krok / FILAROW, b: GENERATOR.b * 1000, z: -158500, kierunek: 'z' },
  { id: 'plecy', s: SR, b: 9500, z: -75000, kierunek: 'b' }, { id: 'klamra', s: K + szczyt[0] * 1000 - 5500, b: szczyt[1] * 1000, z: szczyt[2] * 1000, kierunek: 's' },
  { id: 'pod-lukiem', s: K - 16000, b: -24000, z: -75000, kierunek: 's', przez: true },
];

async function proba(h, q) {
  const { F, fiz } = h.wnetrze, k = h.naped.kule().find((c) => c.id === 'earth'), L = k.ladRingu, { poleKonstrukcji } = await import('/src/game/ringSzeroki/konstrukcjaZderzenia.js'), pole = window.__poleK ??= poleKonstrukcji(L), T = new Float64Array(4);
  const a = L.kat - q.s / L.r, ro = L.r + q.b, kurs = q.kierunek === 'b' ? a + Math.PI : a - Math.PI / 2; h.ustaw({ pauza: true, klawisze: [] });
  await F.ustawGracza(k.x + ro * Math.cos(a), k.y + ro * Math.sin(a), q.z, kurs); h.ustaw({ pauza: false }); await h.runFrames(8);
  const b = fiz.gracz.model.bodies[0], stan = () => { const x = b.pos.x - k.x, y = b.pos.y - k.y; T[0] = (L.kat - Math.atan2(y, x)) * L.r; T[1] = Math.hypot(x, y) - L.r; T[2] = b.pos.z; pole.odstepT(T); return { s: T[0] - q.s, b: T[1], z: b.pos.z, odstep: T[3], v: Math.hypot(b.vel.x, b.vel.y, b.vel.z) }; };
  const stery = async (kl) => { h.ustaw({ pauza: false, klawisze: kl }); await h.runFrames(3); const s = { ...F.stery }; h.ustaw({ pauza: true }); return s; }, start = stan(); let st, klawisz = 'KeyW';
  if (q.kierunek !== 's') { for (klawisz of ['KeyR', 'KeyF']) { st = await stery([klawisz]); const o = stan().odstep; await F.zdalna.krokiTeraz(90, st); await h.runFrames(1); if (stan().odstep < o - 5) break; } } else st = await stery(q.przez ? ['ShiftLeft', 'KeyW'] : ['KeyW']);
  const t = fiz.czas, w = { id: q.id, klawisz, start, najblizej: 1e9, vMax: 0, vPrzed: 0, stoi: 0 }; let u = start;
  while (fiz.czas - t < (q.przez ? 150 : 90)) { await F.zdalna.krokiTeraz(12, st); await h.runFrames(1); const n = stan(); w.najblizej = Math.min(w.najblizej, n.odstep); w.vMax = Math.max(w.vMax, n.v); if (n.v < u.v - 20) w.vPrzed = Math.max(w.vPrzed, u.v); u = n; if (fiz.gracz.zniszczony || (q.przez && u.s > 32000)) break; if (n.odstep < 1500 && n.v < 3) { if (++w.stoi > 20) break; } else w.stoi = 0; }
  h.ustaw({ pauza: true, klawisze: [] }); await h.runFrames(2); return { ...w, koniec: u, czas: fiz.czas - t, zniszczony: !!fiz.gracz.zniszczony, promien: b.radius };
}
export async function zderzenia({ cdp, evaluate, zdjecie, ktore }) {
  const wyniki = [], bledy = []; for (const q of PROBY.filter((p) => ktore === '1' || String(ktore).split(',').includes(p.id))) {
    const w = await evaluate(cdp, '(' + proba + ')(window.__gra,' + JSON.stringify(q) + ')', 400000); wyniki.push(w); await zdjecie('zderzenie-' + q.id);
    console.log('zderzenie', q.id, JSON.stringify(w, (_, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));
    if (q.przez ? !(w.koniec.s > 30000) : !(w.najblizej > -60 && w.najblizej < w.promien + 200 && w.koniec.odstep > -60)) bledy.push(q.id);
  } return { wyniki, bledy, ok: !bledy.length };
}
