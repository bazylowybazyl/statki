import { polowkiPola, przeliczPole } from './poleKadluba.js';
self.onmessage = ({ data }) => { const w = polowkiPola(przeliczPole(data.T, data.obrys)); self.postMessage(w, [w.buffer]); };
