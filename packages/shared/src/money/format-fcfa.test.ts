import { describe, expect, it } from 'vitest';
import { formatAmount, formatFcfa, isValidAmount } from './format-fcfa';

const n = (s: string) => s.replace(/\u00A0/g, ' ');

describe('formatFcfa', () => {
  it('sépare les milliers par des espaces', () => {
    expect(n(formatFcfa(150000))).toBe('150 000 FCFA');
    expect(n(formatFcfa(1250000))).toBe('1 250 000 FCFA');
  });

  it('gère les petits montants, zéro et les négatifs', () => {
    expect(n(formatFcfa(500))).toBe('500 FCFA');
    expect(n(formatFcfa(0))).toBe('0 FCFA');
    expect(n(formatFcfa(-25000))).toBe('-25 000 FCFA');
  });

  it('refuse les montants décimaux', () => {
    expect(() => formatFcfa(1500.5)).toThrow(RangeError);
    expect(isValidAmount(1500.5)).toBe(false);
    expect(isValidAmount(Number.NaN)).toBe(false);
  });
});

describe('formatAmount', () => {
  it('formate sans l’unité', () => {
    expect(n(formatAmount(1250000))).toBe('1 250 000');
    expect(n(formatAmount(0))).toBe('0');
  });
});
