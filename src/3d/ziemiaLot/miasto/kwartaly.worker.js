// Katalog kwartałów ruin poza wątkiem gry (ok. sekundy pracy przy ładowaniu).
import { katalogKwartalow } from './kwartaly.js';
const k = katalogKwartalow();
postMessage(k, [k.slowa.buffer]);
