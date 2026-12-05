'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { LoginResposta } from '@refrigeracao/shared';
import { api, COOKIE_AT, COOKIE_RT, gravarSessao, mensagemErro } from '@/lib/api';

/** `link`: ação que termina fora do sistema (ex.: abrir o WhatsApp com a mensagem pronta). */
export type Estado = { erro?: string; ok?: string; link?: string } | undefined;
const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function loginAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    const s = await api<LoginResposta>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: txt(f, 'email'), senha: String(f.get('senha') ?? '') }),
    });
    gravarSessao(await cookies(), s);
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect('/');
}

export async function logoutAction() {
  const jar = await cookies();
  const rt = jar.get(COOKIE_RT)?.value;
  if (rt) await api('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: rt }) }).catch(() => {});
  jar.delete(COOKIE_AT);
  jar.delete(COOKIE_RT);
  redirect('/login');
}

export async function esqueciSenhaAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    await api('/auth/esqueci-senha', { method: 'POST', body: JSON.stringify({ email: txt(f, 'email') }) });
    return { ok: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.' };
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

export async function redefinirSenhaAction(_: Estado, f: FormData): Promise<Estado> {
  const novaSenha = String(f.get('novaSenha') ?? '');
  if (novaSenha !== f.get('confirmacao')) return { erro: 'As senhas não conferem.' };
  try {
    await api('/auth/redefinir-senha', { method: 'POST', body: JSON.stringify({ token: txt(f, 'token'), novaSenha }) });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  redirect('/login?senha=redefinida');
}

export async function criarUsuarioAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    await api('/usuarios', {
      method: 'POST',
      body: JSON.stringify({ nome: txt(f, 'nome'), email: txt(f, 'email'), perfil: txt(f, 'perfil'), senha: String(f.get('senha') ?? '') }),
    });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath('/usuarios');
  return { ok: 'Usuário criado.' };
}

export async function alterarUsuarioAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    await api(`/usuarios/${txt(f, 'id')}`, {
      method: 'PATCH',
      body: JSON.stringify({ perfil: txt(f, 'perfil'), ativo: f.get('ativo') === 'on' }),
    });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath('/usuarios');
  return { ok: 'Salvo.' };
}

export async function salvarEmpresaAction(_: Estado, f: FormData): Promise<Estado> {
  const so = (k: string) => txt(f, k).replace(/\D/g, '');
  const opc = (k: string) => txt(f, k) || undefined;
  try {
    await api('/empresa-config', {
      method: 'PUT',
      body: JSON.stringify({
        razaoSocial: txt(f, 'razaoSocial'),
        nomeFantasia: txt(f, 'nomeFantasia'),
        cnpj: so('cnpj'),
        inscricaoMunicipal: opc('inscricaoMunicipal'),
        email: opc('email'),
        telefone: opc('telefone'),
        enderecoJson: {
          logradouro: txt(f, 'end.logradouro'),
          numero: txt(f, 'end.numero'),
          complemento: opc('end.complemento'),
          bairro: txt(f, 'end.bairro'),
          cidade: txt(f, 'end.cidade'),
          uf: txt(f, 'end.uf'),
          cep: txt(f, 'end.cep'),
          ibge: opc('end.ibge'),
        },
        ...(txt(f, 'nfse.aliquotaIss') && {
          nfseJson: {
            aliquotaIss: Number(txt(f, 'nfse.aliquotaIss').replace(',', '.')),
            codigoTributarioMunicipio: opc('nfse.codigoTributarioMunicipio'),
            optanteSimples: f.get('nfse.optanteSimples') === 'on',
            incluirPecas: f.get('nfse.incluirPecas') === 'on',
          },
        }),
        regraComissaoJson: { base: txt(f, 'comissao.base') || 'servicos_e_pecas' },
        slaJson: Object.fromEntries(['baixa', 'media', 'alta', 'urgente'].map((p) => [p, Number(txt(f, `sla.${p}`))])),
      }),
    });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath('/', 'layout');
  return { ok: 'Dados da empresa salvos.' };
}
