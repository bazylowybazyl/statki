// WORKER MIASTA WOJSKOWEGO: układa domy zamówionych kwartałów, a w wolnych chwilach zbiera najcięższe bryły całego miasta. Rachunek w `src/game/ringSzeroki/miastoPraca.js`.
import { pracaMiasta } from '../../game/ringSzeroki/miastoPraca.js';

let praca = null, dalej = false;
/** Ciężkie bryły idą porcjami, między nimi worker czyta pocztę, więc kwartał przy oku nie czeka na całe miasto. */
function porcja() { const w = praca.wysokie(12); if (!w) { dalej = false; return; } if (w.length) self.postMessage({ wysokie: w }, [w.buffer]); setTimeout(porcja, 0); }
self.onmessage = ({ data: m }) => {
  if (m.start) { praca = pracaMiasta(m.start); return; }
  if (m.licz !== undefined) { const w = praca.licz(m.licz); self.postMessage({ id: m.licz, w }, [w.buffer]); }
  if (m.wysokie && !dalej) { dalej = true; porcja(); }
};
