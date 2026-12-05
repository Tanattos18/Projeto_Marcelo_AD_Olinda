import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import puppeteer, { Browser } from 'puppeteer';

/** Escapa texto para HTML (todo dado do usuário que entra no template passa por aqui). */
export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const brl = (v: unknown) =>
  Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const dataBR = (d: Date | string | null | undefined, hora = false) =>
  d
    ? new Date(d).toLocaleString('pt-BR', {
        dateStyle: 'short',
        ...(hora ? { timeStyle: 'short', timeZone: 'America/Sao_Paulo' } : { timeZone: 'UTC' }),
      })
    : '—';

/** CSS comum dos documentos (A4). */
export const CSS = `
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #0f172a; margin: 0; }
  h1 { font-size: 18px; margin: 0; } h2 { font-size: 12px; margin: 16px 0 6px; text-transform: uppercase; color: #0369a1; }
  .topo { display: flex; justify-content: space-between; border-bottom: 2px solid #0369a1; padding-bottom: 8px; }
  .muted { color: #64748b; } .dir { text-align: right; }
  table { width: 100%; border-collapse: collapse; } th, td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; }
  .total td { font-weight: bold; font-size: 13px; border-top: 2px solid #0f172a; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; }
  .assinatura { margin-top: 48px; display: flex; gap: 48px; } .assinatura div { flex: 1; border-top: 1px solid #0f172a; text-align: center; padding-top: 4px; }
  img.foto { width: 31%; height: 150px; object-fit: cover; margin: 0 1% 8px 0; border: 1px solid #e2e8f0; }
`;

/** Gera PDF a partir de HTML com Chrome headless (um navegador reaproveitado entre chamadas). */
@Injectable()
export class PdfService implements OnModuleDestroy {
  private readonly logger = new Logger('Pdf');
  private browser?: Promise<Browser>;

  private navegador() {
    this.browser ??= puppeteer
      .launch({
        headless: 'shell',
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
      })
      .catch((e) => {
        // Não guarda a falha: a próxima chamada tenta abrir o navegador de novo.
        this.browser = undefined;
        throw e;
      });
    return this.browser;
  }

  async gerar(html: string): Promise<Buffer> {
    const page = await (await this.navegador()).newPage();
    try {
      await page.setContent(html, { waitUntil: 'load' });
      return Buffer.from(
        await page.pdf({ format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '14mm', left: '12mm', right: '12mm' } }),
      );
    } catch (e) {
      // Navegador morto (ex.: processo do Chrome encerrado): força relançar na próxima.
      this.logger.error(e);
      this.browser = undefined;
      throw e;
    } finally {
      await page.close().catch(() => {});
    }
  }

  async onModuleDestroy() {
    await (await this.browser?.catch(() => undefined))?.close();
  }
}

@Global()
@Module({ providers: [PdfService], exports: [PdfService] })
export class PdfModule {}
