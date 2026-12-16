-- Formules : les variables deviennent I, D, C (moyennes des interrogations, devoirs, compositions).
-- L'ancienne formule par défaut « (MI + D1 + D2) / 3 » s'écrit désormais « (I + 2 * D) / 3 ».
UPDATE "School" SET "gradeFormula" = '(I + 2 * D) / 3' WHERE "gradeFormula" = '(MI + D1 + D2) / 3';
UPDATE "Level" SET "gradeFormula" = '(I + 2 * D) / 3' WHERE "gradeFormula" = '(MI + D1 + D2) / 3';
