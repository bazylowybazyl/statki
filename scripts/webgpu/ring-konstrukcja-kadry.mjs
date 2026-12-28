// KONSTRUKCJA RINGU W PRAWDZIWEJ GRZE: kadry z kamer projektu (`scripts/ring-konstrukcja/kadry.mjs`) i koszt samej konstrukcji na tej samej klatce.
//   node scripts/webgpu/ring-do-ziemi.mjs --konstrukcja [c,d,e,f,…] [--szer 1920 --wys 1080] [--jazda] [--lot]
import { KADRY } from '../ring-konstrukcja/kadry.mjs';
import { naStronie } from './ring-kadry.mjs';

const MIERZONE = new Set(['c', 'd', 'e', 'f', 'm']);
export async function konstrukcja({ js, zdjecie, args, raport, zapisz }) {
  raport.swiat ??= await js('return (' + naStronie + ')()'); raport.konstrukcja = {}; const co = args.konstrukcja !== '1' ? args.konstrukcja.split(',') : ['c', 'd', 'e', 'f', 'm', 't1', 't2', 'n', 'o', 'k', 'w', 'a'];
  for (const id of co) {
    const { oko, cel, pion } = KADRY[id], k = await js('return window.__ustawKadr(' + JSON.stringify({ oko, cel, pion }) + ')');
    if (MIERZONE.has(id)) {
      Object.assign(k, await js('return window.__zmierzKadr(120)')); await js('h.ringSzeroki.pokazKonstrukcje(false);await h.runFrames(12)'); const bez = await js('return window.__zmierzKadr(120)'); await js('h.ringSzeroki.pokazKonstrukcje(true);await h.runFrames(12)');
      k.bez = { gpuMs: bez.gpuMs, klatkaMs: bez.klatkaMs, rysunki: bez.rysunki, trojkaty: bez.trojkaty };
    }
    k.konstrukcja = await js('return h.ringSzeroki.konstrukcja()'); await zdjecie('gra-' + id); console.log('konstrukcja', id, JSON.stringify({ gpu: k.gpuMs, bez: k.bez, rysunki: k.rysunki, trojkaty: k.trojkaty, k: k.konstrukcja })); raport.konstrukcja[id] = k; zapisz();
  }
  const { pamiecUstalona } = await import('./pamiec-procesow.mjs'); raport.pamiecKonstrukcji = await pamiecUstalona(); console.log('pamięć', JSON.stringify(raport.pamiecKonstrukcji)); zapisz(); await js('window.__koniecKadrow();return 1');
}
