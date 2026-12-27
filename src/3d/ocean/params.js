// Port webgpu-ocean, src/sim/params.ts (Mike Smahin, MIT, public/licencje/webgpu-ocean.txt).
export const FFT_SIZE = 256, FFT_LOG2 = 8;
export const CASCADE_SIZES = [250, 37, 7.3];
export const CASCADES = CASCADE_SIZES.length;

// Wiatr [m/s], długość odcinka rozbiegu [m] i rozrzut kierunków z Calm,
// Breeze i Storm. Ostrość oraz próg piany dopasowane do skali kamery gry.
export const STANY_MORZA = {
  spokoj: { wiatr: 3.5, droga: 40000, rozrzut: 0.25, ostrosc: 0.7, prog: 0.4, zanik: 1.6 },
  fft: { wiatr: 9, droga: 120000, rozrzut: 0.2, ostrosc: 1.18, prog: 0.71, zanik: 1 },
  sztorm: { wiatr: 21, droga: 400000, rozrzut: 0.12, ostrosc: 1.25, prog: 0.77, zanik: 0.6 }
};

// Rozłączne przedziały liczb falowych. Kolejna siatka przejmuje fale
// od sześciu swoich okresów, gdy ma już dość próbek do rozkładu kierunków.
export function cascadeBands() {
  return CASCADE_SIZES.map((L, i) => [
    i === 0 ? 0 : 12 * Math.PI / L,
    i + 1 === CASCADES ? 1e9 : 12 * Math.PI / CASCADE_SIZES[i + 1]
  ]);
}
