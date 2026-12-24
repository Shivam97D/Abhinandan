-- AlterTable
ALTER TABLE "MenuItem" ADD COLUMN     "description" TEXT,
ADD COLUMN     "localName" TEXT;
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "tableId" TEXT,
ADD COLUMN     "tableLabel" TEXT;
-- CreateTable
CREATE TABLE "DiningTable" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DiningTable_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "DiningTable_label_key" ON "DiningTable"("label");
-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "DiningTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Same lock-down as every other table (see 20261223000100_enable_rls).
ALTER TABLE "DiningTable" ENABLE ROW LEVEL SECURITY;
