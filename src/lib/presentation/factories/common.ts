/**
 * Presentation Mode — Factory helpers
 *
 * RNG seedável (mulberry32), helpers de dados BR (nomes, telefones,
 * datas). Determinismo via `seed` opcional para fixtures reprodutíveis.
 *
 * @module lib/presentation/factories/common
 */

export function makeRng(seed?: number): () => number {
  let state = seed ?? Math.floor(Math.random() * 2 ** 32);
  return function rng() {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function intBetween(
  rng: () => number,
  min: number,
  max: number,
): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export const FIRST_NAMES_BR = [
  "Ana",
  "Bruno",
  "Carla",
  "Daniel",
  "Eduarda",
  "Felipe",
  "Gabriela",
  "Henrique",
  "Isabela",
  "João",
  "Karina",
  "Lucas",
  "Mariana",
  "Nelson",
  "Otávio",
  "Patrícia",
  "Rafael",
  "Sabrina",
  "Tiago",
  "Vanessa",
  "Wagner",
  "Yasmin",
  "Zélia",
  "Caio",
  "Letícia",
  "Murilo",
];

export const LAST_NAMES_BR = [
  "Silva",
  "Souza",
  "Santos",
  "Oliveira",
  "Costa",
  "Pereira",
  "Rodrigues",
  "Almeida",
  "Ferreira",
  "Lima",
  "Carvalho",
  "Gomes",
  "Martins",
  "Araújo",
  "Ribeiro",
  "Barbosa",
];

export function makeName(rng: () => number): string {
  return `${pick(rng, FIRST_NAMES_BR)} ${pick(rng, LAST_NAMES_BR)}`;
}

export function makeEmail(name: string, rng: () => number): string {
  const slug = name
    .toLowerCase()
    .normalize("NFD")
     
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, ".");
  const domains = ["empresa.com.br", "demo.ezcall.com.br", "exemplo.com"];
  return `${slug}@${pick(rng, domains)}`;
}

export function makePhoneBR(rng: () => number): string {
  const ddd = intBetween(rng, 11, 85);
  const part1 = intBetween(rng, 9000, 9999);
  const part2 = intBetween(rng, 1000, 9999);
  return `(${ddd}) ${part1}-${part2}`;
}

export function recentDate(rng: () => number, withinDays = 30): string {
  const ms = Date.now() - intBetween(rng, 0, withinDays * 86_400_000);
  return new Date(ms).toISOString();
}
