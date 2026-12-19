-- AlterTable
ALTER TABLE "NetworkMembership" ADD COLUMN     "subgroupId" INTEGER;

-- CreateTable
CREATE TABLE "NetworkSubgroup" (
    "id" SERIAL NOT NULL,
    "networkId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NetworkSubgroup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NetworkSubgroup_networkId_name_key" ON "NetworkSubgroup"("networkId", "name");

-- CreateIndex
CREATE INDEX "NetworkMembership_subgroupId_idx" ON "NetworkMembership"("subgroupId");

-- AddForeignKey
ALTER TABLE "NetworkMembership" ADD CONSTRAINT "NetworkMembership_subgroupId_fkey" FOREIGN KEY ("subgroupId") REFERENCES "NetworkSubgroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkSubgroup" ADD CONSTRAINT "NetworkSubgroup_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "Network"("id") ON DELETE CASCADE ON UPDATE CASCADE;
