export const PERFIS = [
  'admin',
  'gestor',
  'atendente',
  'tecnico',
  'financeiro',
  'estoque',
  'cliente_portal',
] as const;
export type Perfil = (typeof PERFIS)[number];

export const PERFIL_LABEL: Record<Perfil, string> = {
  admin: 'Administrador',
  gestor: 'Gestor',
  atendente: 'Atendente',
  tecnico: 'Técnico',
  financeiro: 'Financeiro',
  estoque: 'Estoque',
  cliente_portal: 'Cliente (portal)',
};

/** Formato padrão de erro da API. */
export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface UsuarioPublico {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  ativo: boolean;
}

export interface LoginResposta {
  accessToken: string;
  refreshToken: string;
  usuario: UsuarioPublico;
}

const soDigitos = (v: string) => v.replace(/\D/g, '');

function digitoVerificador(base: string, pesoInicial: number): number {
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

function cnpjDigito(base: string): number {
  const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const resto = pesos.reduce((s, p, i) => s + Number(base[i]) * p, 0) % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** Valida CPF (11) ou CNPJ (14) pelos dígitos verificadores. Aceita com ou sem máscara. */
export function cpfCnpjValido(valor: string): boolean {
  const d = soDigitos(valor);
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) {
    return digitoVerificador(d.slice(0, 9), 10) === +d[9] && digitoVerificador(d.slice(0, 10), 11) === +d[10];
  }
  if (d.length === 14) {
    return cnpjDigito(d.slice(0, 12)) === +d[12] && cnpjDigito(d.slice(0, 13)) === +d[13];
  }
  return false;
}

/** Formata CPF/CNPJ (000.000.000-00 / 00.000.000/0000-00). */
export function formatarCpfCnpj(valor: string): string {
  const d = soDigitos(valor);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return valor;
}

/** Máscara para listagens (LGPD): ***.456.789-** / **.345.678/0001-**. */
export function mascararCpfCnpj(valor: string): string {
  const f = formatarCpfCnpj(valor);
  return soDigitos(valor).length === 11 ? `***${f.slice(3, 11)}-**` : `**${f.slice(2, 15)}-**`;
}

export interface Endereco {
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  /** Código IBGE do município (preenchido pela busca de CEP). */
  ibge?: string;
}

export interface Pagina<T> {
  itens: T[];
  total: number;
}
