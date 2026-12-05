-- CreateEnum
CREATE TYPE "status_os" AS ENUM ('aberta', 'agendada', 'em_execucao', 'finalizada', 'cancelada');

-- CreateTable
CREATE TABLE "os" (
    "id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "chamado_id" UUID NOT NULL,
    "orcamento_id" UUID,
    "tecnico_id" UUID,
    "agendado_para" TIMESTAMP(3),
    "agendado_ate" TIMESTAMP(3),
    "status" "status_os" NOT NULL DEFAULT 'aberta',
    "desconto" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "checklist_json" JSONB NOT NULL DEFAULT '[]',
    "diagnostico" TEXT,
    "solucao" TEXT,
    "assinatura_url" TEXT,
    "assinatura_foto_url" TEXT,
    "assinatura_nome" TEXT,
    "iniciada_em" TIMESTAMP(3),
    "finalizada_em" TIMESTAMP(3),
    "cancelada_em" TIMESTAMP(3),
    "cancelada_motivo" TEXT,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "os_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_item_servico" (
    "id" UUID NOT NULL,
    "os_id" UUID NOT NULL,
    "servico_id" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "qtd" DECIMAL(12,3) NOT NULL,
    "preco_unit" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "os_item_servico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_item_peca" (
    "id" UUID NOT NULL,
    "os_id" UUID NOT NULL,
    "peca_id" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "qtd" DECIMAL(12,3) NOT NULL,
    "preco_unit" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "os_item_peca_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "os_numero_key" ON "os"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "os_orcamento_id_key" ON "os"("orcamento_id");

-- CreateIndex
CREATE INDEX "os_chamado_id_idx" ON "os"("chamado_id");

-- CreateIndex
CREATE INDEX "os_tecnico_id_agendado_para_idx" ON "os"("tecnico_id", "agendado_para");

-- CreateIndex
CREATE INDEX "os_status_idx" ON "os"("status");

-- CreateIndex
CREATE INDEX "os_item_servico_os_id_idx" ON "os_item_servico"("os_id");

-- CreateIndex
CREATE INDEX "os_item_peca_os_id_idx" ON "os_item_peca"("os_id");

-- AddForeignKey
ALTER TABLE "os" ADD CONSTRAINT "os_chamado_id_fkey" FOREIGN KEY ("chamado_id") REFERENCES "chamado"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os" ADD CONSTRAINT "os_orcamento_id_fkey" FOREIGN KEY ("orcamento_id") REFERENCES "orcamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os" ADD CONSTRAINT "os_tecnico_id_fkey" FOREIGN KEY ("tecnico_id") REFERENCES "tecnico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_item_servico" ADD CONSTRAINT "os_item_servico_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_item_servico" ADD CONSTRAINT "os_item_servico_servico_id_fkey" FOREIGN KEY ("servico_id") REFERENCES "servico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_item_peca" ADD CONSTRAINT "os_item_peca_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_item_peca" ADD CONSTRAINT "os_item_peca_peca_id_fkey" FOREIGN KEY ("peca_id") REFERENCES "peca"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RN-REF-003: técnico não pode ter duas OS no mesmo horário. O banco barra até em pedidos simultâneos.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "os" ADD CONSTRAINT "os_janela_ck" CHECK (("agendado_para" IS NULL) = ("agendado_ate" IS NULL) AND ("agendado_ate" IS NULL OR "agendado_ate" > "agendado_para"));
ALTER TABLE "os" ADD CONSTRAINT "os_sem_conflito" EXCLUDE USING gist (
  "tecnico_id" WITH =,
  tsrange("agendado_para", "agendado_ate", '[)') WITH &&
) WHERE ("tecnico_id" IS NOT NULL AND "agendado_para" IS NOT NULL AND "status" IN ('agendada', 'em_execucao'));
ALTER TABLE "os_item_servico" ADD CONSTRAINT "os_item_servico_ck" CHECK ("qtd" > 0 AND "preco_unit" >= 0 AND "total" >= 0);
ALTER TABLE "os_item_peca" ADD CONSTRAINT "os_item_peca_ck" CHECK ("qtd" > 0 AND "preco_unit" >= 0 AND "total" >= 0);
ALTER TABLE "os" ADD CONSTRAINT "os_desconto_ck" CHECK ("desconto" >= 0);
