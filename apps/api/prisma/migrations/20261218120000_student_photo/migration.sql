-- AlterTable
ALTER TABLE "Student" DROP COLUMN "photoUrl",
ADD COLUMN     "photo" BYTEA,
ADD COLUMN     "photoUpdatedAt" TIMESTAMPTZ(3);

