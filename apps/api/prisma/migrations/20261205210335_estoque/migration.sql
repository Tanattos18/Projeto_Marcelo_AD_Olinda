-- CreateEnum
CREATE TYPE "tipo_mov_estoque" AS ENUM ('entrada', 'saida_os', 'estorno_os', 'ajuste');

-- CreateTable
CREATE TABLE "mov_estoque" (
    "id" UUID NOT NULL,
    "peca_id" UUID NOT NULL,
    "tipo" "tipo_mov_estoque" NOT NULL,
    "qtd" DECIMAL(12,3) NOT NULL,
    "saldo_apos" DECIMAL(12,3) NOT NULL,
    "os_id" UUID,
    "motivo" TEXT,
    "usuario_id" UUID NOT NULL,
    "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mov_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mov_estoque_peca_id_data_idx" ON "mov_estoque"("peca_id", "data");

-- CreateIndex
CREATE INDEX "mov_estoque_os_id_idx" ON "mov_estoque"("os_id");

-- AddForeignKey
ALTER TABLE "mov_estoque" ADD CONSTRAINT "mov_estoque_peca_id_fkey" FOREIGN KEY ("peca_id") REFERENCES "peca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mov_estoque" ADD CONSTRAINT "mov_estoque_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Movimento nunca é zero; saída de OS é negativa, entrada/estorno positivos.
ALTER TABLE "mov_estoque" ADD CONSTRAINT "mov_estoque_qtd_ck" CHECK (
  "qtd" <> 0 AND
  ("tipo" <> 'entrada' OR "qtd" > 0) AND
  ("tipo" <> 'saida_os' OR "qtd" < 0) AND
  ("tipo" <> 'estorno_os' OR "qtd" > 0) AND
  ("tipo" NOT IN ('saida_os', 'estorno_os') OR "os_id" IS NOT NULL));
