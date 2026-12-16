import type { TFunction } from 'i18next';
import { formatDate, type AuditEntry } from '@ecole/shared';

type Values = Record<string, unknown>;
const asValues = (v: unknown): Values =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Values) : {};
const str = (v: unknown) => (typeof v === 'string' ? v : null);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

/** « Trimestres, du 14/09/2026 au 30/06/2027 ». */
function yearRange(year: Values, t: TFunction): string {
  const { startDate, endDate, periodType } = year;
  return t('audit.details.yearRange', {
    type: periodType === 'SEMESTER' ? t('year.types.SEMESTER') : t('year.types.TRIMESTER'),
    from: typeof startDate === 'string' ? formatDate(startDate) : '—',
    to: typeof endDate === 'string' ? formatDate(endDate) : '—',
  });
}

/** Détails lisibles d'une entrée : ce qui a changé (rôle, permissions, motif…). */
export function describeDetails(entry: AuditEntry, t: TFunction): string[] {
  const before = asValues(entry.oldValue);
  const after = asValues(entry.newValue);
  const lines: string[] = [];

  switch (entry.action) {
    case 'role.create':
      lines.push(
        t('audit.details.permissions', {
          list: strings(after.permissions)
            .map((p) => t(`permissionLabels.${p}`))
            .join(', '),
        }),
      );
      break;
    case 'role.update': {
      const was = new Set(strings(before.permissions));
      const now = new Set(strings(after.permissions));
      const added = [...now].filter((p) => !was.has(p));
      const removed = [...was].filter((p) => !now.has(p));
      if (str(before.name) && before.name !== after.name)
        lines.push(t('audit.details.renamed', { from: before.name, to: after.name }));
      if (added.length)
        lines.push(
          t('audit.details.added', {
            list: added.map((p) => t(`permissionLabels.${p}`)).join(', '),
          }),
        );
      if (removed.length)
        lines.push(
          t('audit.details.removed', {
            list: removed.map((p) => t(`permissionLabels.${p}`)).join(', '),
          }),
        );
      break;
    }
    case 'membership.update':
      if (before.role !== after.role)
        lines.push(
          t('audit.details.roleChange', {
            from: str(before.role) ?? '—',
            to: str(after.role) ?? '—',
          }),
        );
      if (before.isActive !== after.isActive)
        lines.push(after.isActive ? t('audit.details.activated') : t('audit.details.deactivated'));
      break;
    case 'user.grant_access':
    case 'school.manager_add':
      if (str(after.role)) lines.push(t('audit.details.role', { role: after.role }));
      if (after.existingAccount === true) lines.push(t('audit.details.existingAccount'));
      break;
    case 'membership.activate':
    case 'membership.deactivate':
      if (str(after.role)) lines.push(t('audit.details.role', { role: after.role }));
      break;
    case 'school.create':
      if (str(after.firstManager))
        lines.push(t('audit.details.firstManager', { name: after.firstManager }));
      break;
    case 'school.update':
      if (before.name !== after.name)
        lines.push(
          t('audit.details.renamed', { from: str(before.name) ?? '', to: str(after.name) ?? '' }),
        );
      if (before.matriculePrefix !== after.matriculePrefix)
        lines.push(
          t('audit.details.prefix', {
            from: str(before.matriculePrefix) ?? '',
            to: str(after.matriculePrefix) ?? '',
          }),
        );
      break;
    case 'school.suspend':
      if (str(after.reason)) lines.push(t('audit.details.reason', { reason: after.reason }));
      break;
    case 'auth.login_blocked':
      lines.push(t(`audit.details.blocked.${str(after.reason) ?? 'no_school'}`));
      break;
    case 'school.profile_update':
      if (str(before.name) && before.name !== after.name)
        lines.push(t('audit.details.renamed', { from: before.name, to: str(after.name) ?? '' }));
      break;
    case 'school.grading_update': {
      if (str(after.gradeFormula) && before.gradeFormula !== after.gradeFormula)
        lines.push(
          t('audit.details.formula', {
            from: str(before.gradeFormula) ?? '—',
            to: after.gradeFormula,
          }),
        );
      const mentions = (v: unknown) =>
        Array.isArray(v)
          ? v
              .map((m: unknown) =>
                m && typeof m === 'object' && 'label' in m && 'min' in m
                  ? `${String(m.label)} ≥ ${String(m.min).replace('.', ',')}`
                  : '',
              )
              .filter(Boolean)
              .join(' · ')
          : '';
      if (mentions(before.mentionThresholds) !== mentions(after.mentionThresholds))
        lines.push(t('audit.details.mentions', { list: mentions(after.mentionThresholds) }));
      break;
    }
    case 'year.update':
      if (yearRange(before, t) !== yearRange(after, t))
        lines.push(`${yearRange(before, t)} → ${yearRange(after, t)}`);
      if (JSON.stringify(before.periods) !== JSON.stringify(after.periods))
        lines.push(t('audit.details.periodDates'));
      break;
    case 'program.update': {
      // « Maths : 3 → 4 · EPS : — → 1 » (matières ajoutées, retirées, coefficients changés)
      const show = (v: unknown) => (typeof v === 'number' ? String(v) : '—');
      const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])]
        .filter((name) => before[name] !== after[name])
        .map((name) => `${name} : ${show(before[name])} → ${show(after[name])}`);
      if (changed.length) lines.push(changed.join(' · '));
      break;
    }
    case 'class.subjects':
      for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const [was, now] = [asValues(before[name]), asValues(after[name])];
        if (was.teacher !== now.teacher)
          lines.push(`${name} : ${str(was.teacher) ?? '—'} → ${str(now.teacher) ?? '—'}`);
        if ((was.coefficient ?? null) !== (now.coefficient ?? null)) {
          const coef = (v: unknown) => (typeof v === 'number' ? v : t('audit.details.levelCoef'));
          lines.push(
            t('audit.details.coefficient', {
              name,
              from: coef(was.coefficient),
              to: coef(now.coefficient),
            }),
          );
        }
      }
      break;
    case 'level.formula':
      lines.push(
        t('audit.details.formula', {
          from: str(before.gradeFormula) ?? t('classes.formulaSchool'),
          to: str(after.gradeFormula) ?? t('classes.formulaSchool'),
        }),
      );
      break;
    case 'class.update':
      if (str(before.name) && before.name !== after.name)
        lines.push(t('audit.details.renamed', { from: before.name, to: str(after.name) ?? '' }));
      break;
    case 'period.unlock':
      if (str(after.reason)) lines.push(t('audit.details.reason', { reason: after.reason }));
      break;
    case 'auth.login_throttled':
      lines.push(
        t(after.scope === 'ip' ? 'audit.details.throttledIp' : 'audit.details.throttled', {
          count: typeof after.minutes === 'number' ? after.minutes : 15,
        }),
      );
      break;
  }
  return lines;
}

/** Appareil lisible à partir du user-agent : « Android · Chrome ». */
export function describeDevice(userAgent: string | null): string | null {
  if (!userAgent) return null;
  const os = /Android/i.test(userAgent)
    ? 'Android'
    : /iPhone|iPad/i.test(userAgent)
      ? 'iPhone'
      : /Windows/i.test(userAgent)
        ? 'Windows'
        : /Mac OS/i.test(userAgent)
          ? 'Mac'
          : /Linux/i.test(userAgent)
            ? 'Linux'
            : null;
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Firefox\//.test(userAgent)
      ? 'Firefox'
      : /Chrome\//.test(userAgent)
        ? 'Chrome'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : null;
  return [os, browser].filter(Boolean).join(' · ') || null;
}
