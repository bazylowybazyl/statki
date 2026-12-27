import { Vector2 } from 'three/webgpu';
import { float, max, texture, vec3, vec4 } from 'three/tsl';
import { hdrBezpieczny } from '../../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { utworzFale } from '../budowa-miasta/falaUderzeniowa.js';
import { efektyPrzyziemienia, LADOWANIE_MODELU } from '../budowa-miasta/ladowanieModelu.js';
import { resizeRenderTarget } from '../../src/3d/renderTargetResize.js';
import { utworzPodmuch } from './podmuch.js';

// Jak w budowie miasta, fala załamuje obraz gruntu, pyłu i poświaty.
// Demo ma do dyspozycji cel HDR, bloom i wyjście na ekran z Core3D.
// Bezpośrednio na ekran trafia tylko mapa. Od podglądu aż po postój
// kolor całej sceny jest liniowy i przechodzi przez ACES tylko raz.
export function utworzPrzyziemienie(core, scena, kamera, model, silniki, ladowisko, p) {
  const { renderer, composerTarget: cel, bloomPass: bloom, _post: post } = core;
  const podmuch = utworzPodmuch(core, scena, p, model.dysze.hamulce, silniki.ziemia);
  const fala = utworzFale(), rozmiar = new Vector2(), hamowanie = {}, front = {};
  const scenaHDR = hdrBezpieczny(texture(cel.texture, fala.uvPostu, float(0)));
  const blask = texture(bloom.getTextureNode(), fala.uvPostu, float(0));
  const lin = max(scenaHDR.rgb.add(blask.rgb), vec3(0));
  post.outputNode = vec4(linearDoSrgb(acesGry(lin)), 1);
  post.outputColorTransform = false;

  function rozmiary() {
    renderer.getDrawingBufferSize(rozmiar);
    resizeRenderTarget(cel, rozmiar.x, rozmiar.y, renderer);
  }
  async function rozgrzej() {
    rozmiary();
    renderer.setRenderTarget(cel);
    try {
      await compileAsyncNaCelu(renderer, scena, kamera);
    } finally { renderer.setRenderTarget(null); }
    // Pierwsze wykonanie kerneli i wyjścia przed zdjęciem ekranu ładowania.
    bloom.render(renderer);
    post.render();
  }

  function ustaw(s, czas, lot, slonce) {
    efektyPrzyziemienia(s.h, s.odZaplonu, s.tp, LADOWANIE_MODELU, hamowanie, front);
    if (s.odZaplonu < 0) hamowanie.ham = s.ham; // wcześniejsze impulsy hamowania
    hamowanie.czas = czas;
    hamowanie.wys = s.h;
    hamowanie.nap = s.nap;
    model.U.uSilniki.value = Math.min(1.2, hamowanie.ham);
    silniki.klatka(hamowanie);
    podmuch(s, lot, slonce);
    ladowisko.spalenie.value = hamowanie.spalenie;
    ladowisko.hdr.value = Number(!s.mapa);
    const f = hamowanie.fala, podstawa = silniki.ziemia.position;
    if (f) fala.ustaw(renderer, kamera, podstawa.x, podstawa.y, f.r, f.szer, f.sila, podstawa.z);
    else fala.wylacz();
  }

  function rysuj() {
    if (!ladowisko.hdr.value) { renderer.render(scena, kamera); return; }
    renderer.setRenderTarget(cel);
    try { renderer.render(scena, kamera); }
    finally { renderer.setRenderTarget(null); }
    bloom.render(renderer);
    post.render();
  }
  return { rozmiary, rozgrzej, ustaw, rysuj, hamowanie };
}
