import { MessageCircle } from 'lucide-react';
import { enviarDocumentoAction } from '@/app/(app)/whatsapp/actions';
import { Form } from './form';

/** Botão "Enviar por WhatsApp" para orçamento, OS ou NFS-e (RF-REF-011/026). */
export function EnviarWhatsApp({ tipo, id }: { tipo: 'orcamento' | 'os' | 'nfse'; id: string }) {
  return (
    <Form action={enviarDocumentoAction} enviar="Enviar por WhatsApp" className="space-y-2">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={id} />
      <p className="flex items-center gap-1 text-xs text-muted">
        <MessageCircle aria-hidden className="h-3.5 w-3.5" /> Gera a mensagem com link do PDF (válido 7 dias) e registra no histórico.
      </p>
    </Form>
  );
}
