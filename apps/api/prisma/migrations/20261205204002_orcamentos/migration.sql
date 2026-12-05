-- CreateEnum
CREATE TYPE "status_orcamento" AS ENUM ('rascunho', 'enviado', 'aprovado', 'reprovado');

-- CreateEnum
CREATE TYPE "tipo_item" AS ENUM ('servico', 'peca');

-- CreateTable
CREATE TABLE "orcamento" (
    "id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "chamado_id" UUID NOT NULL,
    "status" "status_orcamento" NOT NULL DEFAULT 'rascunho',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "desconto" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "validade" DATE NOT NULL,
    "observacoes" TEXT,
    "enviado_em" TIMESTAMP(3),
    "aprovado_em" TIMESTAMP(3),
    "aprovado_por" UUID,
    "aprovado_ip" TEXT,
    "aprovado_via" TEXT,
    "reprovado_em" TIMESTAMP(3),
    "reprovado_motivo" TEXT,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orcamento_item" (
    "id" UUID NOT NULL,
    "orcamento_id" UUID NOT NULL,
    "ordem" INTEGER NOT NULL,
    "tipo" "tipo_item" NOT NULL,
    "servico_id" UUID,
    "peca_id" UUID,
    "descricao" TEXT NOT NULL,
    "qtd" DECIMAL(12,3) NOT NULL,
    "preco_unit" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "orcamento_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orcamento_numero_key" ON "orcamento"("numero");

-- CreateIndex
CREATE INDEX "orcamento_chamado_id_idx" ON "orcamento"("chamado_id");

-- CreateIndex
CREATE INDEX "orcamento_status_idx" ON "orcamento"("status");

-- CreateIndex
CREATE INDEX "orcamento_item_orcamento_id_idx" ON "orcamento_item"("orcamento_id");

-- AddForeignKey
ALTER TABLE "orcamento" ADD CONSTRAINT "orcamento_chamado_id_fkey" FOREIGN KEY ("chamado_id") REFERENCES "chamado"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento_item" ADD CONSTRAINT "orcamento_item_orcamento_id_fkey" FOREIGN KEY ("orcamento_id") REFERENCES "orcamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento_item" ADD CONSTRAINT "orcamento_item_servico_id_fkey" FOREIGN KEY ("servico_id") REFERENCES "servico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orcamento_item" ADD CONSTRAINT "orcamento_item_peca_id_fkey" FOREIGN KEY ("peca_id") REFERENCES "peca"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Item é serviço OU peça, conforme o tipo; quantidade e valores positivos.
ALTER TABLE "orcamento_item" ADD CONSTRAINT "orcamento_item_ref_ck" CHECK (
  ("tipo" = 'servico' AND "servico_id" IS NOT NULL AND "peca_id" IS NULL) OR
  ("tipo" = 'peca' AND "peca_id" IS NOT NULL AND "servico_id" IS NULL));
ALTER TABLE "orcamento_item" ADD CONSTRAINT "orcamento_item_valores_ck" CHECK ("qtd" > 0 AND "preco_unit" >= 0 AND "total" >= 0);
-- Desconto entre 0 e o subtotal; total = subtotal - desconto.
ALTER TABLE "orcamento" ADD CONSTRAINT "orcamento_valores_ck" CHECK ("desconto" >= 0 AND "desconto" <= "subtotal" AND "total" = "subtotal" - "desconto");
