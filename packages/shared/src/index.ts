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
