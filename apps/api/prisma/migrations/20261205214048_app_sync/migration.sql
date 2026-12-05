-- CreateTable
CREATE TABLE "app_mutacao" (
    "id" TEXT NOT NULL,
    "usuario_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "os_id" UUID NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "erro" TEXT,
    "processada_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_mutacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "app_mutacao_usuario_id_processada_em_idx" ON "app_mutacao"("usuario_id", "processada_em");
