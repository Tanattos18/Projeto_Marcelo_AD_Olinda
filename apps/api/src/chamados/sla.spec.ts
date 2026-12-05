import { situacaoSla, venceEm } from './sla';

describe('situacaoSla', () => {
  const criadoEm = new Date('2026-01-01T00:00:00Z');
  const c = { criadoEm, slaVenceEm: venceEm(criadoEm, 10), status: 'aberto' as const };
  const em = (h: number) => new Date(criadoEm.getTime() + h * 3_600_000);

  it('ok antes de 80%, alerta a partir de 80%, estourado a partir de 100%', () => {
    expect(situacaoSla(c, em(7.9))).toBe('ok');
    expect(situacaoSla(c, em(8))).toBe('alerta');
    expect(situacaoSla(c, em(10))).toBe('estourado');
  });

  it('chamado encerrado não tem SLA', () => {
    expect(situacaoSla({ ...c, status: 'concluido' }, em(20))).toBeNull();
    expect(situacaoSla({ ...c, status: 'cancelado' }, em(20))).toBeNull();
  });
});
