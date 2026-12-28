// Wątek hologramu celu: bryła okrętu pocięta i przypisana do płyt (`poszycie.js`). Mars i Augusta liczą się 0,5–0,7 s, więc nie na wątku strony.
// Wejście { id, lod: [adres LOD 1, adres LOD 2], podpis, objMat, n, typ, oczko, pos, tri, triStart } (kopie), wyjście { id, bryla } albo { id, blad }.
import { odczytajBryle } from '../okretySzkielet/lod.js';
import { brylaHologramu } from './poszycie.js';

const pobierz = async (adres) => { const r = await fetch(adres); if (!r.ok) throw new Error(`${adres}: HTTP ${r.status}`); return r.arrayBuffer(); };

self.onmessage = async ({ data: q }) => {
  try {
    const [a, b] = (await Promise.all(q.lod.map(pobierz))).map((ab) => odczytajBryle(ab, q.podpis, q.objMat));
    const d = { M: { n: q.n, typ: q.typ }, oczko: q.oczko, glb: { trafienia: { zagiete: { pos: q.pos, tri: q.tri, triStart: q.triStart } } } };
    const bryla = brylaHologramu(a, b, d, q.objMat);
    self.postMessage({ id: q.id, bryla }, [bryla.pos.buffer, bryla.nor.buffer, bryla.info.buffer, bryla.idx.buffer, bryla.linie.pos.buffer, bryla.linie.nr.buffer]);
  } catch (e) { self.postMessage({ id: q.id, blad: String(e?.message || e) }); }
};
