import type { Endereco } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { dataBR } from '@/lib/formato';
import { Card } from '@/components/ui';

type Local = {
  id: string;
  apelido: string;
  enderecoJson: Endereco;
  equipamentos: { id: string; tipo: string; marca: string | null; modelo: string | null; capacidade: string | null; serie: string | null; garantiaFim: string | null }[];
};

export default async function EquipamentosPortal() {
  const locais = await api<Local[]>('/portal/equipamentos');
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Meus equipamentos</h1>
      {locais.length === 0 && <Card className="text-sm text-muted">Nenhum equipamento cadastrado.</Card>}
      {locais.map((l) => (
        <Card key={l.id} className="space-y-2">
          <h2 className="font-medium">{l.apelido}</h2>
          <p className="text-sm text-muted">{l.enderecoJson.logradouro}, {l.enderecoJson.numero} — {l.enderecoJson.bairro}</p>
          <ul className="divide-y divide-border text-sm">
            {l.equipamentos.map((e) => (
              <li key={e.id} className="py-2">
                <span className="font-medium">{[e.tipo, e.marca, e.modelo].filter(Boolean).join(' ')}</span>
                <span className="block text-xs text-muted">
                  {[e.capacidade, e.serie && `série ${e.serie}`, e.garantiaFim && `garantia até ${dataBR(e.garantiaFim)}`].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
