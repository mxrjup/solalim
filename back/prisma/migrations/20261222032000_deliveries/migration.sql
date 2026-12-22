-- CreateEnum
CREATE TYPE "DeliveryState" AS ENUM ('PREPARATION', 'OPEN', 'ADMINS', 'FROZEN', 'TERMINATED');

-- CreateTable
CREATE TABLE "Delivery" (
    "id" SERIAL NOT NULL,
    "networkId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "state" "DeliveryState" NOT NULL DEFAULT 'PREPARATION',
    "producerId" INTEGER,
    "description" TEXT NOT NULL DEFAULT '',
    "freezeDate" DATE,
    "distributionDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Delivery_networkId_state_idx" ON "Delivery"("networkId", "state");

-- CreateIndex
CREATE INDEX "Delivery_producerId_idx" ON "Delivery"("producerId");

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "Network"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
