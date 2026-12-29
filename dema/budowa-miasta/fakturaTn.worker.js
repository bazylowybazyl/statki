// Wypiek faktury budowli poza klatką strony (`fakturaTn.js`).
import { wypiekFaktury } from './fakturaTnWypiek.js';
const mipy = wypiekFaktury();
self.postMessage(mipy, mipy.map((m) => m.buffer));
