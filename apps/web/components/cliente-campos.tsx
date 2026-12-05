import { formatarCpfCnpj, type Endereco } from '@refrigeracao/shared';
import { EnderecoCampos } from './endereco-campos';
import { Campo, Label } from './ui';

export type ClienteForm = {
  tipo: 'PF' | 'PJ';
  nome: string;
  nomeFantasia: string | null;
  cpfCnpj: string;
  email: string | null;
  telefone: string | null;
  obs: string | null;
  consentimentoComunicacao: boolean;
  enderecoJson: Endereco;
};

/** Campos do cliente, compartilhados entre "novo" e "editar". */
export function ClienteCampos({ c }: { c?: ClienteForm }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-6">
        <Campo className="sm:col-span-4" nome="nome" label="Nome / Razão social" valor={c?.nome} required minLength={2} />
        <Campo className="sm:col-span-2" nome="cpfCnpj" label="CPF / CNPJ" valor={c && formatarCpfCnpj(c.cpfCnpj)} required />
        <Campo className="sm:col-span-2" nome="nomeFantasia" label="Nome fantasia" valor={c?.nomeFantasia} />
        <Campo className="sm:col-span-2" nome="email" label="E-mail" type="email" valor={c?.email} />
        <Campo className="sm:col-span-2" nome="telefone" label="Telefone / WhatsApp" valor={c?.telefone} />
      </div>
      <h2 className="pt-2 font-medium">Endereço principal</h2>
      <EnderecoCampos valor={c?.enderecoJson} />
      <div className="space-y-1.5">
        <Label htmlFor="obs">Observações</Label>
        <textarea
          id="obs"
          name="obs"
          defaultValue={c?.obs ?? ''}
          rows={2}
          className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary"
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="consentimentoComunicacao" defaultChecked={c?.consentimentoComunicacao} className="h-4 w-4 accent-primary" />
        Cliente autoriza receber comunicações por WhatsApp/e-mail (LGPD)
      </label>
    </>
  );
}
