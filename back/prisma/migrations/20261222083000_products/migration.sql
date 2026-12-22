-- CreateTable
CREATE TABLE "Product" (
    "id" SERIAL NOT NULL,
    "deliveryId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "packageQuantity" DECIMAL(10,3),
    "quota" DECIMAL(10,3),
    "quantum" DECIMAL(10,3) NOT NULL DEFAULT 1,
    "unitWeight" DECIMAL(10,3),
    "description" TEXT NOT NULL DEFAULT '',
    "imageKey" TEXT,
    "position" INTEGER NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Product_deliveryId_position_idx" ON "Product"("deliveryId", "position");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "Delivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
