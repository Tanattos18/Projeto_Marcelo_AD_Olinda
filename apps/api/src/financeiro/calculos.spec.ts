import { comissaoDaParcela, dividirParcelas, fracaoBase } from './calculos';

describe('dividirParcelas', () => {
  it('divide em centavos e a soma bate com o total', () => {
    const p = dividirParcelas('100.00', 3).map(String);
    expect(p).toEqual(['33.34', '33.33', '33.33']);
    expect(dividirParcelas('0.05', 2).map(String)).toEqual(['0.03', '0.02']);
  });
});

describe('comissão (RN-REF-006)', () => {
  it('padrão: serviços + peças com desconto → base = valor da parcela', () => {
    const f = fracaoBase({ base: 'servicos_e_pecas' }, 400, 100);
    expect(comissaoDaParcela('225.00', f, 10)).toEqual({ base: expect.anything(), valor: expect.anything() });
    const c = comissaoDaParcela('225.00', f, 10);
    expect([c.base.toString(), c.valor.toString()]).toEqual(['225', '22.5']);
  });

  it('só serviços: base proporcional à parte de serviços', () => {
    const f = fracaoBase({ base: 'servicos' }, 400, 100); // 80%
    const c = comissaoDaParcela('450.00', f, 10);
    expect([c.base.toString(), c.valor.toString()]).toEqual(['360', '36']);
  });
});
