// Distância entre duas cores como nas tabelas do Design System ("Paleta de gráficos"): OKLab ×100, com a
// simulação de daltonismo de Machado, Oliveira e Fernandes (2009), severidade 1.

type Triple = readonly [number, number, number];
type Matrix = readonly [Triple, Triple, Triple];

const COLOR_BLINDNESS: Readonly<Record<'protanopia' | 'deuteranopia', Matrix>> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};
const TO_CONES: Matrix = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
const TO_OKLAB: Matrix = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];

function mapTriple([first, second, third]: Triple, change: (value: number) => number): Triple {
  return [change(first), change(second), change(third)];
}

function multiply(matrix: Matrix, [first, second, third]: Triple): Triple {
  const apply = (row: Triple) => row[0] * first + row[1] * second + row[2] * third;
  return [apply(matrix[0]), apply(matrix[1]), apply(matrix[2])];
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearRgbOf(hexColor: string): Triple {
  const channelAt = (start: number) =>
    toLinear(Number.parseInt(hexColor.slice(start, start + 2), 16) / 255);
  return [channelAt(1), channelAt(3), channelAt(5)];
}

function clamp(channel: number): number {
  return Math.min(1, Math.max(0, channel));
}

function distance(first: Triple, second: Triple): number {
  const [from, to] = [first, second].map((rgb) =>
    multiply(TO_OKLAB, mapTriple(multiply(TO_CONES, rgb), Math.cbrt)),
  );
  if (!from || !to) throw new Error('Faltou uma cor para comparar');
  return 100 * Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
}

/** Para quem enxerga todas as cores. */
export function normalVisionDistance(firstHex: string, secondHex: string): number {
  return distance(linearRgbOf(firstHex), linearRgbOf(secondHex));
}

/** A menor distância entre a protanopia e a deuteranopia. */
export function colorBlindDistance(firstHex: string, secondHex: string): number {
  const distances = Object.values(COLOR_BLINDNESS).map((matrix) => {
    const simulate = (hex: string) => mapTriple(multiply(matrix, linearRgbOf(hex)), clamp);
    return distance(simulate(firstHex), simulate(secondHex));
  });
  return Math.min(...distances);
}
