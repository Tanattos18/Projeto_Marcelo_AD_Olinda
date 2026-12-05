import { Prisma } from '@prisma/client';

const D = Prisma.Decimal;

/** Divide o total em N parcelas em centavos; a sobra dos centavos vai na primeira (soma sempre bate). */
export function dividirParcelas(total: Prisma.Decimal.Value, n: number): Prisma.Decimal[] {
  const centavos = new D(total).mul(100).toNumber();
  const base = Math.floor(centavos / n);
  return Array.from({ length: n }, (_, i) => new D(i === 0 ? base + (centavos - base * n) : base).div(100));
}

export type RegraComissao = { base: 'servicos_e_pecas' | 'servicos' };
export const REGRA_PADRAO: RegraComissao = { base: 'servicos_e_pecas' };

/**
 * Fração do valor da OS que entra na base da comissão (RN-REF-006).
 * Padrão: serviços + peças, já com desconto → 100% do valor faturado.
 * "servicos": só a parte de serviços (o desconto é rateado proporcionalmente).
 */
export function fracaoBase(regra: RegraComissao, servicos: Prisma.Decimal.Value, pecas: Prisma.Decimal.Value): Prisma.Decimal {
  const subtotal = new D(servicos).add(pecas);
  if (regra.base === 'servicos_e_pecas' || subtotal.isZero()) return new D(1);
  return new D(servicos).div(subtotal);
}

/** Comissão de uma parcela baixada: base = valor da parcela × fração; valor = base × pct. */
export function comissaoDaParcela(valorParcela: Prisma.Decimal.Value, fracao: Prisma.Decimal, pct: Prisma.Decimal.Value) {
  const base = new D(valorParcela).mul(fracao).toDecimalPlaces(2);
  return { base, valor: base.mul(pct).div(100).toDecimalPlaces(2) };
}
