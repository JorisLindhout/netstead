export function countWord(n: number) {
  return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
}
export function multiply(n: number) {
  return n === 2 ? 'double' : 'multiply by ' + n;
}
