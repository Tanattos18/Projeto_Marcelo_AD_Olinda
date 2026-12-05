-- CreateEnum
CREATE TYPE "status_conta" AS ENUM ('aberta', 'paga', 'cancelada');

-- CreateEnum
CREATE TYPE "status_comissao" AS ENUM ('pendente', 'paga');

-- CreateTable
CREATE TABLE "conta_receber" (
    "id" UUID NOT NULL,
    "os_id" UUID NOT NULL,
    "parcela_num" INTEGER NOT NULL,
    "parcelas" INTEGER NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "vencimento" DATE NOT NULL,
    "status" "status_conta" NOT NULL DEFAULT 'aberta',
    "pago_em" DATE,
    "valor_pago" DECIMAL(12,2),
    "forma_pagamento" TEXT,
    "cancelada_motivo" TEXT,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conta_receber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comissao" (
    "id" UUID NOT NULL,
    "os_id" UUID NOT NULL,
    "conta_receber_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "base" DECIMAL(12,2) NOT NULL,
    "pct" DECIMAL(5,2) NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "competencia" DATE NOT NULL,
    "status" "status_comissao" NOT NULL DEFAULT 'pendente',
    "paga_em" TIMESTAMP(3),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comissao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conta_receber_status_vencimento_idx" ON "conta_receber"("status", "vencimento");

-- CreateIndex
CREATE UNIQUE INDEX "conta_receber_os_id_parcela_num_key" ON "conta_receber"("os_id", "parcela_num");

-- CreateIndex
CREATE UNIQUE INDEX "comissao_conta_receber_id_key" ON "comissao"("conta_receber_id");

-- CreateIndex
CREATE INDEX "comissao_competencia_usuario_id_idx" ON "comissao"("competencia", "usuario_id");

-- AddForeignKey
ALTER TABLE "conta_receber" ADD CONSTRAINT "conta_receber_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comissao" ADD CONSTRAINT "comissao_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comissao" ADD CONSTRAINT "comissao_conta_receber_id_fkey" FOREIGN KEY ("conta_receber_id") REFERENCES "conta_receber"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comissao" ADD CONSTRAINT "comissao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Valores positivos; conta paga tem data e valor pagos.
ALTER TABLE "conta_receber" ADD CONSTRAINT "conta_receber_ck" CHECK ("valor" > 0 AND "parcela_num" BETWEEN 1 AND "parcelas" AND ("status" <> 'paga' OR ("pago_em" IS NOT NULL AND "valor_pago" IS NOT NULL)));
ALTER TABLE "comissao" ADD CONSTRAINT "comissao_ck" CHECK ("base" >= 0 AND "pct" BETWEEN 0 AND 100 AND "valor" >= 0);
