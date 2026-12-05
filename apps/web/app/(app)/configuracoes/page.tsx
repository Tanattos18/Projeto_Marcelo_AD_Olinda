import { api } from '@/lib/api';
import { salvarEmpresaAction } from '@/app/actions';
import { Form } from '@/components/form';
import { Campo, Card } from '@/components/ui';
import { EnderecoCampos } from '@/components/endereco-campos';
import type { Endereco } from '@refrigeracao/shared';

type Config = {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoMunicipal: string | null;
  email: string | null;
  telefone: string | null;
  enderecoJson: Endereco;
  slaJson: { baixa: number; media: number; alta: number; urgente: number };
};

export default async function ConfiguracoesPage() {
  const c = await api<Config>('/empresa-config');
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dados da empresa</h1>
      <Card>
        <Form action={salvarEmpresaAction} enviar="Salvar">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo nome="razaoSocial" label="Razão social" valor={c.razaoSocial} required />
            <Campo nome="nomeFantasia" label="Nome fantasia" valor={c.nomeFantasia} required />
            <Campo nome="cnpj" label="CNPJ (só números)" valor={c.cnpj} required inputMode="numeric" pattern="\d{14}" />
            <Campo nome="inscricaoMunicipal" label="Inscrição municipal" valor={c.inscricaoMunicipal} />
            <Campo nome="email" label="E-mail" valor={c.email} type="email" />
            <Campo nome="telefone" label="Telefone" valor={c.telefone} />
          </div>
          <h2 className="pt-2 font-medium">Endereço</h2>
          <EnderecoCampos valor={c.enderecoJson} />
          <h2 className="pt-2 font-medium">SLA por prioridade (horas para atendimento)</h2>
          <div className="grid gap-4 sm:grid-cols-4">
            <Campo nome="sla.urgente" label="Urgente" valor={c.slaJson.urgente} type="number" min={1} required />
            <Campo nome="sla.alta" label="Alta" valor={c.slaJson.alta} type="number" min={1} required />
            <Campo nome="sla.media" label="Média" valor={c.slaJson.media} type="number" min={1} required />
            <Campo nome="sla.baixa" label="Baixa" valor={c.slaJson.baixa} type="number" min={1} required />
          </div>
        </Form>
      </Card>
    </div>
  );
}
