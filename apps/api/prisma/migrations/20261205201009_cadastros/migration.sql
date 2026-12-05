-- CreateEnum
CREATE TYPE "tipo_pessoa" AS ENUM ('PF', 'PJ');

-- CreateTable
CREATE TABLE "cliente" (
    "id" UUID NOT NULL,
    "tipo" "tipo_pessoa" NOT NULL,
    "nome" TEXT NOT NULL,
    "nome_fantasia" TEXT,
    "cpf_cnpj" TEXT NOT NULL,
    "email" TEXT,
    "telefone" TEXT,
    "endereco_json" JSONB NOT NULL,
    "obs" TEXT,
    "consentimento_comunicacao" BOOLEAN NOT NULL DEFAULT false,
    "consentimento_em" TIMESTAMP(3),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "local" (
    "id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "apelido" TEXT NOT NULL,
    "endereco_json" JSONB NOT NULL,
    "contato" TEXT,
    "acesso" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "local_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipamento" (
    "id" UUID NOT NULL,
    "local_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "marca" TEXT,
    "modelo" TEXT,
    "serie" TEXT,
    "capacidade" TEXT,
    "garantia_fim" DATE,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "servico" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "preco" DECIMAL(12,2) NOT NULL,
    "custo" DECIMAL(12,2) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "servico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "peca" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "unidade" TEXT NOT NULL,
    "preco" DECIMAL(12,2) NOT NULL,
    "custo" DECIMAL(12,2) NOT NULL,
    "estoque_atual" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "estoque_min" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "peca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tecnico" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "especialidades" TEXT[],
    "custo_hora" DECIMAL(12,2) NOT NULL,
    "comissao_pct" DECIMAL(5,2) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tecnico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cliente_cpf_cnpj_key" ON "cliente"("cpf_cnpj");

-- CreateIndex
CREATE INDEX "cliente_nome_idx" ON "cliente"("nome");

-- CreateIndex
CREATE INDEX "local_cliente_id_idx" ON "local"("cliente_id");

-- CreateIndex
CREATE INDEX "equipamento_local_id_idx" ON "equipamento"("local_id");

-- CreateIndex
CREATE UNIQUE INDEX "servico_codigo_key" ON "servico"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "peca_codigo_key" ON "peca"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "tecnico_usuario_id_key" ON "tecnico"("usuario_id");

-- AddForeignKey
ALTER TABLE "portal_convite" ADD CONSTRAINT "portal_convite_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "local" ADD CONSTRAINT "local_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipamento" ADD CONSTRAINT "equipamento_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "local"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tecnico" ADD CONSTRAINT "tecnico_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Valores monetários e estoque mínimo não negativos; comissão entre 0 e 100.
ALTER TABLE "servico" ADD CONSTRAINT "servico_valores_ck" CHECK ("preco" >= 0 AND "custo" >= 0);
ALTER TABLE "peca" ADD CONSTRAINT "peca_valores_ck" CHECK ("preco" >= 0 AND "custo" >= 0 AND "estoque_min" >= 0);
ALTER TABLE "tecnico" ADD CONSTRAINT "tecnico_valores_ck" CHECK ("custo_hora" >= 0 AND "comissao_pct" BETWEEN 0 AND 100);
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_cpf_cnpj_ck" CHECK ("cpf_cnpj" ~ '^([0-9]{11}|[0-9]{14})$');
