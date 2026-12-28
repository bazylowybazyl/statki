// LĄD POD KONSTRUKCJĄ (czysty): miejsce na dolną ścianę i poszycie pleców. Taras przy ścianie liczy sam generator (`TARAS` w `teren.js` i `terenTSL.js`), bo okna lądu
// liczy karta. Tu zostaje to, co widać tylko w obrazie: krawędź cofnięta nad arkadę i spód schowany pod poszycie pleców. Materiał lądu czyta to z pola `burta`.
import { BURTA_KONSTRUKCJI as B } from './konstrukcja.js';
import { utworzLad } from './teren.js';
import { DOL } from './wymiary.js';

/** `obraz` — z cofniętą krawędzią i spodem. Rdzeń zostawia pełny przekrój obręczy. */
export function ladKonstrukcji(o, { obraz = false } = {}) {
  const L = utworzLad(o); if (!B || !obraz) return L;
  L.przekroj(0).spod = B.spod;      // profil jest jeden, a generator nie rusza tego pola
  const { punkt } = L; return Object.assign(L, { burta: B, punkt(p, d, h, out) { punkt(p, d, h, out); if (d < B.prog) out.z = DOL + B.prog; return out; } });
}
