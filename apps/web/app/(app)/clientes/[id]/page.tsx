import Link from 'next/link';
import { MapPin, Plus } from 'lucide-react';
import type { Endereco, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { dataBR, pode } from '@/lib/formato';
import {
  alterarClienteAction, alterarEquipamentoAction, convidarPortalAction, anonimizarClienteAction, alterarLocalAction, criarEquipamentoAction, criarLocalAction,
} from '../../cadastros-actions';
import { ClienteCampos, type ClienteForm } from '@/components/cliente-campos';
import { EnderecoCampos } from '@/components/endereco-campos';
import { Form } from '@/components/form';
import { Badge, Button, Campo, Card, Tabela, Td, Th } from '@/components/ui';

type Equipamento = {
  id: string;
  tipo: string;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  capacidade: string | null;
  garantiaFim: string | null;
  ativo: boolean;
};
type Local = {
  id: string;
  apelido: string;
  enderecoJson: Endereco;
  contato: string | null;
  acesso: string | null;
  ativo: boolean;
  equipamentos: Equipamento[];
};
type Cliente = ClienteForm & { id: string; ativo: boolean; locais: Local[] };

const TIPOS_EQUIP = ['Split hi-wall', 'Cassete', 'Piso-teto', 'Janela', 'Multi-split', 'VRF/VRV', 'Câmara fria', 'Chiller', 'Self contained', 'Outro'];

const Ativo = ({ ativo }: { ativo: boolean }) => (
  <label className="flex items-center gap-2 text-sm">
    <input type="checkbox" name="ativo" defaultChecked={ativo} className="h-4 w-4 accent-primary" /> Ativo
  </label>
);

function EquipamentoCampos({ e }: { e?: Equipamento }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div className="space-y-1.5">
        <Campo nome="tipo" label="Tipo" valor={e?.tipo} list="tipos-equip" required />
      </div>
      <Campo nome="marca" label="Marca" valor={e?.marca} />
      <Campo nome="modelo" label="Modelo" valor={e?.modelo} />
      <Campo nome="capacidade" label="Capacidade" valor={e?.capacidade} placeholder="ex.: 12000 BTU" />
      <Campo nome="serie" label="Nº de série" valor={e?.serie} />
      <Campo nome="garantiaFim" label="Garantia até" type="date" valor={e?.garantiaFim?.slice(0, 10)} />
    </div>
  );
}

function LocalCampos({ l, prefixo }: { l?: Local; prefixo: string }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo nome="apelido" label="Apelido do local" valor={l?.apelido} required placeholder="ex.: Matriz, Casa de praia" />
        <Campo nome="contato" label="Contato no local" valor={l?.contato} />
        <Campo nome="acesso" label="Acesso (portaria, horários…)" valor={l?.acesso} />
      </div>
      <EnderecoCampos valor={l?.enderecoJson} prefixo={prefixo} />
    </>
  );
}

export default async function ClientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [eu, c] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<Cliente>(`/clientes/${id}`)]);
  const editor = pode(eu.perfil, 'clientes');

  return (
    <div className="space-y-6">
      <datalist id="tipos-equip">
        {TIPOS_EQUIP.map((t) => <option key={t} value={t} />)}
      </datalist>

      <div>
        <Link href="/clientes" className="text-sm text-primary hover:underline">← Clientes</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            {c.nome} {!c.ativo && <Badge tom="inativo">inativo</Badge>}
          </h1>
          <div className="flex gap-2">
            <Link href={`/chamados?${new URLSearchParams({ q: c.nome, escopo: 'todos' })}`}>
              <Button variant="outline">Chamados</Button>
            </Link>
            {c.ativo && pode(eu.perfil, 'chamados') && (
              <Link href={`/chamados/novo?clienteId=${c.id}`}>
                <Button>Abrir chamado</Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      <details className="group" open={false}>
        <summary className="cursor-pointer text-sm font-medium text-primary">Dados do cliente</summary>
        <Card className="mt-3">
          {editor ? (
            <Form action={alterarClienteAction} enviar="Salvar cliente">
              <input type="hidden" name="id" value={c.id} />
              <ClienteCampos c={c} />
              <Ativo ativo={c.ativo} />
            </Form>
          ) : (
            <p className="text-sm text-muted">{c.email ?? ''} {c.telefone ?? ''}</p>
          )}
        </Card>
      </details>

      {editor && c.ativo && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-primary">Convidar para o portal do cliente</summary>
          <Card className="mt-3">
            <Form action={convidarPortalAction} enviar="Gerar convite">
              <input type="hidden" name="clienteId" value={c.id} />
              <input type="hidden" name="telefone" value={c.telefone ?? ''} />
              <Campo nome="email" label="E-mail do contato (login do portal)" type="email" valor={c.email} required className="max-w-sm" />
            </Form>
          </Card>
        </details>
      )}

      {pode(eu.perfil, 'cancelarOs') && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-muted">LGPD — dados do titular</summary>
          <Card className="mt-3 space-y-4 text-sm">
            <p>
              <a href={`/arquivos/clientes/${c.id}/lgpd/exportar`} target="_blank" className="text-primary hover:underline">Exportar todos os dados deste cliente (JSON)</a>
            </p>
            <div className="space-y-2">
              <p className="font-medium text-danger">Anonimizar (exclusão LGPD — irreversível)</p>
              <p className="text-muted">Remove nome, documento, contatos e endereço; mantém o histórico de serviços e as notas fiscais (obrigação fiscal) sem identificar a pessoa. Bloqueia o acesso ao portal.</p>
              <Form action={anonimizarClienteAction} enviar="Anonimizar cliente">
                <input type="hidden" name="id" value={c.id} />
                <Campo nome="motivo" label="Motivo" required minLength={5} placeholder="Pedido do titular em 05/12/2026" />
                <Campo nome="confirmacao" label="Digite ANONIMIZAR para confirmar" required pattern="ANONIMIZAR" autoComplete="off" />
              </Form>
            </div>
          </Card>
        </details>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Locais de atendimento e equipamentos</h2>
        {c.locais.length === 0 && <p className="text-sm text-muted">Nenhum local cadastrado.</p>}

        {c.locais.map((l) => (
          <Card key={l.id} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 font-medium">
                  <MapPin aria-hidden className="h-4 w-4 text-primary" /> {l.apelido}
                  {!l.ativo && <Badge tom="inativo">inativo</Badge>}
                </h3>
                <p className="text-sm text-muted">
                  {l.enderecoJson.logradouro}, {l.enderecoJson.numero} — {l.enderecoJson.bairro}, {l.enderecoJson.cidade}/{l.enderecoJson.uf}
                  {l.acesso && ` · Acesso: ${l.acesso}`}
                </p>
              </div>
              {editor && (
                <details>
                  <summary className="cursor-pointer text-sm text-primary">Editar local</summary>
                  <div className="mt-3">
                    <Form action={alterarLocalAction} enviar="Salvar local">
                      <input type="hidden" name="id" value={l.id} />
                      <input type="hidden" name="clienteId" value={c.id} />
                      <LocalCampos l={l} prefixo="end" />
                      <Ativo ativo={l.ativo} />
                    </Form>
                  </div>
                </details>
              )}
            </div>

            <Tabela>
              <thead>
                <tr>
                  <Th>Equipamento</Th>
                  <Th>Marca / modelo</Th>
                  <Th>Capacidade</Th>
                  <Th>Série</Th>
                  <Th>Garantia</Th>
                </tr>
              </thead>
              <tbody>
                {l.equipamentos.length === 0 && (
                  <tr>
                    <Td className="text-muted">Nenhum equipamento.</Td>
                  </tr>
                )}
                {l.equipamentos.map((e) => (
                  <tr key={e.id}>
                    <Td>
                      {editor ? (
                        <details>
                          <summary className="cursor-pointer font-medium text-primary">{e.tipo}</summary>
                          <div className="mt-3 w-[min(80vw,640px)]">
                            <Form action={alterarEquipamentoAction} enviar="Salvar equipamento">
                              <input type="hidden" name="id" value={e.id} />
                              <input type="hidden" name="clienteId" value={c.id} />
                              <EquipamentoCampos e={e} />
                              <Ativo ativo={e.ativo} />
                            </Form>
                          </div>
                        </details>
                      ) : (
                        e.tipo
                      )}
                      {!e.ativo && <Badge tom="inativo">inativo</Badge>}
                    </Td>
                    <Td>{[e.marca, e.modelo].filter(Boolean).join(' ') || '—'}</Td>
                    <Td>{e.capacidade ?? '—'}</Td>
                    <Td>{e.serie ?? '—'}</Td>
                    <Td>{dataBR(e.garantiaFim)}</Td>
                  </tr>
                ))}
              </tbody>
            </Tabela>

            {editor && l.ativo && (
              <details>
                <summary className="flex cursor-pointer items-center gap-1 text-sm font-medium text-primary">
                  <Plus className="h-4 w-4" /> Adicionar equipamento
                </summary>
                <div className="mt-3">
                  <Form action={criarEquipamentoAction} limpar enviar="Adicionar equipamento">
                    <input type="hidden" name="localId" value={l.id} />
                    <input type="hidden" name="clienteId" value={c.id} />
                    <EquipamentoCampos />
                  </Form>
                </div>
              </details>
            )}
          </Card>
        ))}

        {editor && (
          <Card>
            <details>
              <summary className="flex cursor-pointer items-center gap-1 font-medium text-primary">
                <Plus className="h-4 w-4" /> Adicionar local
              </summary>
              <div className="mt-4">
                <Form action={criarLocalAction} limpar enviar="Adicionar local">
                  <input type="hidden" name="clienteId" value={c.id} />
                  <LocalCampos prefixo="end" />
                </Form>
              </div>
            </details>
          </Card>
        )}
      </section>
    </div>
  );
}
