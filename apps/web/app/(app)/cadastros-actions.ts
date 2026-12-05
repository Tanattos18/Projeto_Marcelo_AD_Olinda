'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, mensagemErro } from '@/lib/api';
import type { Estado } from '@/app/actions';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
/** Aceita "1.234,56" ou "1234.56". */
const numero = (f: FormData, k: string) => {
  const v = txt(f, k);
  return Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v);
};
const endereco = (f: FormData, p = 'end') =>
  Object.fromEntries(['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'ibge'].map((k) => [k, txt(f, `${p}.${k}`)]));

async function enviar(path: string, method: 'POST' | 'PATCH', body: object, revalidar: string): Promise<Estado & { id?: string }> {
  try {
    const r = await api<{ id: string }>(path, { method, body: JSON.stringify(body) });
    revalidatePath(revalidar);
    return { ok: 'Salvo.', id: r.id };
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

// ---- Clientes ----
const cliente = (f: FormData) => ({
  nome: txt(f, 'nome'),
  nomeFantasia: txt(f, 'nomeFantasia'),
  cpfCnpj: txt(f, 'cpfCnpj'),
  email: txt(f, 'email'),
  telefone: txt(f, 'telefone'),
  obs: txt(f, 'obs'),
  consentimentoComunicacao: f.get('consentimentoComunicacao') === 'on',
  enderecoJson: endereco(f),
});

export async function criarClienteAction(_: Estado, f: FormData): Promise<Estado> {
  const r = await enviar('/clientes', 'POST', cliente(f), '/clientes');
  if (r.erro) return r;
  redirect(`/clientes/${r.id}`);
}

export async function alterarClienteAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/clientes/${txt(f, 'id')}`, 'PATCH', { ...cliente(f), ativo: f.get('ativo') === 'on' }, '/clientes');
}

const local = (f: FormData) => ({
  apelido: txt(f, 'apelido'),
  contato: txt(f, 'contato'),
  acesso: txt(f, 'acesso'),
  enderecoJson: endereco(f),
});

export async function criarLocalAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/clientes/${txt(f, 'clienteId')}/locais`, 'POST', local(f), `/clientes/${txt(f, 'clienteId')}`);
}

export async function alterarLocalAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/locais/${txt(f, 'id')}`, 'PATCH', { ...local(f), ativo: f.get('ativo') === 'on' }, `/clientes/${txt(f, 'clienteId')}`);
}

const equipamento = (f: FormData) => ({
  tipo: txt(f, 'tipo'),
  marca: txt(f, 'marca'),
  modelo: txt(f, 'modelo'),
  serie: txt(f, 'serie'),
  capacidade: txt(f, 'capacidade'),
  garantiaFim: txt(f, 'garantiaFim'),
});

export async function criarEquipamentoAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/locais/${txt(f, 'localId')}/equipamentos`, 'POST', equipamento(f), `/clientes/${txt(f, 'clienteId')}`);
}

export async function alterarEquipamentoAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(
    `/equipamentos/${txt(f, 'id')}`,
    'PATCH',
    { ...equipamento(f), ativo: f.get('ativo') === 'on' },
    `/clientes/${txt(f, 'clienteId')}`,
  );
}

// ---- Catálogo ----
const servico = (f: FormData) => ({
  codigo: txt(f, 'codigo'),
  descricao: txt(f, 'descricao'),
  preco: numero(f, 'preco'),
  custo: numero(f, 'custo'),
  checklistModeloId: txt(f, 'checklistModeloId') || null,
  codigoFiscal: txt(f, 'codigoFiscal') || null,
});

export async function criarServicoAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar('/servicos', 'POST', servico(f), '/servicos');
}
export async function alterarServicoAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/servicos/${txt(f, 'id')}`, 'PATCH', { ...servico(f), ativo: f.get('ativo') === 'on' }, '/servicos');
}

const peca = (f: FormData) => ({
  codigo: txt(f, 'codigo'),
  descricao: txt(f, 'descricao'),
  unidade: txt(f, 'unidade'),
  preco: numero(f, 'preco'),
  custo: numero(f, 'custo'),
  estoqueMin: numero(f, 'estoqueMin'),
});

export async function criarPecaAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar('/pecas', 'POST', peca(f), '/pecas');
}
export async function alterarPecaAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/pecas/${txt(f, 'id')}`, 'PATCH', { ...peca(f), ativo: f.get('ativo') === 'on' }, '/pecas');
}

// ---- Técnicos ----
const tecnico = (f: FormData) => ({
  especialidades: txt(f, 'especialidades').split(','),
  custoHora: numero(f, 'custoHora'),
  comissaoPct: numero(f, 'comissaoPct'),
});

export async function criarTecnicoAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar('/tecnicos', 'POST', { ...tecnico(f), usuarioId: txt(f, 'usuarioId') }, '/tecnicos');
}
export async function alterarTecnicoAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/tecnicos/${txt(f, 'id')}`, 'PATCH', { ...tecnico(f), ativo: f.get('ativo') === 'on' }, '/tecnicos');
}

// ---- Modelos de checklist ----
const modelo = (f: FormData) => ({ nome: txt(f, 'nome'), itens: txt(f, 'itens').split('\n') });

export async function criarModeloAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar('/checklist-modelos', 'POST', modelo(f), '/checklists');
}
export async function alterarModeloAction(_: Estado, f: FormData): Promise<Estado> {
  return enviar(`/checklist-modelos/${txt(f, 'id')}`, 'PATCH', { ...modelo(f), ativo: f.get('ativo') === 'on' }, '/checklists');
}

// ---- Convite do portal ----
export async function convidarPortalAction(_: Estado, f: FormData): Promise<Estado> {
  try {
    const r = await api<{ link: string }>('/portal-convites', {
      method: 'POST',
      body: JSON.stringify({ clienteId: txt(f, 'clienteId'), email: txt(f, 'email') }),
    });
    const telefone = txt(f, 'telefone').replace(/\D/g, '');
    const texto = `Olá! Crie seu acesso ao portal de atendimento (válido por 7 dias): ${r.link}`;
    return {
      ok: `Convite criado (válido por 7 dias, uso único): ${r.link}`,
      ...(telefone && { link: `https://wa.me/${telefone.length <= 11 ? `55${telefone}` : telefone}?text=${encodeURIComponent(texto)}` }),
    };
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
}

// ---- LGPD ----
export async function anonimizarClienteAction(_: Estado, f: FormData): Promise<Estado> {
  const id = txt(f, 'id');
  try {
    await api(`/clientes/${id}/lgpd/anonimizar`, {
      method: 'POST',
      body: JSON.stringify({ confirmacao: txt(f, 'confirmacao'), motivo: txt(f, 'motivo') }),
    });
  } catch (e) {
    return { erro: mensagemErro(e) };
  }
  revalidatePath(`/clientes/${id}`);
  return { ok: 'Cliente anonimizado.' };
}
