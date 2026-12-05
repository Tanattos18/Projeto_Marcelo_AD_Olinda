import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error';

export interface EnvioWhatsApp {
  telefone: string;
  texto: string;
}

/** `link`: o usuário conclui o envio pelo WhatsApp dele. `enviado`: o provedor já entregou. */
export type ResultadoEnvio = { modo: 'link'; link: string } | { modo: 'enviado'; idExterno: string };

/** Contrato do WhatsApp (seção 5.10). Inbox, vínculos e envio de PDF funcionam igual em qualquer implementação. */
export abstract class WhatsAppProvider {
  abstract readonly nome: string;
  abstract enviar(d: EnvioWhatsApp): Promise<ResultadoEnvio>;
}

/** Só dígitos, com DDI 55 quando vier no formato nacional (DDD + número). */
export function normalizarTelefone(t: string) {
  const d = t.replace(/\D/g, '');
  return d.length === 10 || d.length === 11 ? `55${d}` : d;
}

/** MVP: gera o link wa.me com o texto pronto; o usuário envia pelo WhatsApp dele. Não lê conversas. */
@Injectable()
export class ManualWhatsAppProvider extends WhatsAppProvider {
  readonly nome = 'manual';
  async enviar(d: EnvioWhatsApp): Promise<ResultadoEnvio> {
    return { modo: 'link', link: `https://wa.me/${normalizarTelefone(d.telefone)}?text=${encodeURIComponent(d.texto)}` };
  }
}

/** Fase 2 (Meta Cloud API oficial): envio programático, webhook e templates. Não implementado no MVP. */
@Injectable()
export class CloudApiWhatsAppProvider extends WhatsAppProvider {
  readonly nome = 'cloud_api';
  async enviar(): Promise<ResultadoEnvio> {
    throw new AppError(HttpStatus.NOT_IMPLEMENTED, 'FASE_2', 'WhatsApp Cloud API é da fase 2. Use WHATSAPP_PROVIDER=manual.');
  }
}
