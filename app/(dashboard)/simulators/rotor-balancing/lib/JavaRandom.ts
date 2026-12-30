// Faithful port of java.util.Random (48-bit LCG) as used by
// RigidRotor.RandomGenerator for initial unbalance generation and
// measurement noise: nextDouble() and nextGaussian() (polar method).
// BigInt() constructor form instead of BigInt literals: this repo's
// tsconfig targets ES5, which rejects literals. Values are identical.
const MULTIPLIER = BigInt("0x5deece66d");
const ADDEND = BigInt("0xb");
const MASK = (BigInt(1) << BigInt(48)) - BigInt(1);

let seedUniquifier = BigInt("8682522807148012");

export class JavaRandom {
  private seed: bigint;
  private nextNextGaussian: number | null = null;

  constructor(seed?: number) {
    if (seed === undefined) {
      // java.util.Random(): seedUniquifier() ^ System.nanoTime()
      seedUniquifier = (seedUniquifier * BigInt("1181783497276652981")) & ((BigInt(1) << BigInt(64)) - BigInt(1));
      const nano = BigInt(Math.floor(performance.now() * 1e6)) ^ BigInt(Date.now());
      this.seed = ((seedUniquifier ^ nano) ^ MULTIPLIER) & MASK;
    } else {
      this.seed = (BigInt(Math.trunc(seed)) ^ MULTIPLIER) & MASK;
    }
  }

  private next(bits: number): number {
    this.seed = (this.seed * MULTIPLIER + ADDEND) & MASK;
    return Number(this.seed >> BigInt(48 - bits));
  }

  // java.util.Random.nextDouble():
  // (((long) next(26) << 27) + next(27)) / (double) (1L << 53)
  nextDouble(): number {
    return (this.next(26) * 134217728.0 + this.next(27)) / 9007199254740992.0;
  }

  // java.util.Random.nextGaussian()
  nextGaussian(): number {
    if (this.nextNextGaussian !== null) {
      const value = this.nextNextGaussian;
      this.nextNextGaussian = null;
      return value;
    }
    let v1: number, v2: number, s: number;
    do {
      v1 = 2 * this.nextDouble() - 1;
      v2 = 2 * this.nextDouble() - 1;
      s = v1 * v1 + v2 * v2;
    } while (s >= 1 || s === 0);
    const multiplier = Math.sqrt((-2 * Math.log(s)) / s);
    this.nextNextGaussian = v2 * multiplier;
    return v1 * multiplier;
  }
}
