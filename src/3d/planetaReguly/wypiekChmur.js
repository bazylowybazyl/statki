// Wypiek pokrywy globu w rozgrzewce. Pokrywa oddaje RGB w świetle liniowym,
// u = 0 na 180° W, v = 0 na południu. Barwę i krycie czytają glob oraz ekran M.
import { LinearMipmapLinearFilter, RepeatWrapping, StorageTexture } from 'three/webgpu';
import { Fn, instanceIndex, textureStore, uint, uvec2, vec2, vec4 } from 'three/tsl';

const W = 4096, H = W / 2;

export function wypiekChmur(nazwa, program, pokrywa) {
  const tekstura = new StorageTexture(W, H);
  tekstura.name = nazwa;
  tekstura.wrapS = RepeatWrapping;
  tekstura.minFilter = LinearMipmapLinearFilter;
  tekstura.generateMipmaps = true;
  tekstura.mipmapsAutoUpdate = false;
  const jadro = Fn(() => {
    const id = uvec2(instanceIndex.mod(uint(W)), instanceIndex.div(uint(W))).toVar();
    const uv = vec2(id).add(0.5).div(vec2(W, H)).toVar();
    textureStore(tekstura, id, vec4(pokrywa(uv), 1));
  })().compute(W * H, [256]).setName(program);

  const gotowe = new WeakSet();
  return { tekstura, warm(renderer) {
    if (gotowe.has(renderer)) return;
    renderer.compute(jadro);
    // Mipy też w rozgrzewce. W trybie automatycznym three tworzy je dopiero przy pierwszym odczycie.
    renderer.backend.generateMipmaps(tekstura);
    gotowe.add(renderer);
  } };
}
