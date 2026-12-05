import { Transform, Type } from 'class-transformer';
import {
  IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min, registerDecorator, ValidationOptions,
} from 'class-validator';
import { cpfCnpjValido, type Perfil } from '@refrigeracao/shared';

/** Perfis da empresa (todos menos o cliente do portal). */
export const INTERNOS: Perfil[] = ['admin', 'gestor', 'atendente', 'tecnico', 'financeiro', 'estoque'];

/** Remove tudo que não é dígito (CPF, CNPJ, CEP digitados com máscara). */
export const SoDigitos = () => Transform(({ value }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value));
/** String vazia vira undefined (campo opcional deixado em branco no formulário). */
export const VazioUndefined = () => Transform(({ value }) => (value === '' ? undefined : value));

export function IsCpfCnpj(opts?: ValidationOptions) {
  return (obj: object, prop: string) =>
    registerDecorator({
      name: 'isCpfCnpj',
      target: obj.constructor,
      propertyName: prop,
      options: { message: 'CPF/CNPJ inválido', ...opts },
      validator: { validate: (v: unknown) => typeof v === 'string' && cpfCnpjValido(v) },
    });
}

export class EnderecoDto {
  @IsString() @Length(1, 200) logradouro: string;
  @IsString() @Length(1, 20) numero: string;
  @IsOptional() @VazioUndefined() @IsString() complemento?: string;
  @IsString() @Length(1, 100) bairro: string;
  @IsString() @Length(1, 100) cidade: string;
  @Transform(({ value }) => String(value ?? '').toUpperCase()) @Length(2, 2) uf: string;
  @SoDigitos() @Matches(/^\d{8}$/, { message: 'CEP deve ter 8 dígitos' }) cep: string;
  /** Código IBGE do município (vem da busca de CEP; usado na NFS-e). */
  @IsOptional() @VazioUndefined() @Matches(/^\d{7}$/) ibge?: string;
}

export class ListagemQuery {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) porPagina = 20;
  /** Padrão: só ativos. */
  @IsOptional() @IsIn(['ativos', 'inativos', 'todos']) situacao: 'ativos' | 'inativos' | 'todos' = 'ativos';
}

export const filtroSituacao = (s: ListagemQuery['situacao']) =>
  s === 'todos' ? {} : { ativo: s === 'ativos' };

export const paginar = (q: ListagemQuery) => ({ skip: (q.pagina - 1) * q.porPagina, take: q.porPagina });
