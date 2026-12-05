-- CreateEnum
CREATE TYPE "tipo_documento" AS ENUM ('orcamento', 'os', 'nfse');

-- CreateEnum
CREATE TYPE "status_conversa" AS ENUM ('aberta', 'arquivada');

-- CreateEnum
CREATE TYPE "direcao_mensagem" AS ENUM ('saida', 'entrada');

-- CreateTable
CREATE TABLE "documento_publico" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "tipo" "tipo_documento" NOT NULL,
    "entidade_id" UUID NOT NULL,
    "expira_em" TIMESTAMP(3) NOT NULL,
    "acessos" INTEGER NOT NULL DEFAULT 0,
    "criado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documento_publico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_conversa" (
    "id" UUID NOT NULL,
    "cliente_id" UUID,
    "telefone" TEXT NOT NULL,
    "responsavel_id" UUID,
    "status" "status_conversa" NOT NULL DEFAULT 'aberta',
    "ultima_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_conversa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_mensagem" (
    "id" UUID NOT NULL,
    "conversa_id" UUID NOT NULL,
    "direcao" "direcao_mensagem" NOT NULL,
    "corpo" TEXT NOT NULL,
    "documento_tipo" "tipo_documento",
    "documento_id" UUID,
    "provider" TEXT NOT NULL,
    "chamado_id" UUID,
    "os_id" UUID,
    "usuario_id" UUID,
    "enviado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_mensagem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "documento_publico_token_hash_key" ON "documento_publico"("token_hash");

-- CreateIndex
CREATE INDEX "wa_conversa_ultima_em_idx" ON "wa_conversa"("ultima_em");

-- CreateIndex
CREATE UNIQUE INDEX "wa_conversa_telefone_key" ON "wa_conversa"("telefone");

-- CreateIndex
CREATE INDEX "wa_mensagem_conversa_id_enviado_em_idx" ON "wa_mensagem"("conversa_id", "enviado_em");

-- CreateIndex
CREATE INDEX "wa_mensagem_chamado_id_idx" ON "wa_mensagem"("chamado_id");

-- CreateIndex
CREATE INDEX "wa_mensagem_os_id_idx" ON "wa_mensagem"("os_id");

-- AddForeignKey
ALTER TABLE "wa_conversa" ADD CONSTRAINT "wa_conversa_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_mensagem" ADD CONSTRAINT "wa_mensagem_conversa_id_fkey" FOREIGN KEY ("conversa_id") REFERENCES "wa_conversa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
