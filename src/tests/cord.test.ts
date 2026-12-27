import { describe, expect, it } from 'vitest';
import { clicks, stretch } from '../lib/cord';

describe('cordon du mode sombre', () => {
  it('résiste de plus en plus et ne remonte pas', () => {
    expect(stretch(-40)).toBe(0);
    expect(stretch(10)).toBeGreaterThan(9);
    expect(stretch(2000)).toBeLessThanOrEqual(96);
  });
  it('un petit geste ne bascule pas, un vrai coup oui', () => {
    expect(clicks(stretch(25))).toBe(false);
    expect(clicks(stretch(90))).toBe(true);
  });
});
