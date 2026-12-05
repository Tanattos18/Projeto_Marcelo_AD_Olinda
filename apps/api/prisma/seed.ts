import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@refrigeracao.local').toLowerCase();
  const senha = process.env.SEED_ADMIN_SENHA;
  if (!senha) throw new Error('Defina SEED_ADMIN_SENHA no .env');

  // Idempotente: não sobrescreve senha de admin já existente.
  await prisma.usuario.upsert({
    where: { email },
    update: {},
    create: { nome: 'Administrador', email, perfil: 'admin', senhaHash: await argon2.hash(senha, { type: argon2.argon2id }) },
  });

  await prisma.empresaConfig.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      razaoSocial: 'Empresa de Refrigeração LTDA (placeholder)',
      nomeFantasia: 'Refrigeração Modelo',
      cnpj: '00000000000000',
      email: 'contato@refrigeracao.local',
      telefone: '(62) 0000-0000',
      enderecoJson: {
        logradouro: 'Rua Exemplo',
        numero: '0',
        bairro: 'Centro',
        cidade: 'Goiânia',
        uf: 'GO',
        cep: '74000000',
      },
    },
  });
  console.log(`Seed ok. Admin: ${email}`);
}

main().finally(() => prisma.$disconnect());
