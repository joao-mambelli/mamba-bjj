/**
 * Fictitious but valid CPFs for tests and the emulator seed (valid check digits, generated from a counter).
 * Never put a real CPF in this repository.
 */
export function fakeCpf(n) {
  const base = String(100000000 + n * 7919).slice(-9).split('').map(Number);
  const digit = (ds) => {
    const len = ds.length;
    const sum = ds.reduce((s, d, i) => s + d * (len + 1 - i), 0);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = digit(base);
  const d2 = digit([...base, d1]);
  return [...base, d1, d2].join('');
}
