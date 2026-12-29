// PRZETWARZARKA MODELI NA GRUPY TRÓJKĄTÓW: gotowy model (GLB, `.tnm`) → coraz prostsze poziomy w grupach po najwyżej 128 trójkątów (`src/3d/odsiew/drabinaModelu.js`).
// Wspólna dla wszystkich miast: rodzina modeli to PROFIL (`scripts/grupy/<profil>.mjs`), który umie wczytać model takim, jakim widzi go gra.
//   node scripts/grupy-modeli.mjs --profil tn [--tylko "^tn-(os|kw)-"] [--watki 4] [--od-nowa 1]
// Wynik `<katalog profilu>/grupy/<model>.grp` (`src/3d/odsiew/plikGrup.js`) odnosi się do wierzchołków źródła po numerach. Model nowszy niż wynik liczy się od nowa.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { MeshoptClusterizer as C, MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer';
import { drabinaModelu } from '../src/3d/odsiew/drabinaModelu.js';
import { odciskModelu, zapiszGrupy } from '../src/3d/odsiew/plikGrup.js';

const repo = fileURLToPath(new URL('..', import.meta.url));
if (isMainThread) {
  const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => { const i = a.trim().indexOf(' '); return i < 0 ? [a.trim(), '1'] : [a.trim().slice(0, i), a.trim().slice(i + 1)]; }));
  const profil = args.profil || 'tn', P = await import(`./grupy/${profil}.mjs`), wyj = join(repo, P.KATALOG, 'grupy'); mkdirSync(wyj, { recursive: true });
  const wzor = args.tylko ? new RegExp(args.tylko) : null, narzedzie = Math.max(...['src/3d/odsiew/drabinaModelu.js', 'src/3d/odsiew/plikGrup.js', `scripts/grupy/${profil}.mjs`].map((p) => statSync(join(repo, p)).mtimeMs)), t0 = Date.now();
  const lista = P.modele(repo).filter((m) => (!wzor || wzor.test(m.nazwa)) && (args['od-nowa'] || !existsSync(join(wyj, `${m.nazwa}.grp`)) || statSync(join(wyj, `${m.nazwa}.grp`)).mtimeMs < Math.max(narzedzie, ...m.pliki.map((p) => statSync(p).mtimeMs))));
  console.log(`do przeliczenia: ${lista.length} modeli`);
  lista.sort((a, b) => b.pliki.reduce((s, p) => s + statSync(p).size, 0) - a.pliki.reduce((s, p) => s + statSync(p).size, 0));      // najcięższe najpierw, żeby na końcu nie czekać na jeden
  let nr = 0, zle = 0; const suma = { modeli: 0, zrodlo: 0, drabina: 0, grup: 0, mb: 0 };
  await Promise.all(Array.from({ length: Math.min(Number(args.watki || 4), lista.length) }, () => new Promise((ok, blad) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { profil } }), daj = () => (nr < lista.length ? w.postMessage(lista[nr++]) : (w.terminate(), ok()));
    w.on('message', (r) => {
      if (r.blad) { zle++; console.log(`BŁĄD ${r.nazwa}: ${r.blad}`); } else { writeFileSync(join(wyj, `${r.nazwa}.grp`), r.plik); suma.modeli++; suma.zrodlo += r.zrodlo; suma.drabina += r.drabina; suma.grup += r.grup; suma.mb += r.plik.byteLength / 1048576; if (args.opis || lista.length < 12) console.log(r.nazwa, r.opis); }
      if ((suma.modeli + zle) % 40 === 0) console.log(`${suma.modeli + zle} / ${lista.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      daj();
    });
    w.on('error', blad); daj();
  })));
  console.log('gotowe', JSON.stringify({ ...suma, mb: +suma.mb.toFixed(1), zle, s: +((Date.now() - t0) / 1000).toFixed(1) }));
  process.exit(zle ? 1 : 0);
} else {
  await S.ready; await C.ready; await E.ready; const P = await import(`./grupy/${workerData.profil}.mjs`);
  parentPort.on('message', async (m) => {
    try {
      const zrodla = await P.wczytaj(m), wy = []; let zrodlo = 0, drabina = 0, grup = 0; const opis = [];
      for (const z of zrodla) {
        const d = drabinaModelu({ S, C }, z, { od: z.od, do_: z.do_ }); wy.push({ nazwa: z.nazwa, wierzcholki: z.pol.length / 3, odcisk: odciskModelu(z.pol), ...d });
        zrodlo += z.indeks.length / 3; drabina += d.indeks.length / 3; grup += d.grupy.length; opis.push(`${z.nazwa}: ${d.poziomy.map((q) => `${q.blad.toFixed(2)}→${q.trojkaty}`).join(' ')}`);
      }
      const plik = zapiszGrupy(wy, E); parentPort.postMessage({ nazwa: m.nazwa, plik, zrodlo, drabina, grup, opis: opis.join(' | ') }, [plik.buffer]);
    } catch (e) { parentPort.postMessage({ nazwa: m.nazwa, blad: e?.stack || String(e) }); }
  });
}
