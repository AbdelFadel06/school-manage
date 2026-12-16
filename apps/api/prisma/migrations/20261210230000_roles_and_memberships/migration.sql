-- Comptes uniques par personne, rôles par école (intitulé + permissions), rattachements.

-- AlterTable
ALTER TABLE "School" ALTER COLUMN "gradeFormula" SET DEFAULT '(I + 2 * D) / 3';

-- CreateTable
CREATE TABLE "SchoolRole" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "key" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "permissions" TEXT[],
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "SchoolRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchoolRole_schoolId_idx" ON "SchoolRole"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolRole_schoolId_key_key" ON "SchoolRole"("schoolId", "key");

-- CreateIndex
CREATE INDEX "Membership_schoolId_idx" ON "Membership"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_schoolId_key" ON "Membership"("userId", "schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- AddForeignKey
ALTER TABLE "SchoolRole" ADD CONSTRAINT "SchoolRole_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "SchoolRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- ── Reprise des données ──────────────────────────────────────────────
-- Rôles par défaut pour chaque école existante (générés depuis DEFAULT_ROLES de @ecole/shared).
INSERT INTO "SchoolRole" ("id", "schoolId", "key", "name", "description", "permissions", "locked", "updatedAt")
SELECT gen_random_uuid(), s."id", r.key, r.name, r.description, r.permissions, r.locked, CURRENT_TIMESTAMP
FROM "School" s
CROSS JOIN (VALUES
  ('FOUNDER', 'Promoteur / Fondateur', 'Propriétaire de l’établissement : accès complet, y compris finances et journal d’audit.', ARRAY['school.manage', 'year.manage', 'classes.manage', 'users.manage', 'roles.manage', 'students.view', 'students.edit', 'students.import', 'students.archive', 'students.contacts', 'grades.view.all', 'grades.view.assigned', 'grades.edit.all', 'grades.edit.assigned', 'reportCards.generate', 'reportCards.publish', 'payments.view', 'payments.collect', 'payments.cancel', 'fees.manage', 'payments.remind', 'attendance.take.all', 'attendance.take.assigned', 'attendance.view', 'attendance.justify', 'messages.send', 'messages.history', 'dashboard.finance', 'dashboard.pedagogy', 'audit.view']::TEXT[], true),
  ('DIRECTOR', 'Directeur', 'Dirige l’établissement : paramétrage, comptes et vue d’ensemble.', ARRAY['school.manage', 'year.manage', 'classes.manage', 'users.manage', 'roles.manage', 'students.view', 'students.edit', 'students.import', 'students.archive', 'students.contacts', 'grades.view.all', 'grades.view.assigned', 'grades.edit.all', 'grades.edit.assigned', 'reportCards.generate', 'reportCards.publish', 'payments.view', 'payments.collect', 'payments.cancel', 'fees.manage', 'payments.remind', 'attendance.take.all', 'attendance.take.assigned', 'attendance.view', 'attendance.justify', 'messages.send', 'messages.history', 'dashboard.finance', 'dashboard.pedagogy', 'audit.view']::TEXT[], false),
  ('STUDIES_DIRECTOR', 'Censeur / Directeur des études', 'Pédagogie : notes de toutes les classes, bulletins, périodes.', ARRAY['year.manage', 'classes.manage', 'students.view', 'students.edit', 'students.contacts', 'grades.view.all', 'grades.view.assigned', 'grades.edit.all', 'grades.edit.assigned', 'reportCards.generate', 'reportCards.publish', 'attendance.view', 'attendance.justify', 'messages.send', 'messages.history', 'dashboard.pedagogy']::TEXT[], false),
  ('GENERAL_SUPERVISOR', 'Surveillant général', 'Discipline et assiduité : appel, retards, justificatifs, SMS d’absence.', ARRAY['students.view', 'students.contacts', 'attendance.take.all', 'attendance.take.assigned', 'attendance.view', 'attendance.justify', 'messages.send', 'messages.history', 'dashboard.pedagogy']::TEXT[], false),
  ('SUPERVISOR', 'Surveillant', 'Fait l’appel et note les retards.', ARRAY['students.view', 'attendance.take.all', 'attendance.take.assigned', 'attendance.view']::TEXT[], false),
  ('ACCOUNTANT', 'Comptable / Intendant', 'Frais, encaissements, annulations, impayés et relances.', ARRAY['students.view', 'students.contacts', 'payments.view', 'payments.collect', 'payments.cancel', 'fees.manage', 'payments.remind', 'messages.history', 'dashboard.finance']::TEXT[], false),
  ('CASHIER', 'Caissier', 'Encaisse les paiements et remet les reçus. Ne peut pas annuler.', ARRAY['students.view', 'payments.view', 'payments.collect']::TEXT[], false),
  ('SECRETARY', 'Secrétaire', 'Inscriptions, fiches élèves, imports et listes.', ARRAY['students.view', 'students.edit', 'students.import', 'students.contacts']::TEXT[], false),
  ('TEACHER', 'Enseignant', 'Ses classes et matières : saisie des notes et appel.', ARRAY['grades.view.assigned', 'grades.edit.assigned', 'attendance.take.assigned']::TEXT[], false)
) AS r(key, name, description, permissions, locked);

-- Comptes existants : ADMIN → Promoteur, ACCOUNTANT → Comptable, TEACHER → Enseignant.
-- (Les comptes PARENT seront reliés par Guardian.userId.)
INSERT INTO "Membership" ("id", "userId", "schoolId", "roleId", "isActive", "updatedAt")
SELECT gen_random_uuid(), u."id", u."schoolId", sr."id", u."isActive", CURRENT_TIMESTAMP
FROM "User" u
JOIN "SchoolRole" sr ON sr."schoolId" = u."schoolId"
 AND sr."key" = CASE u."role"::text WHEN 'ADMIN' THEN 'FOUNDER' WHEN 'ACCOUNTANT' THEN 'ACCOUNTANT' WHEN 'TEACHER' THEN 'TEACHER' END;

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_schoolId_fkey";

-- DropIndex
DROP INDEX "User_schoolId_email_key";

-- DropIndex
DROP INDEX "User_schoolId_phone_key";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "role",
DROP COLUMN "schoolId",
ADD COLUMN     "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- DropEnum
DROP TYPE "Role";

