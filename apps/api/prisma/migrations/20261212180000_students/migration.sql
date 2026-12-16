-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN     "repeating" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "medicalNotes" TEXT,
ADD COLUMN     "nationality" TEXT NOT NULL DEFAULT 'Béninoise',
ADD COLUMN     "npi" TEXT,
ADD COLUMN     "previousSchool" TEXT;

-- AlterTable
ALTER TABLE "StudentGuardian" ADD COLUMN     "deletedAt" TIMESTAMPTZ(3),
ADD COLUMN     "relationship" "GuardianRelationship" NOT NULL DEFAULT 'OTHER';

-- CreateTable
CREATE TABLE "SyncReceipt" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SyncReceipt_schoolId_createdAt_idx" ON "SyncReceipt"("schoolId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Student_schoolId_npi_key" ON "Student"("schoolId", "npi");

