-- CreateEnum
CREATE TYPE "tipo_foto" AS ENUM ('antes', 'depois', 'laudo', 'assinatura');

-- AlterTable
ALTER TABLE "servico" ADD COLUMN     "checklist_modelo_id" UUID;

-- CreateTable
CREATE TABLE "checklist_modelo" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "itens" TEXT[],
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por" UUID,
    "alterado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alterado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "checklist_modelo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_foto" (
    "id" UUID NOT NULL,
    "os_id" UUID NOT NULL,
    "tipo" "tipo_foto" NOT NULL,
    "chave" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "criado_offline" BOOLEAN NOT NULL DEFAULT false,
    "id_cliente" TEXT,
    "criado_por" UUID,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "os_foto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_reabertura" (
    "id" UUID NOT NULL,
    "os_id" UUID NOT NULL,
    "motivo" TEXT NOT NULL,
    "usuario_id" UUID NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "os_reabertura_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "os_foto_id_cliente_key" ON "os_foto"("id_cliente");

-- CreateIndex
CREATE INDEX "os_foto_os_id_idx" ON "os_foto"("os_id");

-- CreateIndex
CREATE INDEX "os_reabertura_os_id_idx" ON "os_reabertura"("os_id");

-- AddForeignKey
ALTER TABLE "servico" ADD CONSTRAINT "servico_checklist_modelo_id_fkey" FOREIGN KEY ("checklist_modelo_id") REFERENCES "checklist_modelo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_foto" ADD CONSTRAINT "os_foto_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_reabertura" ADD CONSTRAINT "os_reabertura_os_id_fkey" FOREIGN KEY ("os_id") REFERENCES "os"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
