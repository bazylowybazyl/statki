// Układ miasta z brył (dema/budynki-miasta/uklad.js, krok 3a): deterministyczny, budynki poza polem celów i na
// lądzie, nabrzeża przodem ku morzu, styl zmienia gęstość; dzielnice o jednym kształcie, kompleksy w zespołach na
// wspólnej kracie bloków, kwartały w grupach, trafienie kompleksu wg rzutu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ukladMiasta, szkodaKlocka, flagaUmowy, CCG, PROMIEN_RODZAJU, NABRZEZE, OCZKO, RZUT_KOMPLEKSU, RZUT_ZESPOLU, WYSOKOSC, plikKlocka, plikCeluZestawu, zestawDlaFrakcji } from '../dema/budynki-miasta/uklad.js';
import { HIT_RADIUS_KM, HIT_DAMAGE_REACH } from '../src/3d/planetGen/planetGenSiege.js';
import { cityTargets } from '../src/3d/planetGen/planetGenSiege.js';

const R_PLANETY = 6000;
const rekord = (style, o = {}) => ({
  dir: [0, 0, 1], radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style, capital: true, ...o
});
const zCelami = (m) => ukladMiasta(m, cityTargets([m], R_PLANETY));

test('układ jest deterministyczny', () => {
  const a = zCelami(rekord('neon'));
  const b = zCelami(rekord('neon'));
  assert.deepEqual(a.pozycje, b.pozycje);
  assert.ok(a.pozycje.length > 500, `pozycji ${a.pozycje.length}`);
  const c = zCelami(rekord('neon', { seed: 12.5 }));
  assert.notDeepEqual(a.pozycje.slice(0, 50), c.pozycje.slice(0, 50));
});

test('budynki poza polem celów, na lądzie i w obrysie', () => {
  for (const styl of ['neon', 'ziemski', 'monument']) {
    const u = zCelami(rekord(styl));
    assert.equal(u.cele.length, 9);
    const [sx, sy] = u.brzeg.s;
    for (const p of u.pozycje) {
      for (const c of u.cele) {
        const d = Math.hypot(p.x - c.x, p.y - c.y);
        // środek klocka dalej niż promień celu (rzut klocka może sięgać ulicy obok pola)
        assert.ok(d > c.r, `${styl}: ${p.rodzaj} w polu celu ${c.kind} (d ${d.toFixed(0)} < ${c.r})`);
      }
      const naMorze = p.x * sx + p.y * sy;
      if (p.rodzaj === 'nabrzeze') assert.ok(Math.abs(naMorze - (u.brzeg.d - NABRZEZE.gl / 2)) < 1, 'nabrzeże na linii brzegu');
      else assert.ok(naMorze < u.brzeg.d - NABRZEZE.gl, `${styl}: ${p.rodzaj} w pasie brzegu albo w morzu`);
      assert.ok(Math.hypot(p.x, p.y) < u.R * 1.05, 'poza obrysem');
      assert.ok(p.odmiana >= 1 && p.odmiana <= 8);
      assert.ok(p.ziarno >= 0 && p.ziarno < 1);
      assert.equal(p.r, PROMIEN_RODZAJU[p.rodzaj]);
    }
    for (const c of u.cele) assert.ok(c.x * sx + c.y * sy + c.r < u.brzeg.d, `${styl}: cel ${c.kind} za brzegiem`);
  }
});

test('nabrzeża przodem (+X modelu) ku morzu', () => {
  const u = zCelami(rekord('neon'));
  const nab = u.pozycje.filter((p) => p.rodzaj === 'nabrzeze');
  assert.ok(nab.length >= 6, `nabrzeży ${nab.length}`);
  const [sx, sy] = u.brzeg.s;
  for (const p of nab) assert.ok(Math.cos(p.obrot) * sx + Math.sin(p.obrot) * sy > 0.999);
});

test('styl miasta steruje gęstością', () => {
  const n = zCelami(rekord('neon')).liczby;
  const z = zCelami(rekord('ziemski')).liczby;
  const m = zCelami(rekord('monument'));
  assert.ok(n.kompleks > 2 * z.kompleks, `kompleksy neon ${n.kompleks}, ziemski ${z.kompleks}`);
  assert.ok(n.zespol > z.zespol, `zespoły neon ${n.zespol}, ziemski ${z.zespol}`);
  assert.ok(n.arkologia > z.arkologia, `arkologie neon ${n.arkologia}, ziemski ${z.arkologia}`);
  assert.ok(z.kwartal > n.kwartal);
  assert.ok(m.aleja, 'monument ma aleję');
  assert.equal(m.liczby.wieza + n.wieza + z.wieza, 0);
  assert.ok(m.liczby.kompleks > z.kompleks, `kompleksy monument ${m.liczby.kompleks} (wzdłuż alei), ziemski ${z.kompleks}`);
  // aleja wolna od zabudowy
  const a = m.aleja;
  for (const p of m.pozycje) {
    if (p.rodzaj === 'nabrzeze') continue;
    const ax = p.x - a.x0, ay = p.y - a.y0;
    const wzdluz = ax * a.dx + ay * a.dy, wpoprz = Math.abs(-ax * a.dy + ay * a.dx);
    assert.ok(!(wzdluz > 0 && wpoprz < a.szer * 0.5 - 1), 'budynek na alei');
  }
});

test('nazwy plików i zestaw frakcji', () => {
  assert.equal(plikKlocka('wieza', 3, 'neon'), 'wieza-03');
  assert.equal(plikKlocka('kwartal', 8, 'mars'), 'kwartal-mars-08');
  assert.equal(plikCeluZestawu('kapitol', 'neon'), 'kapitol-01');
  assert.equal(plikCeluZestawu('oslona', 'zlom'), 'oslona-zlom-01');
  assert.equal(zestawDlaFrakcji('terra_nova'), 'terra');
  assert.equal(zestawDlaFrakcji('pirates'), 'zlom');
  assert.equal(zestawDlaFrakcji('inner_consortium'), 'neon');
});

// WGSL materiału partii (dema/budynki-miasta/material.js) buduje się w Node bez GPU: rekord instancji przez atrybuty
// (najwyżej 8 buforów wierzchołków), ten sam graf dla każdej partii.
test('materiał partii: WGSL bez GPU, stan i rekord instancji w shaderze', async () => {
  const THREE = await import('three/webgpu');
  const { utworzMaterialy } = await import('../dema/budynki-miasta/material.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const mat = utworzMaterialy({ partia: true });
  const ig = new THREE.InstancedBufferGeometry();
  ig.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  ig.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
  ig.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 4));
  ig.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(16), 8, 1);
  ig.setAttribute('iBmA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  ig.setAttribute('iBmB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  ig.instanceCount = 2;
  const zbuduj = () => {
    const mesh = new THREE.Mesh(ig, mat.partia);
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mat.partia; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mat.partia;
    b.build();
    return { v: b.vertexShader, f: b.fragmentShader };
  };
  const { v, f } = zbuduj();
  assert.match(v, /iBmA/);
  assert.match(v, /iBmB/);
  assert.match(f, /vBmInst/);
  assert.match(v, /@interpolate\(\s*flat/);
});

const wszystkie = () => ['neon', 'ziemski', 'monument'].map((styl) => [styl, zCelami(rekord(styl))]);

test('dzielnica: jedna (najwyżej dwie) odmiana kompleksu, obrót 0 / π z bloku, ziarna egzemplarzy różne; sąsiedzi różnią się', () => {
  for (const [styl, u] of wszystkie()) {
    assert.ok(u.dzielnice.length >= 12, `${styl}: dzielnic ${u.dzielnice.length}`);
    const wg = new Map(u.dzielnice.map((d) => [d.id, d]));
    const odm = new Map(), obroty = new Map();
    for (const p of u.pozycje) {
      if (p.rodzaj === 'nabrzeze') { assert.equal(p.dzielnica, -1); continue; }
      const d = wg.get(p.dzielnica);
      assert.ok(d, `${styl}: pozycja bez dzielnicy`);
      if (!obroty.has(d.id)) obroty.set(d.id, new Set());
      obroty.get(d.id).add(p.obrot);
      if (p.rodzaj === 'kompleks' || p.rodzaj === 'zespol' || p.rodzaj === 'wieza') {
        if (!odm.has(d.id)) odm.set(d.id, new Set());
        odm.get(d.id).add(p.odmiana);
        assert.ok(d.kompleks.includes(p.odmiana), `${styl}: ${p.rodzaj} ${p.odmiana} spoza zestawu dzielnicy ${d.id}`);
      }
      if (p.rodzaj === 'kwartal') assert.ok(d.kwartal.includes(p.odmiana), `${styl}: kwartał spoza zestawu dzielnicy`);
    }
    for (const [id, s] of odm) assert.ok(s.size <= 2, `${styl}: dzielnica ${id} — odmian kompleksu / zespołu ${s.size}`);
    // obrót z haszu bloku: w dzielnicy z ≥ 4 kompleksami oba obroty (0 / π względem siatki)
    for (const [id, s] of obroty) assert.ok(s.size <= 2, `${styl}: dzielnica ${id} — obrotów ${s.size}`);
    const komWg = new Map();
    for (const p of u.pozycje) if (p.rodzaj === 'kompleks') { if (!komWg.has(p.dzielnica)) komWg.set(p.dzielnica, new Set()); komWg.get(p.dzielnica).add(p.obrot); }
    let duze = 0;
    for (const [id, l] of komWg) {
      const n = u.pozycje.filter((p) => p.rodzaj === 'kompleks' && p.dzielnica === id).length;
      if (n >= 4) { duze++; assert.equal(l.size, 2, `${styl}: dzielnica ${id} (${n} kompleksów) — jeden obrót`); }
    }
    if (styl === 'neon') assert.ok(duze > 0, 'neon: brak dzielnicy z ≥ 4 kompleksami');
    // ziarno egzemplarza: różne dla każdego kompleksu i zespołu
    const zi = u.pozycje.filter((p) => p.rodzaj === 'kompleks' || p.rodzaj === 'zespol').map((p) => p.ziarno);
    assert.equal(new Set(zi).size, zi.length, `${styl}: powtórzone ziarno egzemplarza`);
    // sąsiednie dzielnice: inna główna odmiana kompleksu i kwartału
    let rozne = 0, par = 0;
    for (const d of u.dzielnice) for (const s of d.sasiedzi) {
      par++;
      if (d.kompleks[0] !== wg.get(s).kompleks[0] && d.kwartal[0] !== wg.get(s).kwartal[0]) rozne++;
    }
    assert.ok(rozne >= 0.9 * par, `${styl}: sąsiedzi z inną odmianą ${rozne}/${par}`);
  }
});

test('kwartały stoją w grupach tej samej odmiany i obrotu', () => {
  const [OU, OV] = OCZKO;
  for (const [styl, u] of wszystkie()) {
    const kw = u.pozycje.filter((p) => p.rodzaj === 'kwartal');
    const [ux, uy] = u.siatka.u;
    const klucz = (p) => `${Math.round((p.x * ux + p.y * uy) / OU)},${Math.round((-p.x * uy + p.y * ux) / OV)}`;
    const wg = new Map(kw.map((p) => [klucz(p), p]));
    let samotne = 0;
    for (const p of kw) {
      const [i, j] = klucz(p).split(',').map(Number);
      const sasiad = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => {
        const q = wg.get(`${i + a},${j + b}`);
        return q && q.odmiana === p.odmiana && q.obrot === p.obrot;
      });
      if (!sasiad) samotne++;
    }
    assert.ok(kw.length > 1000, `${styl}: kwartałów ${kw.length}`);
    assert.equal(samotne, 0, `${styl}: kwartały bez sąsiada tej samej odmiany: ${samotne}`);
  }
});

test('kompleks: rzut 3 × 3 oczek poza polem celów, na lądzie, bez innych klocków; zespoły na wspólnej kracie', () => {
  const hu = RZUT_KOMPLEKSU.dl / 2, hv = RZUT_KOMPLEKSU.gl / 2;
  const [OU, OV] = OCZKO;
  for (const [styl, u] of wszystkie()) {
    const [sx, sy] = u.brzeg.s;
    const [ux, uy] = u.siatka.u;
    const kom = u.pozycje.filter((p) => p.rodzaj === 'kompleks');
    assert.ok(kom.length >= 10, `${styl}: kompleksów ${kom.length}`);
    let wZespole = 0;
    for (const k of kom) {
      const c = Math.cos(k.obrot), s = Math.sin(k.obrot);
      assert.ok(Math.abs(c * ux + s * uy) > 0.9999, `${styl}: kompleks nie wzdłuż siatki`);
      // rogi płyty: na lądzie (poza pasem nabrzeży)
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = k.x + c * hu * a - s * hv * b, y = k.y + s * hu * a + c * hv * b;
        assert.ok(x * sx + y * sy < u.brzeg.d - NABRZEZE.gl, `${styl}: róg kompleksu w pasie brzegu albo w morzu`);
      }
      // pole celu: odległość środka celu od prostokąta rzutu większa niż promień celu
      for (const t of u.cele) {
        const dx = t.x - k.x, dy = t.y - k.y;
        const lu = Math.abs(dx * c + dy * s), lv = Math.abs(-dx * s + dy * c);
        const d = Math.hypot(Math.max(0, lu - hu), Math.max(0, lv - hv));
        assert.ok(d > t.r, `${styl}: kompleks nachodzi na pole celu ${t.kind} (${d.toFixed(0)} < ${t.r})`);
      }
      // inne klocki: środek poza rzutem; inne bloki (kompleks, arkologia) — rzuty rozłączne
      for (const p of u.pozycje) {
        if (p === k) continue;
        const dx = p.x - k.x, dy = p.y - k.y;
        const lu = Math.abs(dx * c + dy * s), lv = Math.abs(-dx * s + dy * c);
        assert.ok(lu > hu || lv > hv, `${styl}: ${p.rodzaj} w rzucie kompleksu`);
        if (p.rodzaj === 'kompleks' || p.rodzaj === 'arkologia') assert.ok(lu > hu * 2 - 1 || lv > hv * 2 - 1, `${styl}: bloki nachodzą`);
      }
      // wspólna krata bloków 750 × 540 m
      const lu0 = (k.x * ux + k.y * uy) / (3 * OU), lv0 = (-k.x * uy + k.y * ux) / (3 * OV);
      assert.ok(Math.abs(lu0 - Math.round(lu0)) < 1e-3 && Math.abs(lv0 - Math.round(lv0)) < 1e-3, `${styl}: kompleks poza kratą bloków`);
      // sąsiad tej samej dzielnicy dokładnie o blok (750 m w u albo 540 m w v) — ta sama odmiana (most łączy osiedle)
      const sasiedzi = kom.filter((q) => {
        if (q === k || q.dzielnica !== k.dzielnica) return false;
        const d = Math.hypot(q.x - k.x, q.y - k.y);
        return Math.abs(d - 3 * OU) < 0.5 || Math.abs(d - 3 * OV) < 0.5;
      });
      if (sasiedzi.length) wZespole++;
      for (const q of sasiedzi) assert.equal(q.odmiana, k.odmiana, `${styl}: sąsiednie kompleksy różnej odmiany`);
    }
    assert.ok(wZespole >= 0.6 * kom.length, `${styl}: kompleksów w zespołach ${wZespole}/${kom.length}`);
  }
});

test('trafienie kompleksu wg rzutu: środek niszczy, daleko poza rzutem bez szkód', () => {
  const r2 = HIT_RADIUS_KM * 1000, r1 = r2 * HIT_DAMAGE_REACH;
  const k = { rodzaj: 'kompleks', x: 1000, y: 500, obrot: 0.35, r: PROMIEN_RODZAJU.kompleks };
  const c = Math.cos(k.obrot), s = Math.sin(k.obrot);
  const pkt = (a, b) => [k.x + c * a - s * b, k.y + s * a + c * b];
  assert.equal(szkodaKlocka(k, ...pkt(0, 0), r2, r1), 2);
  assert.equal(szkodaKlocka(k, ...pkt(300, 0), r2, r1), 2, 'skraj płyty wzdłuż — krater sięga wież');
  assert.equal(szkodaKlocka(k, ...pkt(360 + 300, 0), r2, r1), 1, '300 m za krawędzią — uszkodzony');
  assert.equal(szkodaKlocka(k, ...pkt(0, 258 + 400), r2, r1), 1);
  assert.equal(szkodaKlocka(k, ...pkt(360 + r1 + 5, 0), r2, r1), 0, 'dalej niż zasięg szkód od płyty');
  assert.equal(szkodaKlocka(k, ...pkt(0, 258 + r1 + 5), r2, r1), 0);
  // małe klocki — reguła bez zmian (odległość środka − ½ promienia)
  const w = { rodzaj: 'wieza', x: 0, y: 0, obrot: 0, r: PROMIEN_RODZAJU.wieza };
  assert.equal(szkodaKlocka(w, r2 + w.r * 0.5 - 1, 0, r2, r1), 2);
  assert.equal(szkodaKlocka(w, r2 + w.r * 0.5 + 1, 0, r2, r1), 1);
  assert.equal(szkodaKlocka(w, r1 + w.r * 0.5 + 1, 0, r2, r1), 0);
});

test('zapas bez modeli kompleksów / zespołów: grupy 4–5 / 3–4 wież tej samej odmiany', () => {
  const m = rekord('neon');
  const a = ukladMiasta(m, cityTargets([m], R_PLANETY));
  const b = ukladMiasta(m, cityTargets([m], R_PLANETY), { kompleksy: false });
  assert.equal(b.liczby.kompleks, 0);
  assert.ok(b.liczby.wieza >= 4 * a.liczby.kompleks && b.liczby.wieza <= 5 * a.liczby.kompleks);
  const c = ukladMiasta(m, cityTargets([m], R_PLANETY), { zespoly: false });
  assert.equal(c.liczby.zespol, 0);
  assert.ok(c.liczby.wieza >= 3 * a.liczby.zespol && c.liczby.wieza <= 4 * a.liczby.zespol);
});

test('bez pojedynczych wież, gdy są modele kompleksów i zespołów; zespoły przy kapitolu', () => {
  for (const [styl, u] of wszystkie()) {
    assert.equal(u.liczby.wieza, 0, `${styl}: wież ${u.liczby.wieza}`);
    assert.ok(u.liczby.zespol >= 8, `${styl}: zespołów ${u.liczby.zespol}`);
    const kap = u.cele.find((c) => c.kind === 'kapitol');
    const przyKapitolu = u.pozycje.filter((p) => (p.rodzaj === 'zespol' || p.rodzaj === 'kompleks') && Math.hypot(p.x - kap.x, p.y - kap.y) < kap.r + 1500);
    assert.ok(przyKapitolu.length >= 3, `${styl}: zespołów i kompleksów przy kapitolu ${przyKapitolu.length}`);
  }
});

test('zespoły: stykające się na kracie 2 × 2 oczka (500 × 360 m), rzut poza celami i innymi klockami', () => {
  const [OU, OV] = OCZKO;
  const hu = RZUT_ZESPOLU.dl / 2, hv = RZUT_ZESPOLU.gl / 2;
  for (const [styl, u] of wszystkie()) {
    const [ux, uy] = u.siatka.u;
    const [sx, sy] = u.brzeg.s;
    const ze = u.pozycje.filter((p) => p.rodzaj === 'zespol');
    const wsp = (p) => [(p.x * ux + p.y * uy) / OU, (-p.x * uy + p.y * ux) / OV];
    for (const z of ze) {
      const [a, b] = wsp(z);
      // środek zespołu w rogu oczek (połówki), na kracie 2 × 2 swojej dzielnicy
      assert.ok(Math.abs(a - Math.round(a - 0.5) - 0.5) < 1e-3 && Math.abs(b - Math.round(b - 0.5) - 0.5) < 1e-3, `${styl}: zespół poza rogiem oczek`);
      for (const q of ze) {
        if (q === z || q.dzielnica !== z.dzielnica) continue;
        const [a2, b2] = wsp(q);
        const da = Math.round(a2 - a), db = Math.round(b2 - b);
        // zespoły, które się stykają (sąsiednie pola 2 × 2), stoją na wspólnej kracie 500 × 360 m
        if (Math.abs(da) <= 2 && Math.abs(db) <= 2) assert.ok(da % 2 === 0 && db % 2 === 0, `${styl}: stykające się zespoły dzielnicy ${z.dzielnica} poza wspólną kratą 500 × 360 (${da}, ${db})`);
      }
      const c = Math.cos(z.obrot), s = Math.sin(z.obrot);
      for (const t of u.cele) {
        const dx = t.x - z.x, dy = t.y - z.y;
        const lu = Math.abs(dx * c + dy * s), lv = Math.abs(-dx * s + dy * c);
        assert.ok(Math.hypot(Math.max(0, lu - hu), Math.max(0, lv - hv)) > t.r, `${styl}: zespół na polu celu ${t.kind}`);
      }
      for (const [e, f] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = z.x + c * hu * e - s * hv * f, y = z.y + s * hu * e + c * hv * f;
        assert.ok(x * sx + y * sy < u.brzeg.d - NABRZEZE.gl, `${styl}: róg zespołu w pasie brzegu`);
      }
      for (const p of u.pozycje) {
        if (p === z) continue;
        const dx = p.x - z.x, dy = p.y - z.y;
        const lu = Math.abs(dx * c + dy * s), lv = Math.abs(-dx * s + dy * c);
        assert.ok(lu > hu || lv > hv, `${styl}: ${p.rodzaj} w rzucie zespołu`);
      }
    }
  }
});

test('obwiednia wysokości: k w zakresie, kompleksy i zespoły niższe ku skrajom dzielnicy', () => {
  for (const [styl, u] of wszystkie()) {
    const wg = new Map(u.dzielnice.map((d) => [d.id, d]));
    const duze = new Map();
    for (const p of u.pozycje) {
      if (p.rodzaj === 'kompleks' || p.rodzaj === 'zespol') {
        assert.ok(p.k >= WYSOKOSC.min - 1e-6 && p.k <= WYSOKOSC.max + 1e-6, `${styl}: k ${p.k}`);
        if (!duze.has(p.dzielnica)) duze.set(p.dzielnica, []);
        duze.get(p.dzielnica).push(p);
      } else assert.equal(p.k, 1, `${styl}: ${p.rodzaj} z k ${p.k}`);
    }
    let par = 0;
    for (const [id, l] of duze) {
      const d = wg.get(id);
      const od = (p) => Math.hypot(p.x - d.x, p.y - d.y);
      for (const p of l) for (const q of l) {
        // wyraźnie bliżej środka (ponad pół promienia dzielnicy różnicy) → wyższy mimo rozrzutu z haszu
        if (od(q) - od(p) > 0.5 * d.rMax) { par++; assert.ok(p.k > q.k, `${styl}: dzielnica ${id} — bliżej środka k ${p.k}, dalej ${q.k}`); }
      }
    }
    assert.ok(par > 0, `${styl}: brak par do sprawdzenia obwiedni`);
    assert.ok(Math.min(...u.pozycje.filter((p) => p.rodzaj === 'kompleks').map((p) => p.k)) < 0.92, `${styl}: obwiednia płaska`);
  }
});

test('trafienie zespołu wg rzutu (wewnętrzna połowa płyty 235 × 168 m)', () => {
  const r2 = HIT_RADIUS_KM * 1000, r1 = r2 * HIT_DAMAGE_REACH;
  const z = { rodzaj: 'zespol', x: 0, y: 0, obrot: 0, r: PROMIEN_RODZAJU.zespol };
  assert.equal(szkodaKlocka(z, 0, 0, r2, r1), 2);
  assert.equal(szkodaKlocka(z, 117.5 + r2 - 1, 0, r2, r1), 2);
  assert.equal(szkodaKlocka(z, 117.5 + r2 + 1, 0, r2, r1), 1);
  assert.equal(szkodaKlocka(z, 235 + r1 + 1, 0, r2, r1), 0);
  assert.equal(szkodaKlocka(z, 0, 168 + r1 + 1, r2, r1), 0);
});

test('pas alei tylko w zabudowie: każde oczko alei ma zajętego sąsiada (klocek albo pole celu)', () => {
  const [OU, OV] = OCZKO;
  for (const [styl, u] of wszystkie()) {
    const [ux, uy] = u.siatka.u;
    const wsp = (x, y) => [(x * ux + y * uy) / OU, (-x * uy + y * ux) / OV];
    const zajete = new Set();
    for (const p of u.pozycje) {
      const [a, b] = wsp(p.x, p.y);
      if (p.rodzaj === 'kompleks' || p.rodzaj === 'arkologia') for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) zajete.add(`${Math.round(a) + i},${Math.round(b) + j}`);
      else if (p.rodzaj === 'zespol') for (let i = 0; i <= 1; i++) for (let j = 0; j <= 1; j++) zajete.add(`${Math.floor(a) + i},${Math.floor(b) + j}`);
      else zajete.add(`${Math.round(a)},${Math.round(b)}`);
    }
    assert.ok(u.aleje.length > 100, `${styl}: kwadów alei ${u.aleje.length}`);
    for (const [x, y] of u.aleje) {
      const [a, b] = wsp(x, y).map(Math.round);
      let ok = false;
      for (let i = -1; i <= 1 && !ok; i++) for (let j = -1; j <= 1 && !ok; j++) {
        if (!(i || j)) continue;
        if (zajete.has(`${a + i},${b + j}`)) ok = true;
        const [cx, cy] = [(a + i) * OU * ux - (b + j) * OV * uy, (a + i) * OU * uy + (b + j) * OV * ux];
        if (u.cele.some((c) => Math.hypot(cx - c.x, cy - c.y) < c.r + 0.5 * OU)) ok = true;
      }
      assert.ok(ok, `${styl}: kwad alei (${x}, ${y}) bez zajętego sąsiada`);
    }
  }
});

test('flaga umowy 1.2 tylko dla kompleksu / zespołu z polem wieze', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const kat = new URL('../dema/budynki-miasta/modele/', import.meta.url);
  const raport = (n) => JSON.parse(readFileSync(new URL(`${n}.json`, kat), 'utf8'));
  const wieze = { wieze: [{ nr: 1, x: 0, y: 0, h: 300, kat: 0 }] };
  assert.equal(flagaUmowy('kompleks', wieze), 1);
  assert.equal(flagaUmowy('zespol', wieze), 1);
  for (const r of ['wieza', 'kwartal', 'arkologia', 'nabrzeze']) assert.equal(flagaUmowy(r, wieze), 0, r);
  assert.equal(flagaUmowy('kompleks', {}), 0);
  assert.equal(flagaUmowy('kompleks', { wieze: [] }), 0);
  // pliki na dysku: osiedla 1.2 mają flagę, reszta nie
  for (const f of readdirSync(kat).filter((n) => n.endsWith('.json'))) {
    const n = f.slice(0, -5), r = raport(n);
    const rodzaj = n.split('-')[0];
    const oczekiwana = (rodzaj === 'kompleks' || rodzaj === 'zespol') && r.umowa === '1.2' ? 1 : 0;
    if (r.umowa === '1.2' || rodzaj !== 'kompleks') assert.equal(flagaUmowy(rodzaj, r), oczekiwana, n);
  }
});

test('próba ccg: zespoły (tryb 1) i kompleksy (tryb 2) jako siatki wież generatora w rzucie płyty', () => {
  const m = rekord('neon');
  const cele = cityTargets([m], R_PLANETY);
  const u0 = ukladMiasta(m, cele);
  const u1 = ukladMiasta(m, cele, { ccg: 1 });
  const u2 = ukladMiasta(m, cele, { ccg: 2 });
  assert.equal(u0.pozycje.filter((p) => p.rodzaj === 'ccg').length, 0, 'bez ccg — bez wież generatora');
  assert.equal(u1.liczby.zespol, 0);
  assert.equal(u1.liczby.kompleks, u0.liczby.kompleks);
  assert.equal(u1.liczby.ccg, 12 * u0.liczby.zespol);
  assert.equal(u2.liczby.kompleks, 0);
  assert.equal(u2.liczby.ccg, 12 * u0.liczby.zespol + 24 * u0.liczby.kompleks);
  assert.deepEqual(u1.pozycje.filter((p) => p.rodzaj !== 'ccg' && p.rodzaj !== 'zespol'), u0.pozycje.filter((p) => p.rodzaj !== 'zespol'));
  // każda wieża w rzucie płyty swojego zespołu (środek ± pół siatki), odmiana 1…5, obrót o wielokrotność 90°
  const ze = u0.pozycje.filter((p) => p.rodzaj === 'zespol');
  const [ku, kv] = CCG.zespol.krok;
  for (const w of u1.pozycje.filter((p) => p.rodzaj === 'ccg')) {
    assert.ok(w.odmiana >= 1 && w.odmiana <= CCG.odmian);
    const z = ze.find((q) => {
      const c = Math.cos(q.obrot), s = Math.sin(q.obrot), dx = w.x - q.x, dy = w.y - q.y;
      return Math.abs(dx * c + dy * s) <= 1.5 * ku + 1 && Math.abs(-dx * s + dy * c) <= kv + 1;
    });
    assert.ok(z, 'wieża poza płytą zespołu');
    const d = ((w.obrot - z.obrot) / (Math.PI / 2));
    assert.ok(Math.abs(d - Math.round(d)) < 1e-3, 'obrót wieży nie co 90°');
  }
  assert.ok(new Set(u1.pozycje.filter((p) => p.rodzaj === 'ccg').map((p) => p.odmiana)).size === CCG.odmian, 'wszystkie odmiany');
});
