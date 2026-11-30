-- AlterTable
ALTER TABLE "User" ADD COLUMN     "passwordHash" TEXT;

-- AlterTable
ALTER TABLE "Book" ADD COLUMN     "isbn" TEXT,
ADD COLUMN     "totalCopies" INTEGER NOT NULL DEFAULT 1;

-- Added by hand: the Prisma schema cannot express CHECK constraints
ALTER TABLE "Book" ADD CONSTRAINT "Book_totalCopies_check" CHECK ("totalCopies" >= 0);

-- CreateIndex
CREATE UNIQUE INDEX "Book_isbn_key" ON "Book"("isbn");
