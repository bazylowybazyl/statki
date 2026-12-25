// ŚLAD CHROME DLA GRY: najdłuższe odstępy klatek, co robiły wtedy wątki strony i karty, co powstało i poszło na kartę w biegu.
// Wspólne dla `pamiec-strony.mjs` i `miasto-b.mjs`. Przed stroną: `cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ZACZEPY })`.
const MB = 1e6;
/** Zaczepy przed kodem strony: żywe zasoby karty (rozmiar z wymiarów i formatu) i obrazy, których nikt nie zamknął. */
export const ZACZEPY = `(() => {
  const B = { r8unorm: 1, r8uint: 1, rg8unorm: 2, r16float: 2, depth16unorm: 2, rg16float: 4, rgba16float: 8, rg32float: 8, 'depth32float-stencil8': 8, rgba32float: 16 }, bajty = (f) => /^bc[14]/.test(f) ? .5 : f.startsWith('bc') ? 1 : B[f] ?? 4;
  const P = window.__pam = { zywe: new Map(), obrazy: new Map(), nr: 0 }, ct = GPUDevice.prototype.createTexture, cb = GPUDevice.prototype.createBuffer, pilnuj = (r, w) => { const id = ++P.nr; P.zywe.set(id, w); const d = r.destroy; r.destroy = function () { P.zywe.delete(id); return d.call(this); }; return r; };
  GPUDevice.prototype.createTexture = function (o) { const t = ct.call(this, o); let n = 0; for (let m = 0; m < t.mipLevelCount; m++) n += Math.max(1, t.width >> m) * Math.max(1, t.height >> m) * (t.dimension === '3d' ? Math.max(1, t.depthOrArrayLayers >> m) : t.depthOrArrayLayers); return pilnuj(t, ['T', n * bajty(t.format) * t.sampleCount, (o.label || '') + ' ' + t.width + 'x' + t.height + 'x' + t.depthOrArrayLayers + ' ' + t.format]); };
  GPUDevice.prototype.createBuffer = function (o) { return pilnuj(cb.call(this, o), ['B', o.size, o.label || '']); };
  // co powstaje i co idzie na kartę w biegu (od 200 kB), ze śladem: skoki klatek przy pierwszym rysunku
  const slad = () => String(new Error().stack).split('\\n').slice(3).filter((l) => !/deps\\/|node_modules|chunk-/.test(l)).slice(0, 3).map((l) => l.trim().replace(/^at /, '').replace(/https?:\\/\\/[^/]+\\//, '').replace(/\\?[^:)]*/g, '')).join(' < ');
  const zapisz = (co, n, opis) => { if (P.log && n > 2e5) P.log.push([P.znak || '', co, n, opis, slad()]); };
  const ct2 = GPUDevice.prototype.createTexture, cb2 = GPUDevice.prototype.createBuffer, Q = GPUQueue.prototype, wb = Q.writeBuffer, wt = Q.writeTexture, ce = Q.copyExternalImageToTexture;
  GPUDevice.prototype.createTexture = function (o) { const w = o.size.width ?? o.size[0], h = o.size.height ?? o.size[1] ?? 1, d = o.size.depthOrArrayLayers ?? o.size[2] ?? 1; zapisz('tekstura', w * h * d * bajty(o.format), (o.label || '') + ' ' + w + 'x' + h + 'x' + d); return ct2.call(this, o); };
  GPUDevice.prototype.createBuffer = function (o) { zapisz('bufor', o.size, o.label || ''); return cb2.call(this, o); };
  Q.writeBuffer = function (b, o, d, a, n) { zapisz('zapis bufora', n !== undefined ? n * (d.BYTES_PER_ELEMENT || 1) : d.byteLength, b.label || ''); return wb.apply(this, arguments); };
  Q.writeTexture = function (t, d, u, z) { zapisz('zapis tekstury', d.byteLength, t.texture.label || ''); return wt.apply(this, arguments); };
  Q.copyExternalImageToTexture = function (o, t, z) { zapisz('obraz', (z.width ?? z[0]) * (z.height ?? z[1]) * 4, t.texture.label || ''); return ce.apply(this, arguments); };
  // potoki i shadery zbudowane w biegu, także compute i pomocnicze three (mipmapy, odwracanie), których nie liczy licznik gry
  for (const n of ['createComputePipeline', 'createRenderPipeline', 'createComputePipelineAsync', 'createRenderPipelineAsync', 'createShaderModule']) { const f = GPUDevice.prototype[n]; GPUDevice.prototype[n] = function (o) { if (P.log) P.log.push([P.znak || '', n, 0, (o.label || '') + (n === 'createShaderModule' ? ' ' + String(o.code).length + ' zn. ' + (/@compute[^{]*fn \\w+/.exec(o.code)?.[0] ?? '').replace(/\\s+/g, ' ').slice(0, 80) : ''), slad()]); return f.call(this, o); }; }
  const cib = window.createImageBitmap, z = ImageBitmap.prototype.close, nr = new WeakMap(), znikl = new FinalizationRegistry((id) => P.obrazy.delete(id));
  window.createImageBitmap = async function (...a) { const b = await cib.apply(this, a), id = ++P.nr; nr.set(b, id); znikl.register(b, id); P.obrazy.set(id, [b.width, b.height]); return b; };
  ImageBitmap.prototype.close = function () { P.obrazy.delete(nr.get(this)); return z.call(this); };
})()`;
/** `robota` pod śladem Chrome → { zd: zdarzenia, w: wynik roboty }. */
export async function sladuj(cdp, robota, kategorie = SLAD) {
  const zd = []; let koniec; const gotowe = new Promise((ok) => { koniec = ok; });
  cdp.on((m) => { if (m.method === 'Tracing.dataCollected') for (const e of m.params.value) zd.push(e); else if (m.method === 'Tracing.tracingComplete') koniec(); });
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: kategorie, recordMode: 'recordAsMuchAsPossible' }, transferMode: 'ReportEvents' }); const w = await robota(); await cdp.send('Tracing.end'); await gotowe; return { zd, w };
}
/** Najdłuższe odstępy klatek w śladzie i zdarzenia, które wtedy trwały (strona, karta), od najdłuższych. */
export function dlugie(zd, ile = 10) {
  const watki = new Map(); for (const e of zd) if (e.name === 'thread_name') watki.set(e.pid + ':' + e.tid, e.args.name);
  const kl = zd.filter((e) => e.name.startsWith('kl:') && (e.ph === 'R' || e.ph === 'I' || e.ph === 'i')).sort((a, b) => a.ts - b.ts), D = []; for (let i = 1; i < kl.length; i++) D.push([(kl[i].ts - kl[i - 1].ts) / 1000, kl[i - 1], kl[i]]);
  // zdarzenia Dawn i część zdarzeń karty to pary B / E: składamy je w odcinki
  const stos = new Map(), pary = []; for (const e of zd.filter((q) => q.ph === 'B' || q.ph === 'E').sort((a, b) => a.ts - b.ts)) { const k = e.pid + ':' + e.tid, S = stos.get(k) ?? stos.set(k, []).get(k); if (e.ph === 'B') S.push(e); else { const b = S.pop(); if (b && e.ts - b.ts > 800) pary.push({ ...b, dur: e.ts - b.ts }); } }
  const z = zd.filter((e) => e.ph === 'X' && e.dur > 1500).concat(pary), ms = D.map((d) => d[0]).sort((a, b) => a - b), w = { klatek: D.length, mediana: ms[ms.length >> 1], p99: ms[Math.floor(ms.length * .99)], dlugie: [] };
  for (const [d, a, b] of D.sort((x, y) => y[0] - x[0]).slice(0, ile)) { const t = new Map(); for (const e of z) { const od = Math.max(e.ts, a.ts), do_ = Math.min(e.ts + e.dur, b.ts); if (do_ - od < 800) continue; const k = `${watki.get(e.pid + ':' + e.tid) ?? e.tid} · ${e.name}${e.args?.data?.functionName ? ' ' + e.args.data.functionName + ' ' + String(e.args.data.url || '').split('/').pop().split('?')[0] + ':' + e.args.data.lineNumber : e.args?.src_func ? ' ' + e.args.src_func : e.args?.type ? ' ' + String(e.args.type).slice(0, 50) : ''}`; const q = t.get(k) ?? [0, 0]; q[0] += (do_ - od) / 1000; q[1]++; t.set(k, q); }
    w.dlugie.push({ ms: +d.toFixed(1), od: a.name.slice(3), do: b.name.slice(3), co: [...t].sort((x, y) => y[1][0] - x[1][0]).slice(0, 22).map(([k, v]) => `${v[0].toFixed(1)} ms ×${v[1]} ${k}`) }); }
  return w;
}
/** Znacznik klatki w śladzie: numer, przęsło toru, czas procesora. Kod strony, `h` to `window.__gra`. */
export const ZNAKI = `let n = 0; const znak = () => { const s = h.wnetrze.fiz.torStan?.s, k = h.tor?.trasa?.()?.krok; const Z = (n++) + ':' + (s && k ? (s / k).toFixed(1) : ''); window.__pam.znak = Z; performance.mark('kl:' + Z + ':' + h.stats().klatka.cpuMs.toFixed(1)); if (n % 500 === 0) performance.clearMarks(); };`;
export const SLAD = ['blink.user_timing', 'devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'gpu', 'toplevel', 'viz', 'disabled-by-default-gpu.dawn', 'gpu.dawn', 'disabled-by-default-gpu.dawn.recording', 'disabled-by-default-gpu.dawn.validation', '__metadata'];
/** Łańcuch zdarzeń karty nad każdą kompilacją shadera (także wewnętrznych shaderów przeglądarki) i ich argumenty. */
export function kompilacje(zd) {
  const R = new Map(), z = []; for (const e of zd.slice().sort((a, b) => a.ts - b.ts)) { const k = e.pid + ':' + e.tid; if (e.ph === 'X') z.push({ k, n: e.name, a: e.ts, b: e.ts + (e.dur || 0), args: e.args }); else if (e.ph === 'B') (R.get(k) ?? R.set(k, []).get(k)).push(e); else if (e.ph === 'E') { const b = R.get(k)?.pop(); if (b) z.push({ k, n: b.name, a: b.ts, b: e.ts, args: { ...b.args, ...e.args } }); } }
  const kl = zd.filter((e) => e.name.startsWith('kl:')).sort((a, b) => a.ts - b.ts); for (const q of z.filter((x) => /CompileShader|CreateGraphicsPipeline|CreateComputePipeline/.test(x.n))) { const nad = z.filter((x) => x !== q && x.k === q.k && x.a <= q.a && x.b >= q.b).sort((x, y) => (y.b - y.a) - (x.b - x.a)); const kt = kl.findLast((e) => e.ts <= q.a);
    console.log(`  kompilacja ${((q.b - q.a) / 1000).toFixed(1)} ms ${q.n} po klatce ${kt?.name.slice(3) ?? '-'}: ` + nad.map((x) => x.n + (Object.keys(x.args ?? {}).length ? ' ' + JSON.stringify(x.args).slice(0, 160) : '')).join(' > ').slice(-700)); }
}
/** Bufory, tekstury i zapisy powyżej 200 kB od włączenia dziennika, po klatce, w której poszły. */
export async function wBiegu(js) {
  const L = await js('const L = window.__pam.log ?? []; window.__pam.log = null; return L'), T = new Map(); for (const [znak, co, n, opis, slad] of L) { const k = `${co} ${opis} ← ${slad}`, q = T.get(k) ?? [0, 0, znak]; q[0] += n; q[1]++; T.set(k, q); }
  const potoki = [...T].filter(([k]) => k.startsWith('create')); console.log(`potoki i shadery zbudowane w biegu: ${potoki.reduce((n, [, v]) => n + v[1], 0)}`); for (const [k, v] of potoki.slice(0, 40)) console.log(`  ×${v[1]} od klatki ${v[2]}  ${k}`.slice(0, 420));
  console.log(`na kartę w biegu: ${L.length} razy, ${(L.reduce((s, q) => s + q[2], 0) / MB).toFixed(0)} MB`); for (const [k, v] of [...T].filter(([k]) => !k.startsWith('create')).sort((a, b) => b[1][0] - a[1][0]).slice(0, 45)) console.log(`  ${(v[0] / MB).toFixed(1)} MB ×${v[1]} od klatki ${v[2]}  ${k}`.slice(0, 330)); return [...T].map(([k, v]) => [...v, k]).sort((a, b) => b[0] - a[0]).slice(0, 200);
}
/** Wynik `dlugie` do konsoli. */
export function drukujDlugie(nazwa, w) { console.log(`${nazwa}: klatek ${w.klatek}, mediana ${w.mediana?.toFixed(2)} ms, p99 ${w.p99?.toFixed(2)} ms`); for (const q of w.dlugie) { console.log(`  ${q.ms} ms  klatka:przęsło:procesor ${q.od} → ${q.do}`); for (const c of q.co) console.log('      ' + c); } return w; }
