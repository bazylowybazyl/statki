// Miasta planety dema (dema/planeta-zblizenie.html): lista miejsc z `planetCities` na prawdziwym wypieku — kierunek,
// promień, rodzaj, strona morza, odległość miasta bohatera od miejsca startowego. Chrome bez okna przez CDP.
//   node scripts/webgpu/planeta-miasta.mjs [--q "ziarno=5&ultra=1"] [--szer 1600 --wys 900]
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate } from './wspolne.mjs';

const args = parseArgs();
const { server, base } = await startVite(Number(args.port || 5457));
const chrome = await startChrome({ width: Number(args.szer || 1600), height: Number(args.wys || 900) });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
try {
  const q = new URLSearchParams({ test: '1', erupcja: '0', styl: 'terran', pogoda: 'off' });
  if (args.q) for (const [k, v] of new URLSearchParams(String(args.q))) q.set(k, v);
  await cdp.send('Page.navigate', { url: `${base}/dema/planeta-zblizenie.html?${q}` });
  if (!await waitFor(cdp, '!!(window.__zbl && window.__zbl.ready())', 600000, 500)) throw new Error('demo nie wstało');
  const out = await evaluate(cdp, `(async () => {
    const M = await import('/src/3d/planetGen/planetGenCities.js');
    const S = window.__zbl.S;
    const start = S.start || S.vents[S.ventIdx].dir;
    const hero = [start.x, start.y, start.z];
    const t0 = performance.now();
    const list = S.baked.cities || M.planetCities(S.baked, { hero });
    const ms = performance.now() - t0;
    const near = M.nearestCity(list, hero, S.baked.spec.rKm);
    return JSON.stringify({ ziarno: S.baked.spec.seed, rKm: S.baked.spec.rKm, siatka: S.baked.drainage.width, ms: +ms.toFixed(1),
      start: hero.map((v) => +v.toFixed(5)), bohaterKm: near ? Math.round(near.distKm) : null, miasta: list });
  })()`, 300000);
  const r = JSON.parse(out);
  console.log(`planeta ziarno ${r.ziarno}, R = ${r.rKm} km, siatka spływu ${r.siatka}, liczenie ${r.ms} ms; bohater ${r.bohaterKm} km od miejsca startowego`);
  for (const c of r.miasta) {
    console.log(`  ${c.hero ? 'BOHATER ' : (c.capital ? 'stolica ' : 'miasto  ')} ${c.kind.padEnd(8)} R ${String(c.radiusKm).padStart(5)} km  szer ${String(c.lat).padStart(7)}° dł ${String(c.lon).padStart(8)}°  morze ${Math.round(c.seaShare * 100)}%  rzeka ${c.flowKm2} km²  ocena ${c.score}  dir:${c.dir.join(',')}`);
  }
  const errs = logs.errors().filter((l) => !/TimestampQueryPool/.test(l));
  if (errs.length) console.log('Dziennik:\n' + errs.slice(0, 12).join('\n'));
} finally { await chrome.close(); await server.close(); }
process.exit(0);
