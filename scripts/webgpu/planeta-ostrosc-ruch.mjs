// Ostrość planety W RUCHU kamery (demo dema/planeta-zblizenie.html, widok z góry): przy ciągłym zbliżaniu, oddalaniu
// i przesuwaniu kadru mierzy co klatkę, ile pikseli ekranu zajmuje teksel pod środkiem kadru (≤ 1 = ostro) i teksel
// NAJGORSZY w kadrze: okno na wierzchu stosu obejmuje cały kadr → jego teksel; brzeg kadru rysuje okno pod spodem →
// teksel tamtego; brzeg rysuje mapa planety → teksel mapy.
//   node scripts/webgpu/planeta-ostrosc-ruch.mjs [--szer 5120 --wys 1440] [--q "okno=stare"] [--kl 60] [--tempo 2]
//   --kl — klatek na sekundę symulacji (krok wypieku okna idzie raz na klatkę), --tempo — zbliżenie [× na sekundę]
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate } from './wspolne.mjs';

const args = parseArgs();
const W = Number(args.szer || 5120);
const H = Number(args.wys || 1440);
const fps = Number(args.kl || 60);
const rate = Number(args.tempo || 2);
const { server, base } = await startVite(Number(args.port || 5457));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
try {
  const q = new URLSearchParams({ test: '1', erupcja: '0', styl: 'terran', pogoda: 'off', burza: '0' });
  if (args.q) for (const [k, v] of new URLSearchParams(String(args.q))) q.set(k, v);
  await cdp.send('Page.navigate', { url: `${base}/dema/planeta-zblizenie.html?${q}` });
  if (!await waitFor(cdp, '!!(window.__zbl && window.__zbl.ready())', 600000, 500)) throw new Error('demo nie wstało');
  const res = await evaluate(cdp, `(async () => {
    const M = await import('/src/3d/planetGen/planetGenPatch.js');
    const Z = window.__zbl; const S = Z.S; const P = S.body.patches;
    S.cloudsOn = false; Z.setViewMode('top'); S.paused = true;
    const dt = 1 / ${fps};
    const stG = 2 * Math.PI / S.baked.size;
    const sample = () => {
      const f = Z.viewFocus(); const dirs = Z.viewDirs();
      // okna na ekranie, od najdrobniejszego (stos: drobniejsze na wierzchu)
      const wins = P.slots.filter((s) => s.win && s.mix > 0.5).map((s) => s.win).sort((x, y) => x.st - y.st);
      const whole = (w) => { const b = M.patchViewBounds(dirs, w.frame, f ? f.focus : null); return !!(b && M.patchCovers(w, b, P.width, P.height, 0)); };
      const at = (w) => { const t = M.dirToPatch(M.PATCH_FRAMES[w.frame], f.focus); const u = (t.a - w.a0) / (P.width * w.st); const v = (t.b - w.b0) / (P.height * w.st); return u > 0.03 && u < 0.97 && v > 0.03 && v < 0.97; };
      if (!f) return { px: 0, worst: 0, fine: false, any: false };
      const mid = wins.find(at);
      const all = wins.find(whole);
      return { px: (mid ? mid.st : stG) / f.pixel, worst: (all ? all.st : stG) / f.pixel, fine: !!(all && all === wins[0]), any: !!all };
    };
    const stat = (name, arr) => {
      const pcs = (key) => {
        const v = arr.map((s) => s[key]).sort((x, y) => x - y);
        const pc = (p) => +v[Math.min(v.length - 1, Math.floor(p * v.length))].toFixed(2);
        return { mediana: pc(0.5), p90: pc(0.9), max: pc(0.999) };
      };
      const part = (key) => +(arr.filter((s) => s[key]).length / arr.length).toFixed(3);
      const r = { ruch: name, klatek: arr.length, tekselSrodekPx: pcs('px'), tekselNajgorszyPx: pcs('worst'), kadrWOknieNaWierzchu: part('fine'), kadrWStosie: part('any'), wypiekow: P.stats.bakes - mark.b, przesuniec: P.stats.slides - mark.s, krokowNaKlatke: +((P.stats.steps - mark.k) / arr.length).toFixed(2) };
      mark = { b: P.stats.bakes, s: P.stats.slides, k: P.stats.steps };
      return r;
    };
    const settle = () => { for (let i = 0; i < 400; i++) Z.advance(dt, dt); };
    const out = [];
    Z.goVent(S.ventIdx, 0.3); settle();
    let mark = { b: P.stats.bakes, s: P.stats.slides || 0, k: P.stats.steps };
    const wypiekow0 = P.stats.bakes;
    // zbliżanie: zoom 0,3 → 20 w tempie ${rate}× na sekundę
    let arr = [];
    for (let z = 0.3; z < 20; z *= Math.pow(${rate}, dt)) { S.zoom = z; Z.advance(dt, dt); arr.push(sample()); }
    out.push(stat('zbliżanie 0,3 → 20', arr));
    // oddalanie z powrotem
    arr = [];
    for (let z = 20; z > 0.3; z /= Math.pow(${rate}, dt)) { S.zoom = z; Z.advance(dt, dt); arr.push(sample()); }
    out.push(stat('oddalanie 20 → 0,3', arr));
    // przesuwanie kadru przy zoomie 2: pół szerokości ekranu na sekundę przez 6 s
    S.zoom = 2; settle();
    mark = { b: P.stats.bakes, s: P.stats.slides || 0, k: P.stats.steps };
    arr = [];
    const hw = innerWidth / (2 * S.zoom * 12600);
    for (let i = 0; i < 6 / dt; i++) { S.cx += hw * dt; Z.advance(dt, dt); arr.push(sample()); }
    out.push(stat('przesuwanie przy zoomie 2', arr));
    S.paused = false;
    return JSON.stringify({ okno: P.width + 'x' + P.height, wypiekow: P.stats.bakes - wypiekow0, wyniki: out });
  })()`, 900000);
  console.log(res);
  const errs = logs.errors().filter((l) => !/TimestampQueryPool/.test(l));
  if (errs.length) console.log('Dziennik:\n' + errs.slice(0, 8).join('\n'));
} finally { await chrome.close(); await server.close(); }
process.exit(0);
