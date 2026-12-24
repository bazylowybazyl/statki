// Kolejka do toru szybkiego ruchu (`src/okrety-szkielet/naped/kolejkaToru.js`): prawo przejazdu, czas czekania, ruch platform w wyrzutni.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { KLAPA_KOLEJKI, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { readFileSync } from 'node:fs';
import { KOLEJKA_TORU, POL_STATKU, PRAWO_PRZEJAZDU, STATKI_WOJSKOWE, prawoPrzejazdu, utworzKolejke } from '../src/okrety-szkielet/naped/kolejkaToru.js';

const M = wymiaryStoczni(undefined, 'C');
const trasa = (R = 6371000) => utworzTrase21(planOrbity21({ R, x: 1.2e8, y: 3e7 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M).orbita);
const DT = 1 / 60;
const idz = (K, s, co = null, od = 5000) => { for (let i = 0; i < Math.round(s / DT); i++) { K.krok(DT, od); co?.(i * DT); } };
const KLIENCI = { wrogi: { reputacja: -80 }, nieprzychylny: { reputacja: -30 }, neutralny: { reputacja: 0 }, zyczliwy: { reputacja: 20 }, sojusznik: { reputacja: 70 } };

test('połowy platform zgadzają się z zestawem modeli', () => {
  const Z = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url)));
  for (const [n, p] of Object.entries(POL_STATKU)) assert.ok(Math.abs(Z.czesci['platforma-' + n].polowa - p) < 1, n);
});

test('prawo przejazdu: wojskowy omija zwykły ruch od życzliwej reputacji, słaba reputacja czeka, wrogowi odmowa', () => {
  const P = (k, wojskowy) => prawoPrzejazdu({ ...KLIENCI[k], wojskowy });
  assert.equal(P('wrogi', true).wolno, false); assert.equal(P('wrogi', true).priorytet, false);
  for (const k of ['nieprzychylny', 'neutralny']) { assert.equal(P(k, true).priorytet, false); assert.equal(P(k, true).przed, P(k, false).przed); }
  for (const k of ['zyczliwy', 'sojusznik']) { assert.deepEqual([P(k, true).priorytet, P(k, true).przed], [true, 0]); assert.equal(P(k, false).priorytet, false); }
  const przed = ['nieprzychylny', 'neutralny', 'zyczliwy', 'sojusznik'].map((k) => P(k, false).przed);
  for (let i = 1; i < 4; i++) assert.ok(przed[i] < przed[i - 1], 'lepsza reputacja, krótsza kolejka: ' + przed);
  assert.equal(prawoPrzejazdu().przed, PRAWO_PRZEJAZDU.przed.neutral);
});

test('klapa w dnie: platforma ze statkiem przechodzi przez dno kanału tylko w jej otworze', () => {
  const T = trasa(), Z = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url))), q = KLAPA_KOLEJKI.przeslo * T.o.krok, w = {};
  for (const [rodzaj, pol] of [...Object.entries(POL_STATKU), ['atlas', 925]]) {
    const K = utworzKolejke(T, { pol: 925, pod: 0 }), gora = rodzaj === 'atlas' ? 0 : Math.max(-120, Z.statki[rodzaj].hi[2]), e = { s: q, pol, rodzaj: rodzaj === 'atlas' ? null : rodzaj };
    K.poza(e, w); assert.ok(w.z + pol * Math.abs(Math.sin(w.kat)) + gora < -2705, `${rodzaj} zaczyna pod dnem: ${w.z}`); let n = 0;
    for (; e.s < q + 5000; e.s += 5) { K.poza(e, w); const c = Math.cos(w.kat), k = Math.sin(w.kat); for (const x of [-pol, 0, pol]) for (const h of [gora, rodzaj === 'atlas' ? -448 : -249]) { const z = w.z + x * k + h * c, s = e.s + x * c - h * k - q; if (z > -2705 && z < -2631) { n++; assert.ok(s > KLAPA_KOLEJKI.od && s < KLAPA_KOLEJKI.do, `${rodzaj} w dnie w ${s.toFixed(0)} m`); } } }
    assert.ok(n > 5); assert.ok(w.z > -1000);
  }
});

test('zwykły ruch: platformy nadjeżdżają, stoją jedna za drugą i ruszają co odstęp, bez wjeżdżania w siebie', () => {
  const T = trasa(), K = utworzKolejke(T, { ziarno: 3 }), Q = KOLEJKA_TORU, starty = new Set();
  let maksV = 0, skok = 0; const byly = new Map();
  idz(K, 240, () => {
    const L = K.lista;
    for (let i = 0; i < L.length; i++) {
      const e = L[i], p = K.poza(e, {});
      if (e.faza === 'jedzie') starty.add(e.nr); else maksV = Math.max(maksV, Math.abs(e.v));
      if (i && L[i - 1].faza === 'dojazd') assert.ok(L[i - 1].s - L[i - 1].pol - (e.s + e.pol) > Q.luz * .5, `odstęp ${(L[i - 1].s - L[i - 1].pol - e.s - e.pol).toFixed(0)} m`);
      const b = byly.get(e.nr);
      if (b) { skok = Math.max(skok, Math.abs(e.s - b[0]) / DT - Math.max(Math.abs(e.v), Math.abs(b[2])) - 60, Math.abs(p.z - b[1]) / DT - 9000); }
      byly.set(e.nr, [e.s, p.z, e.v]);
      if (e.faza === 'dojazd' && e.naSzyne && Math.abs(e.s - e.cel) < 1) assert.ok(e.s + e.pol < T.sA && Math.abs(p.z + 199) < .5 && Math.abs(p.kat) < 1e-6, 'na szynie poziomo, przed Bramą');
    }
    assert.ok(L.filter((e) => e.faza === 'dojazd').length <= Q.stale + 1);
  });
  assert.ok(starty.size > 240 / Q.odstep - 6 && starty.size <= 240 / Q.odstep + 1, `startów ${starty.size}`);
  assert.ok(skok < 1, `skok ${skok}`); assert.ok(maksV <= Q.vDojazd + 1);
});

for (const [k, klient] of Object.entries(KLIENCI)) for (const wojskowy of [false, true]) {
  const P = prawoPrzejazdu({ ...klient, wojskowy });
  if (!P.wolno) continue;
  test(`zamówienie, ${k}${wojskowy ? ', okręt wojskowy' : ''}: kolejka maleje, platforma staje na miejscu, droga wolna w minutę`, () => {
    const T = trasa(); let najdluzej = 0;
    for (let proba = 0; proba < 14; proba++) {
      const K = utworzKolejke(T, { ziarno: 1 + proba * 5 });
      idz(K, .1 + proba * 2.9);
      const zapowiedz = K.zapowiedz(P), e = K.zamow(P);
      const start = K.miejsce(), eta = K.czasDoWolnej();
      assert.ok(start >= P.przed, 'przed graczem stoi tylu, ilu mówi reputacja'); assert.ok(start <= Math.max(P.przed, zapowiedz), `${start} zamiast ${zapowiedz}`);
      if (P.przed === 0) assert.ok(K.lista.every((q) => q.gracza || q.faza === 'jedzie' || q.ustepuje || STATKI_WOJSKOWE.includes(q.rodzaj) && q.naSzyne), 'zwykły ruch ustępuje');
      let t = 0, wolna = -1, gotowa = -1, bylo = start, blizej = 1e9;
      while (t < 120 && (wolna < 0 || gotowa < 0)) {
        K.krok(DT, 3000); t += DT;
        assert.ok(K.miejsce() <= bylo); bylo = K.miejsce();
        if (!e.czekaNaWjazd) for (const q of K.lista) if (q !== e && Math.abs(q.y) < 500 && q.faza === 'dojazd') blizej = Math.min(blizej, Math.abs(q.s - e.s) - q.pol - e.pol);
        if (wolna < 0 && K.wolna()) wolna = t;
        if (gotowa < 0 && K.gotowa()) gotowa = t;
      }
      assert.ok(blizej > 20, `platforma gracza mija inne z zapasem ${blizej.toFixed(0)} m`);
      assert.ok(Math.abs(wolna - eta) < 9, `zapowiedziane ${eta.toFixed(1)} s, wolne po ${wolna.toFixed(1)} s`);
      assert.ok(Math.abs(e.s - T.sStart) < 2.5); assert.ok(gotowa > 0 && gotowa < 55, `platforma po ${gotowa.toFixed(1)} s`);
      najdluzej = Math.max(najdluzej, wolna, gotowa);
      idz(K, 20); assert.ok(K.gotowa() && K.wolna() && K.lista.filter((q) => q.faza === 'dojazd' && !q.ustepuje).length === 1, 'droga zostaje wolna, dopóki gracz nie ruszy');
    }
    assert.ok(najdluzej <= PRAWO_PRZEJAZDU.najdluzej, `najdłużej ${najdluzej.toFixed(0)} s`);
  });
}

test('rezygnacja: kto ustąpił, wraca, pusta platforma odjeżdża z ruchem, a następne zamówienie działa', () => {
  const T = trasa(), K = utworzKolejke(T, { ziarno: 2 }), P = prawoPrzejazdu({ wojskowy: true, reputacja: 60 });
  idz(K, 1); const e = K.zamow(P); idz(K, 25); assert.ok(K.gotowa());
  assert.ok(K.lista.some((q) => q.ustepuje && Math.abs(q.y) > 700), 'platformy czekają z boku');
  K.zwolnij(); assert.equal(K.gracza(), null); assert.equal(e.pusta, true);
  let odjechala = false; idz(K, 90, () => { odjechala ||= e.faza === 'jedzie'; for (const a of K.lista) for (const b of K.lista) if (a !== b && a.faza === 'dojazd' && b.faza === 'dojazd' && Math.abs(a.y - b.y) < 300) assert.ok(Math.abs(a.s - b.s) > a.pol + b.pol - 1, 'nic nie wjeżdża w siebie'); });
  assert.ok(odjechala); assert.ok(K.lista.every((q) => !q.ustepuje && Math.abs(q.y) < 1e-6));
  K.zamow(P); idz(K, 30); assert.ok(K.gotowa());
  // rezygnacja w drodze i ponowne zamówienie: ta sama platforma
  const L = utworzKolejke(T, { ziarno: 4 }); idz(L, 1); const a = L.zamow(prawoPrzejazdu({ reputacja: 0 })); idz(L, 4); L.zwolnij(); idz(L, 1); assert.equal(L.zamow(prawoPrzejazdu({ reputacja: 0 })), a); assert.ok(!a.pusta && a.gracza);
});

test('losowe serie zamówień, rezygnacji i odjazdów ze zmianą reputacji: ruch nigdy nie staje, a widoczne platformy nie wjeżdżają w siebie', () => {
  const T = trasa(), D3 = 1 / 30, szer = (e) => (e.pol > 800 ? 436 : 172); let przejazdy = 0;
  for (let q = 0; q < 90; q++) {
    let r = q * 7919 + 13; const los = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; };
    const pol = q & 1 ? 925 : 282, K = utworzKolejke(T, { pol, pod: q & 1 ? 0 : -199, ziarno: 1 + q % 17 }); let t = 0, trwa = false, od = 0, start = 0, nast = los() * 20;
    while (t < 200) {
      K.krok(D3, 3000); t += D3;
      if (t > nast) {
        if (!trwa) { K.zamow(prawoPrzejazdu({ reputacja: [-30, 0, 25, 60][Math.floor(los() * 4)], wojskowy: los() < .5 })); trwa = true; od = t; nast = los() < .35 ? 1e9 : t + los() * 45; }
        else { K.zwolnij(); trwa = false; nast = t + los() * los() * 40; }
      }
      if (trwa && K.wolna() && K.gotowa()) {
        przejazdy++; K.ruszyla(); trwa = false; const st = { s: T.sStart, v: 0 };
        for (let i = 0; i < 900; i++) { T.krok(st, D3); K.krok(D3, st.s - T.sStart, st.s < T.sA + 170000 ? st.s - pol : Infinity); t += D3; }
        nast = t + los() * 20;
      }
      if (trwa) assert.ok(t - od < 90, `ziarno ${q}: ${(t - od).toFixed(0)} s bez wolnej drogi`);
      if (trwa || K.lista.some((e) => e.faza === 'jedzie')) start = t; else assert.ok(t - start < 60, `ziarno ${q}: nikt nie rusza od minuty`);
      const L = K.lista.filter((e) => e.faza === 'dojazd' && !e.czekaNaWjazd && e.s > T.sStart - 9000);
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], n = Math.min(a.pol + b.pol - Math.abs(a.s - b.s), szer(a) + szer(b) - Math.abs(a.y - b.y)); assert.ok(n < 60, `ziarno ${q}, ${t.toFixed(1)} s: ${a.nr} i ${b.nr} nachodzą na siebie o ${n.toFixed(0)} m`); }
    }
  }
  assert.ok(przejazdy > 120, `przejazdów ${przejazdy}`);
});

test('S w wyrzutni: kolejka stoi za platformą gracza i nie wjeżdża w nią, a rusza, gdy on odjedzie', () => {
  for (const pol of [282, 925]) {
    const T = trasa(), K = utworzKolejke(T, { pol, pod: pol > 800 ? 0 : -199 }); idz(K, 2); K.zamow(prawoPrzejazdu({ wojskowy: true, reputacja: 60 }));
    for (let i = 0; i < 60 * 60 && !(K.gotowa() && K.wolna()); i++) K.krok(DT, 3000);
    K.ruszyla(); const s = T.sStart + 780;
    for (let i = 0; i < 60 * 40; i++) { K.krok(DT, 780, s - pol); for (const e of K.lista) assert.ok(e.faza === 'dojazd' && (Math.abs(e.y) > 600 || Math.abs(e.s - s) > e.pol + pol + 20), `${e.rodzaj} ${(e.s - s).toFixed(0)} / ${e.y.toFixed(0)}`); }
    idz(K, 40, null, 9e4); assert.ok(K.lista.every((e) => !e.ustepuje) && K.lista.some((e) => e.faza === 'jedzie'));
  }
});

test('start na platformie: szyna pusta i droga wolna od razu; po odjeździe ruch wraca, daleko od stacji kolejki nie ma', () => {
  const T = trasa(), K = utworzKolejke(T, {});
  idz(K, 5); K.naMiejscu(); assert.ok(K.wolna() && K.gotowa()); idz(K, 10); assert.ok(K.gotowa() && K.lista.length === 1);
  K.ruszyla(); assert.equal(K.gracza(), null);
  let pierwszy = null; idz(K, 60, (t) => { if (pierwszy === null && K.lista.some((e) => e.faza === 'jedzie')) pierwszy = t; }, 20000);
  assert.ok(pierwszy > KOLEJKA_TORU.odstep, 'nikt nie rusza graczowi na ogon'); assert.ok(K.lista.length > 2);
  const jada = () => K.lista.filter((e) => e.faza === 'jedzie').length; for (let i = 0; i < 60 * 30; i++) K.krok(DT, 1e5, T.sA + 5e4); assert.equal(jada(), 0, 'gracz hamuje na torze: za nim nikt nie rusza'); idz(K, 9); assert.equal(jada(), 1);
  K.krok(DT, 5e5); assert.equal(K.lista.length, 0); K.krok(DT, 5e4); assert.equal(K.lista.length, KOLEJKA_TORU.stale);
});
