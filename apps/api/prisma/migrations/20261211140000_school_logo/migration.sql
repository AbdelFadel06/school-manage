-- AlterTable
ALTER TABLE "School" ADD COLUMN     "logo" BYTEA,
ADD COLUMN     "logoMime" TEXT,
ADD COLUMN     "logoUpdatedAt" TIMESTAMPTZ(3);

