import { describe, expect, it } from 'vitest';
import { gradingSettingsInputSchema, schoolProfileInputSchema } from './school-settings';

describe('gradingSettingsInputSchema', () => {
  it('trie les mentions de la plus haute à la plus basse', () => {
    const parsed = gradingSettingsInputSchema.parse({
      gradeFormula: '(I + D + C) / 3',
      mentionThresholds: [
        { min: 10, label: 'Passable' },
        { min: 16, label: 'Très bien' },
      ],
    });
    expect(parsed.mentionThresholds.map((m) => m.min)).toEqual([16, 10]);
  });

  it('refuse deux mentions au même seuil', () => {
    const result = gradingSettingsInputSchema.safeParse({
      gradeFormula: 'I',
      mentionThresholds: [
        { min: 12, label: 'Assez bien' },
        { min: 12, label: 'Bien' },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['mentionThresholds', 1, 'min']);
  });

  it('refuse une formule qui sort de 0 à 20', () => {
    const result = gradingSettingsInputSchema.safeParse({
      gradeFormula: 'I + D + C / 3',
      mentionThresholds: [{ min: 10, label: 'Passable' }],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('(I + D + C) / 3');
  });
});

describe('schoolProfileInputSchema', () => {
  it('transforme les cases vides en null', () => {
    expect(
      schoolProfileInputSchema.parse({
        name: 'CS Les Bambins',
        address: ' ',
        phone: '',
        email: '',
      }),
    ).toEqual({ name: 'CS Les Bambins', address: null, phone: null, email: null });
  });
});
