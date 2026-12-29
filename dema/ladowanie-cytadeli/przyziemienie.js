import { Vector2 } from 'three/webgpu';
import { float, texture } from 'three/tsl';
import { hdrBezpieczny } from '../../src/3d/tsl/postGry.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { utworzFale } from '../budowa-miasta/falaUderzeniowa.js';
import { efektyPrzyziemienia, LADOWANIE_MODELU } from '../budowa-miasta/ladowanieModelu.js';
import { resizeRenderTarget } from '../../src/3d/renderTargetResize.js';
import { utworzPodmuch } from './podmuch.js';

// Jak w budowie miasta, fala załamuje obraz gruntu, pyłu i poświaty.
// Demo ma do dyspozycji cel HDR, bloom i wyjście na ekran z Core3D.
// Od mapy aż po miasto kolor całej sceny jest liniowy i przechodzi przez
// ACES tylko raz, razem z blaskiem Słońca (`niebosklon.js`).
export function utworzPrzyziemienie(core, scena, kamera, model, silniki, ladowisko, p, niebosklon, promienie) {
  const { renderer, composerTarget: cel, bloomPass: bloom, _post: post } = core;
  const podmuch = utworzPodmuch(core, scena, p, model.dysze.hamulce, silniki.ziemia);
  const fala = utworzFale(), rozmiar = new Vector2(), hamowanie = {}, front = {};
  const scenaHDR = hdrBezpieczny(texture(cel.texture, fala.uvPostu, float(0)));
  const blask = texture(bloom.getTextureNode(), fala.uvPostu, float(0));
  post.outputNode = niebosklon.wyjscie(scenaHDR, blask.rgb, promienie.obraz);
  post.outputColorTransform = false;
  // Core3D rozgrzał już ten krok ze shaderem gry. Bez znaku three zostaje przy nim i nowe wyjście (blask Słońca, smugi, fala) nigdy się nie rysuje.
  post.needsUpdate = true;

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
    niebosklon.rozgrzej(renderer);
    promienie.rozgrzej(renderer);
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
    ladowisko.hdr.value = 1;
    const f = hamowanie.fala, podstawa = silniki.ziemia.position;
    if (f) fala.ustaw(renderer, kamera, podstawa.x, podstawa.y, f.r, f.szer, f.sila, podstawa.z);
    else fala.wylacz();
  }

  function rysuj() {
    renderer.setRenderTarget(cel);
    try { renderer.render(scena, kamera); }
    finally { renderer.setRenderTarget(null); }
    promienie.rysuj(renderer);
    bloom.render(renderer, niebosklon.obliczenia());
    post.render();
  }
  return { rozmiary, rozgrzej, ustaw, rysuj, hamowanie };
}
