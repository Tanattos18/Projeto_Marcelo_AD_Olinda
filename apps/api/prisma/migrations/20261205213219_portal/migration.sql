-- AlterTable
ALTER TABLE "usuario" ADD COLUMN     "cliente_id" UUID;

-- AddForeignKey
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Login do portal sempre ligado a um cliente; login interno nunca.
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_cliente_portal_ck" CHECK (("perfil" = 'cliente_portal') = ("cliente_id" IS NOT NULL));
