import { montarChecklist } from './execucao.service';

describe('montarChecklist', () => {
  it('junta perguntas do modelo com respostas gravadas, sem duplicar nem perder resposta', () => {
    const r = montarChecklist(
      ['Limpar filtro', 'Medir pressão', 'Limpar filtro'],
      [
        { pergunta: 'Medir pressão', resposta: 'ok', obs: '120 psi' },
        { pergunta: 'Pergunta de modelo removido', resposta: 'nao_ok' },
      ],
    );
    expect(r).toEqual([
      { pergunta: 'Limpar filtro', resposta: null },
      { pergunta: 'Medir pressão', resposta: 'ok', obs: '120 psi' },
      { pergunta: 'Pergunta de modelo removido', resposta: 'nao_ok' },
    ]);
  });
});
