// SCENY NARZĘDZIA `interfejs-gra.mjs` W LEKKIEJ GRZE (`gra-lekka.html?gpu=1`), bez kolejki Chrome: te same teksty scen i te same warunki, mysz i klawisze
// udawane zdarzeniami strony, zrzut to tylko nazwa na liście. Po zmianie sceny albo ekranu puść najpierw to, dopiero potem prawdziwą grę.
//   pompuj(true); const { przebieg } = await import('/scripts/webgpu/interfejs-lekka.js'); await przebieg('atlas', ['start', 'cel', 'skan', 'bitwa',
//   'podroz', 'pauza', 'mapa', 'wezwania', 'uzbrojenie']) → { zle: [], zrzuty, czasy [s], bledy, sceny }   (`okno` i `koszt` tylko w prawdziwej grze)
const spij = (ms) => new Promise((ok) => setTimeout(ok, ms)), G = 'window.__gra', IF = `${G}.interfejs`;
export async function przebieg(okret, L) {
  window.__gra.stats ??= () => ({ klatka: { cpuMs: 1, gpuMs: 1 }, bledy: window.__bledy, uwagi: [], pipelineSync: 0 });
  const raport = { sceny: {}, zle: [], zrzuty: [] }, W = innerWidth, H = innerHeight, ev = async (e) => await (0, eval)(e);
  const json = async (w) => JSON.parse(await (0, eval)(`(async () => JSON.stringify((await (${w})) ?? null))()`));
  const klatki = async (n) => { const S = window.__ctx.S, k = S.klatki; while (S.klatki < k + n) await spij(8); }, czekaj = (ms) => spij(ms), stan = () => json(`${IF}.stan()`);
  const warunek = (ok, opis) => { if (!ok) raport.zle.push(opis); return ok; }, zrzut = async (n) => { await klatki(2); raport.zrzuty.push(n); };
  let chwyt = null;
  const mysz = async (typ, x, y, o = {}) => {
    const el = chwyt || document.elementFromPoint(x, y) || document.body, b = o.button === 'left' ? 0 : o.button === 'right' ? 2 : -1, d = { clientX: x, clientY: y, bubbles: true, cancelable: true, button: b, buttons: o.buttons || 0, pointerId: 1 };
    if (typ === 'mouseMoved') el.dispatchEvent(new PointerEvent('pointermove', d));
    else if (typ === 'mousePressed') { el.dispatchEvent(new PointerEvent('pointerdown', d)); chwyt = el.closest('.ekr') ? el : null; }
    else { el.dispatchEvent(new PointerEvent('pointerup', d)); if (b === 0) el.dispatchEvent(new MouseEvent('click', d)); chwyt = null; }
    await spij(4);
  };
  const klik = async (x, y, button = 'left') => { await mysz('mouseMoved', x, y); await mysz('mousePressed', x, y, { button, buttons: 1 }); await mysz('mouseReleased', x, y, { button }); await klatki(2); };
  const KODY = { ' ': 'Space' }, klawisz = async (key, code = KODY[key] || (key.length === 1 ? (/[0-9]/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`) : key)) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key, code, bubbles: true, cancelable: true })); await klatki(2); };
  const nadPolem = async (x = W * 0.6, y = H * 0.36) => { await mysz('mouseMoved', x - 4, y); await mysz('mouseMoved', x, y); await klatki(2); };
  const S = { bledy: () => window.__bledy, evaluate: ev, json, klatki, czekaj, stan, warunek, zrzut, mysz, klik, klawisz, nadPolem, raport, W, H, G, IF, okret, cdp: null };
  // trzy pierwsze sceny leżą w samym narzędziu: ten sam tekst, te same nazwy
  const t = await (await fetch(`/scripts/webgpu/interfejs-gra.mjs?${Date.now()}`)).text(), a = t.indexOf('const SCENY = {'), b = t.indexOf('\n};', a), pierwsze = new Function('S', 'MODELE_SZKIELETU', `const { json, evaluate: ev, czekaj, klatki, stan, warunek, zrzut, mysz, klik, klawisz, nadPolem, raport, G, IF, okret } = S; return (${t.slice(a + 14, b + 2)});`)(S, (await import('/src/okrety-szkielet/modele.js')).MODELE_SZKIELETU);
  const SCENY = { ...pierwsze, ...(await import(`/scripts/webgpu/interfejs-sceny.mjs?${Date.now()}`)).sceny(S) }, czasy = {};
  for (const s of L) { const t0 = performance.now(); try { await SCENY[s](); } catch (e) { warunek(false, `scena ${s}: ${String(e?.stack || e).slice(0, 500)}`); } czasy[s] = +((performance.now() - t0) / 1000).toFixed(1); }
  return { zle: raport.zle, zrzuty: raport.zrzuty, czasy, bledy: window.__bledy, sceny: Object.fromEntries(Object.entries(raport.sceny).map(([k, v]) => [k, JSON.stringify(v).slice(0, 260)])) };
}
