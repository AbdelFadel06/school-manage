-- AlterTable
ALTER TABLE "AcademicYear" DROP COLUMN "autoCreated",
ALTER COLUMN "startDate" DROP NOT NULL,
ALTER COLUMN "endDate" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Period" ALTER COLUMN "startDate" DROP NOT NULL,
ALTER COLUMN "endDate" DROP NOT NULL;

-- AlterTable
ALTER TABLE "School" ADD COLUMN     "yearOpenMonth" INTEGER NOT NULL DEFAULT 8;

