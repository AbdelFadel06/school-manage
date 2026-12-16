-- CreateEnum
CREATE TYPE "YearMode" AS ENUM ('AUTO', 'MANUAL');

-- AlterTable
ALTER TABLE "AcademicYear" ADD COLUMN     "autoCreated" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "School" ADD COLUMN     "yearMode" "YearMode" NOT NULL DEFAULT 'AUTO';

