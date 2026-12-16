-- AlterTable
ALTER TABLE "Classroom" ADD COLUMN     "mainTeacherId" UUID;

-- AddForeignKey
ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_mainTeacherId_fkey" FOREIGN KEY ("mainTeacherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

