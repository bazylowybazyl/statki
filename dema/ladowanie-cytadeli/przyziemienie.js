import { Vector2 } from 'three/webgpu';
import { float, max, texture, vec3, vec4 } from 'three/tsl';
import { hdrBezpieczny } from '../../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { utworzFale } from '../budowa-miasta/falaUderzeniowa.js';
import { efektyPrzyziemienia, LADOWANIE_MODELU } from '../budowa-miasta/ladowanieModelu.js';
import { smooth } from '../planeta-seamless/pole.js';

// Jak w budowie miasta, fala załamuje obraz gruntu, pyłu i poświaty.
// Demo ma do dyspozycji cel HDR, bloom i wyjście na ekran z Core3D.
// Orbita, plazma i lot wysoko nad gruntem zachowują bezpośredni rysunek.
export function utworzPrzyziemienie(core, scena, kamera, model, silniki, ladowisko) {
  const { renderer, composerTarget: cel, bloomPass: bloom, _post: post } = core;
  const fala = utworzFale(), rozmiar = new Vector2(), hamowanie = {}, front = {};
  const scenaHDR = hdrBezpieczny(texture(cel.texture, fala.uvPostu, float(0)));
  const blask = texture(bloom.getTextureNode(), fala.uvPostu, float(0));
  const lin = max(scenaHDR.rgb.add(blask.rgb), vec3(0));
  post.outputNode = vec4(linearDoSrgb(acesGry(lin)), 1);
  post.outputColorTransform = false;
  const mocBloomu = bloom.strength.value;

  function rozmiary() {
    renderer.getDrawingBufferSize(rozmiar);
    cel.setSize(rozmiar.x, rozmiar.y);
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

  function ustaw(s, czas) {
    efektyPrzyziemienia(s.h, s.odZaplonu, s.tp, LADOWANIE_MODELU, hamowanie, front);
    if (s.odZaplonu < 0) hamowanie.ham = s.ham; // wcześniejsze impulsy hamowania
    hamowanie.czas = czas;
    hamowanie.wys = s.h;
    hamowanie.nap = s.nap;
    model.U.uSilniki.value = Math.min(1.2, hamowanie.ham);
    silniki.klatka(hamowanie);
    ladowisko.spalenie.value = hamowanie.spalenie;
    const waga = smooth(-2, -0.5, s.odZaplonu) * (1 - smooth(2.4, 4.1, s.tp));
    ladowisko.hdr.value = waga > 0 ? 1 : 0;
    bloom.strength.value = waga * mocBloomu;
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
