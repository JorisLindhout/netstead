// Engine math is not portable. V8 compiles its pow, exp, sin, cos and atan2
// routines separately for each CPU architecture, and their last bit differs
// between arm64 and x64. Everything here is built from + - * / and rounding,
// which IEEE 754 defines exactly, so every machine runs the same simulation.

// pi/2 and ln 2 split so that multiplying the leading part by a whole number is exact.
const HALF_PI_HEAD = 1.5707963267341256;
const HALF_PI_TAIL = 6.077100506506192e-11;
const LN2_HEAD = 0.6931471803691238;
const LN2_TAIL = 1.9082149292705877e-10;
const TAN_PI_8 = 0.4142135623730951;

/** Sine for |r| <= pi/4. */
function sinSeries(r: number): number {
  const z = r * r;
  let term = r;
  let sum = r;
  for (let n = 1; n <= 8; n++) {
    term *= -z / (2 * n * (2 * n + 1));
    sum += term;
  }
  return sum;
}

/** Cosine for |r| <= pi/4. */
function cosSeries(r: number): number {
  const z = r * r;
  let term = 1;
  let sum = 1;
  for (let n = 1; n <= 9; n++) {
    term *= -z / ((2 * n - 1) * (2 * n));
    sum += term;
  }
  return sum;
}

function wave(x: number, shift: number): number {
  const k = Math.round(x * 0.6366197723675814);
  const r = x - k * HALF_PI_HEAD - k * HALF_PI_TAIL;
  const quadrant = (((k + shift) % 4) + 4) % 4;
  if (quadrant === 0) return sinSeries(r);
  if (quadrant === 1) return cosSeries(r);
  if (quadrant === 2) return -sinSeries(r);
  return -cosSeries(r);
}

export function sin(x: number): number {
  return wave(x, 0);
}

export function cos(x: number): number {
  return wave(x, 1);
}

/** Arctangent for 0 <= t <= 1. */
function atanUnit(t: number): number {
  let base = 0;
  if (t > TAN_PI_8) {
    base = Math.PI / 4;
    t = (t - 1) / (t + 1);
  }
  const z = t * t;
  let sum = 1 / 43;
  for (let n = 20; n >= 0; n--) sum = 1 / (2 * n + 1) - z * sum;
  return base + t * sum;
}

export function atan2(y: number, x: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  let angle = 0;
  if (ay <= ax) angle = ax === 0 ? 0 : atanUnit(ay / ax);
  else angle = Math.PI / 2 - atanUnit(ax / ay);
  if (x < 0 || Object.is(x, -0)) angle = Math.PI - angle;
  return y < 0 || Object.is(y, -0) ? -angle : angle;
}

export function exp(x: number): number {
  if (x !== x) return x;
  if (x > 709.78) return Infinity;
  if (x < -745.2) return 0;
  const k = Math.round(x * 1.4426950408889634);
  const r = x - k * LN2_HEAD - k * LN2_TAIL;
  let term = 1;
  let sum = 1;
  for (let n = 1; n <= 14; n++) {
    term *= r / n;
    sum += term;
  }
  const step = k < 0 ? 0.5 : 2;
  for (let i = Math.abs(k); i > 0; i--) sum *= step;
  return sum;
}

/** x raised to a non-negative whole power. */
export function power(x: number, whole: number): number {
  let result = 1;
  for (let i = whole; i > 0; i--) result *= x;
  return result;
}
