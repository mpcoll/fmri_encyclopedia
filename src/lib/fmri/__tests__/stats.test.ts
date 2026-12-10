import { describe, expect, it } from 'vitest';
import { normCdf, tCdf, tQuantile, tTestPower } from '../stats';

describe('stats', () => {
  it('normal and t distributions match tabulated values', () => {
    expect(normCdf(1.959964)).toBeCloseTo(0.975, 5);
    expect(tQuantile(0.975, 10)).toBeCloseTo(2.228139, 4);
    expect(tQuantile(0.975, 29)).toBeCloseTo(2.045230, 4);
    expect(tQuantile(0.9995, 20)).toBeCloseTo(3.849516, 3);
    expect(tCdf(0, 5)).toBeCloseTo(0.5, 10);
  });
  it('power matches exact noncentral-t values (scipy) within 0.01', () => {
    // scipy: 1 - nct.cdf(t.ppf(.975, 29), 29, 0.5*sqrt(30)) + nct.cdf(-t.ppf(.975,29), 29, 0.5*sqrt(30)) = 0.7539
    expect(tTestPower(0.5 * Math.sqrt(30), 29)).toBeCloseTo(0.7539, 2);
    // d = 0.8, n = 15: 0.8213
    expect(tTestPower(0.8 * Math.sqrt(15), 14)).toBeCloseTo(0.8213, 2);
    expect(tTestPower(0, 20)).toBeCloseTo(0.05, 2);
  });
});
