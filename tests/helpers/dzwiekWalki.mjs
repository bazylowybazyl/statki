import assert from 'node:assert/strict';
import { ID_BRONI, ZD_STRZAL, ZD_TRAF, ZD_TARCZA } from '../../src/okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../src/okrety-szkielet/walka/bronie.js';

const parametr = () => ({
  value: 1, cancelScheduledValues() {}, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }
});
function polacz(d) { this.wyjscie = d; return d; }
export async function scenaAudio(utworz, pliki) {
  const zrodla = [], glosy = [];
  const audio = {
    currentTime: 0, state: 'running', destination: {},
    createWaveShaper() { return { connect: polacz }; },
    createGain() { return { gain: parametr(), connect: polacz }; },
    createStereoPanner() {
      const v = { pan: parametr(), connect: polacz };
      glosy.push(v);
      return v;
    },
    createBufferSource() {
      return { playbackRate: parametr(), connect: polacz, stop(t) { this.koniec = t; },
        start(t, od) { this.od = od; zrodla.push(this); } };
    },
    decodeAudioData(id) { return { id, duration: id === 'gungnirLadowanie' ? 4 : 1.2 }; }
  };
  const doc = { hidden: false, addEventListener(_, fn) { this.zmiana = fn; } };
  const okno = { document: doc, fetch: url => ({ ok: true, arrayBuffer: () => url.split('/').pop().split('.')[0] }) };
  const cam = { position: { x: 7e6, y: -3e6, z: 300 }, prawo: [1,0,0] };
  const fiz = { walka: {}, napedStan: {}, wnetrznosci: {}, superbronie: {} };
  const ctx = { fiz, S: {}, u: { X: 7e6, Y: -3e6 }, kam: { cam }, kontekstAudio: () => audio,
    przelaczniki: { dodaj(w) { this.w = w; return w.domyslna; } } };
  const m = utworz(ctx, okno);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(m.stat.wczytano, pliki.length);
  const krok = (zd = null, dt = .1) => {
    fiz.walka.zd = zd;
    audio.currentTime += dt;
    m.poKroku();
    m.klatka(cam, 0);
  };
  return { m, krok, ctx, doc, cam, fiz, audio, zrodla, glosy };
}

export function pakiet(id, strzaly = 1, trafienia = 0, tarcze = 0, rodzaj = RODZAJ.POCISK) {
  const bi = ID_BRONI.indexOf(id);
  const S = new Float64Array(strzaly*ZD_STRZAL), T = new Float64Array(trafienia*ZD_TRAF), Z = new Float64Array(tarcze*ZD_TARCZA);
  for (let o = 0; o < S.length; o += ZD_STRZAL) { S[o] = -270 + o/10; S[o+9] = bi; }
  for (let o = 0; o < T.length; o += ZD_TRAF) { T[o] = 270; T[o+9] = bi; T[o+10] = 11; T[o+12] = rodzaj; }
  for (let o = 0; o < Z.length; o += ZD_TARCZA) { Z[o+9] = rodzaj; Z[o+10] = bi; Z[o+11] = 270; Z[o+14] = .25; }
  return { strzaly: S, trafienia: T, tarcze: Z, nStrzalow: strzaly, nTrafien: trafienia, nTarcz: tarcze };
}
