// Kadr na kolei miasta A prawdziwą kamerą gry i na prawdziwej scenie fizyki: wezwanie zaraz po wlocie bramą, dokowanie, zjazd, tunel i oddanie sterów, a do tego rezygnacja w każdej
// fazie. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkt 7.4. Z HULLFALL_TESTY_DLUGIE=1 całe drogi czterech okrętów i oko wobec prawdziwych trójkątów ringu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { najdalejZaRufa, odlegloscStacji, utworzKadrPokladu } from '../src/gra/tor/kadrPokladu.js';
import { TUNEL_LADU } from '../src/game/tor21/profilToru.js';
import { stropSieci } from '../src/gra/tor/kadrToru.js';
import { DLUGI } from './helpers/dlugie.mjs';
import { dlugosc, kameraKolei } from './helpers/kameraKolei.mjs';
import { czescToru, otoczenie, ringZKoleja, siatkaPrzeszkod } from './helpers/skrajniaRingu21.mjs';

const ZIEMIA = ringZKoleja('Ziemia'), KLIENT = { wojskowy: 1, reputacja: 60 }, D = Math.PI / 180;
/** [°/s] najszybszy obrót kadru w poziomie i w pionie: tyle, co na moście powrotnym. */
const TEMPO = 24.5;
const WLOT = { s: -18000, y: 0, z: 0, psi: -90 * D, v: 150 };

/** Miary kadru na klatkach `L`: najszybszy obrót w poziomie i w pionie, największa zmiana tempa między klatkami, najszybsza zmiana odległości [ln/s]. */
function miary(L) {
  const w = { poziom: 0, pion: 0, szarpniecie: 0, odl: 0, gdzie: {} }; let p = null;
  const naj = (k, v, q) => { if (v > w[k]) { w[k] = v; w.gdzie[k] = `${q.t.toFixed(1)} s, ${q.faza}, km ${(q.okret.s / 1000).toFixed(1)}`; } };
  for (const q of L) { naj('poziom', q.wPoziomie, q); naj('pion', q.wPionie, q); if (p) { naj('szarpniecie', Math.max(Math.abs(q.wPoziomie - p.wPoziomie), Math.abs(q.wPionie - p.wPionie)), q); naj('odl', Math.abs(Math.log(q.odl / p.odl)) * 60, q); } p = q; }
  return w;
}
function spokojnie(L, co, { tempo = TEMPO, szarpniecie = 3.2 } = {}) {
  const m = miary(L); assert.ok(m.poziom < tempo + 1.5 && m.pion < tempo, `${co}: obrót ${m.poziom.toFixed(1)} i ${m.pion.toFixed(1)}°/s ${JSON.stringify(m.gdzie)}`); assert.ok(m.szarpniecie < szarpniecie, `${co}: szarpnięcie ${m.szarpniecie.toFixed(1)}°/s na klatkę ${m.gdzie.szarpniecie}`); assert.ok(m.odl < .75, `${co}: odległość ${(m.odl * 100).toFixed(0)}%/s ${m.gdzie.odl}`);
  for (const q of L) assert.ok(q.ekran[2] && Math.abs(q.ekran[0] - .5) < .02 && q.ekran[1] > .48 && q.ekran[1] < .66, `${co}: okręt w kadrze ${q.ekran} przy ${q.t.toFixed(1)} s`);
}

for (const okret of ['custos', 'atlas']) test(`${okret}: od wlotu bramą do odkrytego toru kadr idzie za rufą, na stacji patrzy znad kanału na okręt i halę, a zjazd widać cały`, () => {
  const G = kameraKolei(ZIEMIA, okret, WLOT), { S, T } = G, L = [], zapis = (q) => L.push(q);
  G.do(() => G.q.t > 2, 4, 'okręt w kanale'); assert.ok(S.rozkaz('zamow', { ...KLIENT, cel: 'PN' }).ok); G.do(() => S.tor.trzyma, 40, 'na platformie', zapis);
  // stacja: okręt duży w kadrze, oko nad kanałem, patrzy ku kosmosowi
  const q = G.q; assert.ok(q.szer > .18, `okręt zajmuje ${(q.szer * 100).toFixed(0)}% szerokości kadru`); assert.ok(Math.abs(q.odl - odlegloscStacji(dlugosc(okret))) < 40); assert.ok(q.bok < 2900 - .7 * q.odl && q.z > q.okret.z + .4 * q.odl, `oko na boku ${q.bok.toFixed(0)}, z ${q.z.toFixed(0)}`);
  G.do(() => G.q.faza === 'gotowy' && G.q.st.kolejka.droga, 30, 'droga wolna', zapis); S.rozkaz('jedz'); const s0 = S.tor.st.s0, dane = S.tor.st.dane, tJ = G.q.t; let zaRufa = 0, przyWykopie = null, portal = -1e9;
  G.do(() => T.odcinek(S.tor.s).id === 'ring', 40, 'odkryty tor', (w) => { zapis(w); if (!zaRufa && w.g < .02) zaRufa = w.t - tJ; if (przyWykopie === null && w.s > dane.wykop[0]) przyWykopie = Math.abs(w.bok - 2900); if (w.s > dane.portal[0] && w.s < dane.portal[1]) portal = Math.max(portal, w.nad); });
  assert.ok(zaRufa > 0 && zaRufa < 6.5, `kadr za rufą ${zaRufa.toFixed(1)} s po ruszeniu`); assert.ok(przyWykopie < 420, `oko nad wykopem ${przyWykopie.toFixed(0)} m od osi szyny`); assert.ok(portal > -1e9 && portal < 650, `w licu portalu oko ${portal.toFixed(0)} m nad osią`); assert.equal(s0, 10e8);
  spokojnie(L, okret);
  const wTunelu = L.filter((w) => w.st?.trzyma && w.s > dane.portal[1] + 3500 && w.s < T.sA); assert.ok(wTunelu.length > 300 && wTunelu.every((w) => w.nad < 615 && w.nad > (okret === 'custos' ? -330 : 80)), 'oko w skrajni tunelu'); assert.ok(Math.min(...L.filter((w) => w.st?.trzyma).map((w) => w.szer)) > .18, 'okręt czytelny przez cały zjazd');
});

test('rezygnacja: kadr wraca z okrętem nad kanał i oddaje się zwykłej kamerze bez skoku, w każdej fazie', () => {
  for (const [okret, faza, po] of [['custos', 'naprowadza', 13], ['atlas', 'opada', 3], ['custos', 'gotowy', 2]]) {
    const G = kameraKolei(ZIEMIA, okret, WLOT), { S } = G, L = [], zapis = (q) => L.push(q); G.do(() => G.q.t > 2, 4, 'ustala'); S.rozkaz('zamow', KLIENT); G.do(() => G.q.faza === faza, 50, faza, zapis); const t = G.q.t; G.do(() => G.q.t > t + po, po + 1, faza, zapis);
    assert.ok(S.rozkaz('rezygnuj').ok); G.do(() => !S.tor.zam && !S.tor.trzyma, 30, 'stery', zapis); const k = G.q.t; G.do(() => G.q.t > k + 5, 6, 'po rezygnacji', zapis); spokojnie(L, `${okret}, rezygnacja: ${faza}`);
    assert.equal(G.K.poklad.g, 0, 'kadr stacji zgasł'); assert.equal(G.K.lnP, 0); assert.ok(G.k.ring.sila === 1 && Math.abs(G.k.ring.kat - 68) < .5, 'zwykły kadr kanału');
  }
});

test('stacja: kamera czeka, aż budowla za okrętem przestanie zasłaniać; mały okręt ma miejsce od razu', () => {
  const P = (dl) => Object.assign(utworzKadrPokladu(dl), { bok: 2900, s: -14110, sciana: -15137 }), g = (dl, d, ruszyl = 0) => { const p = P(dl); p.s += ruszyl; return najdalejZaRufa(p, d); };
  assert.equal(g(160, 396), 0); assert.ok(g(1704, 2831) > .6 && g(1704, 2831) < 1, `Atlas ${g(1704, 2831)}`); let bylo = 1; for (let x = 0; x < 3200; x += 100) { const v = g(1704, 2831, x); assert.ok(v <= bylo); bylo = v; } assert.equal(bylo, 0, 'po ruszeniu droga za rufę jest wolna');
  assert.deepEqual([160, 444, 1700].map(odlegloscStacji), [500, 1400, 3700]);
});

test('Alt na stacji i w zjeździe nie skacze kadrem, a F9 w trakcie dokowania kasuje kadr stacji', () => {
  const G = kameraKolei(ZIEMIA, 'custos', WLOT), { S } = G; G.do(() => G.q.t > 2, 4, 'ustala'); S.rozkaz('zamow', KLIENT); G.do(() => G.q.faza === 'opada', 40, 'zejście'); let p = G.q; G.przelacz('wolna'); let q = G.klatka();
  const rozni = (a, b) => Math.hypot(...a.przod.map((v, i) => v - b.przod[i])); assert.ok(rozni(p, q) < .02 && Math.abs(q.odl / p.odl - 1) < .02, 'wolna kamera zaczyna z tego samego miejsca'); for (let i = 0; i < 30; i++) G.klatka(); G.przelacz('zablokowana'); for (let i = 0; i < 45; i++) q = G.klatka(); assert.ok(rozni(p, q) < .05 && q.g > .98, 'powrót do kadru stacji');
  G.S.ustaw(60000, 0, 0, 0, 0); S.sc.tor && S.rozkaz('rezygnuj'); q = G.klatka(); assert.equal(q.g, 0, 'przestawiony okręt nie ciągnie kadru stacji');
});

test('prześwit: na każdym odcinku schodzi, zanim oko dojedzie do portalu, i nigdzie nie skacze', () => {
  const { T } = ZIEMIA; for (const q of T.siec.odcinki) { let p = null; for (let u = q.stacja ? q.dane.od : 0; u < q.dl; u += 50) { const v = stropSieci(T, q, u, 2831); assert.ok(p === null || Math.abs(v - p) < 25, `${q.id} ${u}`); p = v; if (q.stacja && u - 2831 > q.dane.portal[0] - 300 && u - 2831 < q.dane.portal[1]) assert.ok(v < 480); if (q.lad) { if (q.wTunelu(u)) assert.ok(v + 165 + 200 < TUNEL_LADU.strop, `${q.id} ${u}: ${v}`); }      // rura pod górami i miastami lądu jest dużo wyższa niż tunel portu: oko z zapasem na bliską płaszczyznę mija jej strop o ponad 200 m
      else if (q.wTunelu(u) && q.wTunelu(u - 2831) && !(q.stacja && u - 2831 < q.dane.portal[1])) assert.ok(v <= 576, `${q.id} ${u}: ${v}`); } }
});

/** Trójkąty ringu od km `od` do `dok`, razem z wykopem i portalem PORTU → (q) → czego dotyka oko z zapasem 15 m albo co stoi między nim a okrętem. */
async function przeszkody(od, dok) {
  const K = ZIEMIA.o.krok, L = await otoczenie(ZIEMIA, Math.floor(od / K) - 1, Math.ceil(dok / K) + 1, { tor: true }), daj = async (id, s) => { const m = await czescToru(id), t = new Float64Array(m.length); for (let i = 0; i < m.length; i += 3) { t[i] = m[i] + s; t[i + 1] = m[i + 1] + 2900; t[i + 2] = m[i + 2]; } L.push({ nazwa: id, t }); };
  const d = ZIEMIA.T.siec.stacje[0].dane; await daj('wykop-stromy', (d.wykop[0] + d.wykop[1]) / 2); await daj('portal-stromy', (d.portal[0] + d.portal[1]) / 2);
  const S = siatkaPrzeszkod(L, { od, dok, b0: -5000, b1: 6000, z0: -4400 }), oko = { x0: -1, x1: 1, pol: 1, z0: -1, z1: 1, dlg: 1 }, belka = { x0: -20, x1: 20, pol: 6, z0: -6, z1: 6, dlg: 20 };
  return (q) => { if (q.s < od + 500 || q.s > dok - 500 || Math.abs(q.bok) > 5500) return ''; const w = S.dotyka(oko, { s: q.s, y: q.bok, z: q.z, psi: 0 }, 15); if (w) return 'oko w: ' + w;
    const ds = q.okret.s - q.s, db = q.okret.bok - q.bok, dz = q.okret.z - q.z, dl = Math.hypot(ds, db, dz), n = Math.ceil(dl / 36), psi = Math.atan2(db, ds); for (let j = 1; j < n && dl * (1 - j / n) > 300; j++) { const f = j / n, z = S.dotyka(belka, { s: q.s + ds * f, y: q.bok + db * f, z: q.z + dz * f, psi }, 0); if (z) return 'okręt zasłania ' + z; } return ''; };
}
for (const okret of ['custos', 'jacht-tn', 'atlas', 'supercapital-tn']) test(`${okret}: z PORTU dookoła i z powrotem do kanału, oko nigdzie nie wchodzi w ring i nic nie zasłania okrętu`, DLUGI, async () => {
  const co = await przeszkody(-28000, 60000), G = kameraKolei(ZIEMIA, okret, WLOT), { S } = G, L = []; let nr = 0; const zapis = (q) => { L.push(q); if (nr++ % 6 === 0) { const w = co(q); assert.equal(w, '', `${okret}, ${q.t.toFixed(1)} s, km ${(q.okret.s / 1000).toFixed(2)}: ${w}`); } };
  G.do(() => G.q.t > 2, 4, 'ustala'); S.rozkaz('zamow', { ...KLIENT, cel: 'dookola' }); G.do(() => S.tor.trzyma, 40, 'na platformie', zapis); G.do(() => G.q.faza === 'gotowy' && G.q.st.kolejka.droga, 60, 'droga wolna', zapis); S.rozkaz('jedz'); const t = G.q.t; G.do(() => !S.tor.trzyma, 130, 'puszczenie w kanale', zapis); const czas = G.q.t - t; assert.ok(czas > 94 && czas < 101, `dookoła ${czas.toFixed(1)} s`);
  const k = G.q.t; G.do(() => G.q.t > k + 32, 34, 'lot do R01', zapis); // obwód i most kładą się na burtę, a ich kadr ma własny test (`tor21Kamera`)
  const most = (q) => q.st?.s > .5e8 && q.st.s < 1.5e8 || q.st?.s > 3.5e8 && q.st.s < 4e8 + 7e4; spokojnie(L.filter((q) => !most(q)), okret); spokojnie(L.filter((q) => q.st?.s > 3.5e8 && q.st.s < 4e8 + 7e4), `${okret}, most`, { szarpniecie: 7 }); assert.ok(G.q.okret.s < 18000 && G.K.waga < .65 && G.k.ring.sila === 1, 'kadr toru gaśnie w drodze do R01');
});
for (const [skad, poza] of Object.entries({ M2: { s: 112000, y: 0, z: 0, psi: 0, v: 0 }, 'M5, tyłem': { s: 224000, y: 0, z: 0, psi: Math.PI, v: 0 } })) test(`wezwanie z ${skad}: kadr tak samo spokojny`, DLUGI, () => {
  const G = kameraKolei(ZIEMIA, 'custos', poza), { S } = G, L = [], zapis = (q) => L.push(q); G.do(() => G.q.t > 2, 4, 'ustala'); assert.ok(S.rozkaz('zamow', KLIENT).ok); G.do(() => S.tor.trzyma, 40, 'na platformie', zapis); G.do(() => G.q.faza === 'gotowy' && G.q.st.kolejka.droga, 60, 'droga', zapis); S.rozkaz('jedz'); G.do(() => G.S.T.odcinek(S.tor.s).id === 'ring', 60, 'odkryty tor', zapis); spokojnie(L, skad);
});
