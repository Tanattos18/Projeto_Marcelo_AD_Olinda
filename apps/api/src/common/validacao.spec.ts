import { ValidationError } from '@nestjs/common';
import { errosDeValidacao } from './validacao';

describe('errosDeValidacao', () => {
  it('traduz mensagem padrão, mantém customizada e achata aninhados', () => {
    const erros = [
      { property: 'tipo', constraints: { isLength: 'tipo must be longer than or equal to 1 characters' } },
      {
        property: 'enderecoJson',
        children: [{ property: 'cep', constraints: { matches: 'CEP deve ter 8 dígitos' } }],
      },
    ] as ValidationError[];
    expect(errosDeValidacao(erros)).toEqual([
      { campo: 'tipo', erros: ['tamanho inválido'] },
      { campo: 'enderecoJson.cep', erros: ['CEP deve ter 8 dígitos'] },
    ]);
  });
});
