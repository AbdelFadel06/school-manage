import { isValidAmount } from './format-fcfa';

/** Tranche de frais due par un élève (inscription, 1re tranche, APE…). Montants entiers FCFA. */
export interface DueInstallment {
  id: string;
  amount: number;
  dueDate: string; // AAAA-MM-JJ
}

export interface Allocation {
  installmentId: string;
  amount: number;
}

export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface StudentBalance {
  totalDue: number;
  totalPaid: number;
  balance: number; // reste à payer (≥ 0)
  overdue: number; // reste à payer sur les tranches déjà échues
  credit: number; // trop-perçu éventuel
  status: PaymentStatus;
}

function assertAmount(amount: number): void {
  if (!isValidAmount(amount) || amount < 0) {
    throw new RangeError(`Montant invalide : ${amount} (entier FCFA positif attendu)`);
  }
}

/**
 * Répartit un paiement sur les tranches, de la plus ancienne échéance à la plus récente.
 * `alreadyPaid` : montant déjà réglé par tranche. Le surplus éventuel est renvoyé dans `remainder`.
 */
export function allocatePayment(
  installments: ReadonlyArray<DueInstallment>,
  alreadyPaid: ReadonlyMap<string, number>,
  amount: number,
): { allocations: Allocation[]; remainder: number } {
  assertAmount(amount);
  const ordered = [...installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const allocations: Allocation[] = [];
  let remaining = amount;

  for (const inst of ordered) {
    if (remaining === 0) break;
    const open = inst.amount - (alreadyPaid.get(inst.id) ?? 0);
    if (open <= 0) continue;
    const part = Math.min(open, remaining);
    allocations.push({ installmentId: inst.id, amount: part });
    remaining -= part;
  }
  return { allocations, remainder: remaining };
}

/** Situation financière d'un élève à une date donnée (AAAA-MM-JJ). */
export function computeStudentBalance(
  installments: ReadonlyArray<DueInstallment>,
  totalPaid: number,
  asOf: string,
): StudentBalance {
  assertAmount(totalPaid);
  installments.forEach((i) => assertAmount(i.amount));

  const totalDue = installments.reduce((sum, i) => sum + i.amount, 0);
  const dueByDate = installments
    .filter((i) => i.dueDate <= asOf)
    .reduce((sum, i) => sum + i.amount, 0);

  const balance = Math.max(totalDue - totalPaid, 0);
  const status: PaymentStatus = balance === 0 ? 'paid' : totalPaid > 0 ? 'partial' : 'unpaid';

  return {
    totalDue,
    totalPaid,
    balance,
    overdue: Math.max(dueByDate - totalPaid, 0),
    credit: Math.max(totalPaid - totalDue, 0),
    status,
  };
}
