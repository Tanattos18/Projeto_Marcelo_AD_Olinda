-- CreateEnum
CREATE TYPE "prioridade" AS ENUM ('baixa', 'media', 'alta', 'urgente');

-- CreateEnum
CREATE TYPE "status_chamado" AS ENUM ('aberto', 'em_triagem', 'em_atendimento', 'concluido', 'cancelado');

-- CreateEnum
CREATE TYPE "origem_chamado" AS ENUM ('interno', 'telefone', 'whatsapp', 'email', 'portal');

-- CreateEnum
CREATE TYPE "autor_tipo" AS ENUM ('interno', 'cliente');

-- AlterTable
ALTER TABLE "empresa_config" ADD COLUMN     "sla_json" JSONB NOT NULL DEFAULT '{"baixa":72,"media":48,"alta":24,"urgente":4}';

-- CreateTable
CREATE TABLE "sequencia" (
    "tipo" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "ultimo" INTEGER NOT NULL,

    CONSTRAINT "sequencia_pkey" PRIMARY KEY ("tipo","ano")
);

-- CreateTable
CREATE TABLE "chamado" (
    "id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "cliente_id" UUID NOT NULL,
    "local_id" UUID,
    "equipamento_id" UUID,
    "descricao" TEXT NOT NULL,
    "prioridade" "prioridade" NOT NULL,
    "sla_horas" INTEGER NOT NULL,
    "sla_vence_em" TIMESTAMP(3) NOT NULL,
    "status" "status_chamado" NOT NULL DEFAULT 'aberto',
    "origem" "origem_chamado" NOT NULL,
    "encerrado_motivo" TEXT,
    "encerrado_em" TIMESTAMP(3),
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chamado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamado_historico" (
    "id" UUID NOT NULL,
    "chamado_id" UUID NOT NULL,
    "status_de" "status_chamado",
    "status_para" "status_chamado" NOT NULL,
    "prioridade_de" "prioridade",
    "prioridade_para" "prioridade",
    "observacao" TEXT,
    "usuario_id" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chamado_historico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamado_anexo" (
    "id" UUID NOT NULL,
    "chamado_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "criado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chamado_anexo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comentario" (
    "id" UUID NOT NULL,
    "entidade" TEXT NOT NULL,
    "entidade_id" UUID NOT NULL,
    "autor_id" UUID NOT NULL,
    "autor_tipo" "autor_tipo" NOT NULL,
    "visivel_cliente" BOOLEAN NOT NULL,
    "corpo" TEXT NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comentario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chamado_numero_key" ON "chamado"("numero");

-- CreateIndex
CREATE INDEX "chamado_cliente_id_idx" ON "chamado"("cliente_id");

-- CreateIndex
CREATE INDEX "chamado_status_idx" ON "chamado"("status");

-- CreateIndex
CREATE INDEX "chamado_historico_chamado_id_idx" ON "chamado_historico"("chamado_id");

-- CreateIndex
CREATE INDEX "chamado_anexo_chamado_id_idx" ON "chamado_anexo"("chamado_id");

-- CreateIndex
CREATE INDEX "comentario_entidade_entidade_id_idx" ON "comentario"("entidade", "entidade_id");

-- AddForeignKey
ALTER TABLE "chamado" ADD CONSTRAINT "chamado_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chamado" ADD CONSTRAINT "chamado_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "local"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chamado" ADD CONSTRAINT "chamado_equipamento_id_fkey" FOREIGN KEY ("equipamento_id") REFERENCES "equipamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chamado_historico" ADD CONSTRAINT "chamado_historico_chamado_id_fkey" FOREIGN KEY ("chamado_id") REFERENCES "chamado"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chamado_anexo" ADD CONSTRAINT "chamado_anexo_chamado_id_fkey" FOREIGN KEY ("chamado_id") REFERENCES "chamado"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Entidades válidas de comentário.
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_entidade_ck" CHECK ("entidade" IN ('chamado', 'os'));
-- Comentário interno nunca visível ao cliente; comentário do cliente sempre visível (RN-REF-012).
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_visibilidade_ck" CHECK (("autor_tipo" = 'cliente' AND "visivel_cliente") OR "autor_tipo" = 'interno');
