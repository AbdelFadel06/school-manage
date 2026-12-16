-- AlterTable
ALTER TABLE "School" DROP COLUMN "yearOpenMonth",
ADD COLUMN     "yearOpenDay" TEXT NOT NULL DEFAULT '08-01';

