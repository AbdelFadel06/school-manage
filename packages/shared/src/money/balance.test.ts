import { describe, expect, it } from 'vitest';
import { allocatePayment, computeStudentBalance, type DueInstallment } from './balance';

const installments: DueInstallment[] = [
  { id: 't2', amount: 50_000, dueDate: '2027-01-15' },
  { id: 'insc', amount: 25_000, dueDate: '2026-10-01' },
  { id: 't1', amount: 50_000, dueDate: '2026-11-15' },
];

describe('répartition des paiements', () => {
  it('solde les tranches dans l’ordre des échéances', () => {
    const r = allocatePayment(installments, new Map(), 60_000);
    expect(r).toEqual({
      allocations: [
        { installmentId: 'insc', amount: 25_000 },
        { installmentId: 't1', amount: 35_000 },
      ],
      remainder: 0,
    });
  });

  it('tient compte de ce qui est déjà payé et renvoie le surplus', () => {
    const r = allocatePayment(
      installments,
      new Map([
        ['insc', 25_000],
        ['t1', 35_000],
      ]),
      70_000,
    );
    expect(r).toEqual({
      allocations: [
        { installmentId: 't1', amount: 15_000 },
        { installmentId: 't2', amount: 50_000 },
      ],
      remainder: 5_000,
    });
  });

  it('refuse les montants décimaux ou négatifs', () => {
    expect(() => allocatePayment(installments, new Map(), 100.5)).toThrow(RangeError);
    expect(() => allocatePayment(installments, new Map(), -1)).toThrow(RangeError);
  });
});

describe('situation de l’élève', () => {
  it('calcule le reste et les impayés échus', () => {
    expect(computeStudentBalance(installments, 30_000, '2026-12-01')).toEqual({
      totalDue: 125_000,
      totalPaid: 30_000,
      balance: 95_000,
      overdue: 45_000, // insc + t1 échues = 75 000 - 30 000
      credit: 0,
      status: 'partial',
    });
  });

  it('distingue payé, partiel et impayé', () => {
    expect(computeStudentBalance(installments, 125_000, '2027-06-01').status).toBe('paid');
    expect(computeStudentBalance(installments, 0, '2027-06-01').status).toBe('unpaid');
    expect(computeStudentBalance(installments, 130_000, '2027-06-01').credit).toBe(5_000);
  });
});
