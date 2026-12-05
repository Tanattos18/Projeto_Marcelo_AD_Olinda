import { HttpStatus, ValidationError } from '@nestjs/common';
import { AppError } from './app-error';

/** Mensagens padrão do class-validator em português, por tipo de regra. */
const MENSAGENS: Record<string, string> = {
  isString: 'obrigatório',
  isNotEmpty: 'obrigatório',
  isLength: 'tamanho inválido',
  isEmail: 'e-mail inválido',
  isNumber: 'número inválido',
  isInt: 'número inteiro inválido',
  min: 'valor abaixo do mínimo',
  max: 'valor acima do máximo',
  isIn: 'opção inválida',
  isUUID: 'identificador inválido',
  isDateString: 'data inválida',
  isBoolean: 'valor inválido',
  isArray: 'lista inválida',
  arrayMaxSize: 'itens demais',
  matches: 'formato inválido',
  whitelistValidation: 'campo não permitido',
  nestedValidation: 'inválido',
};

export interface ErroCampo {
  campo: string;
  erros: string[];
}

/** Achata erros aninhados (ex.: enderecoJson.cep) e traduz as mensagens padrão. */
export function errosDeValidacao(erros: ValidationError[], prefixo = ''): ErroCampo[] {
  return erros.flatMap((e) => {
    const campo = prefixo + e.property;
    const proprios = Object.entries(e.constraints ?? {}).map(([regra, msg]) =>
      // Mensagem padrão começa com o nome da propriedade; mensagem customizada (já em pt-BR) é mantida.
      msg.startsWith(`${e.property} `) || msg.startsWith('property ') ? (MENSAGENS[regra] ?? 'inválido') : msg,
    );
    return [
      ...(proprios.length ? [{ campo, erros: proprios }] : []),
      ...errosDeValidacao(e.children ?? [], `${campo}.`),
    ];
  });
}

export const erroValidacao = (erros: ValidationError[]) =>
  new AppError(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Dados inválidos.', errosDeValidacao(erros));
