-- CreateEnum
CREATE TYPE "status_nfse" AS ENUM ('processando', 'autorizada', 'erro', 'cancelada');

-- AlterTable
ALTER TABLE "empresa_config" ADD COLUMN     "nfse_json" JSONB;

-- AlterTable
ALTER TABLE "servico" ADD COLUMN     "codigo_fiscal" TEXT;

-- CreateTable
CREATE TABLE "nfse" (
    "id" UUID NOT NULL,
    "referencia" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "os_id" UUID,
    "cliente_id" UUID NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "discriminacao" TEXT NOT NULL,
    "codigo_fiscal" TEXT NOT NULL,
    "status" "status_nfse" NOT NULL DEFAULT 'processando',
    "numero" TEXT,
    "serie" TEXT,
    "codigo_verificacao" TEXT,
    "emitida_em" TIMESTAMP(3),
    "xml_url" TEXT,
    "pdf_url" TEXT,
    "mensagem_erro" TEXT,
    "cancelada_motivo" TEXT,
    "cancelada_em" TIMESTAMP(3),
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nfse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "nfse_referencia_key" ON "nfse"("referencia");

-- CreateIndex
CREATE INDEX "nfse_os_id_idx" ON "nfse"("os_id");

-- CreateIndex
CREATE INDEX "nfse_cliente_id_idx" ON "nfse"("cliente_id");

-- AddForeignKey
ALTER TABLE "nfse" ADD CONSTRAINT "nfse_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nfse" ADD CONSTRAINT "nfse_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Uma NFS-e ativa (processando/autorizada) por OS.
CREATE UNIQUE INDEX "nfse_os_ativa_uq" ON "nfse" ("os_id") WHERE "os_id" IS NOT NULL AND "status" IN ('processando', 'autorizada');
ALTER TABLE "nfse" ADD CONSTRAINT "nfse_valor_ck" CHECK ("valor" > 0);
