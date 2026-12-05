'use client';
import { startTransition, useActionState, useRef } from 'react';
import type { Estado } from '@/app/actions';
import { Alerta, Button, Input } from './ui';

/** Assinatura desenhada na tela (dedo, caneta ou mouse) enviada como PNG (RF-REF-016). */
export function AssinaturaPad({ osId, action }: { osId: string; action: (s: Estado, f: FormData) => Promise<Estado> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const desenhou = useRef(false);
  const [estado, enviar, pendente] = useActionState(action, undefined);

  const ponto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * e.currentTarget.width) / r.width, ((e.clientY - r.top) * e.currentTarget.height) / r.height] as const;
  };
  const inicio = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = e.currentTarget.getContext('2d')!;
    e.currentTarget.setPointerCapture(e.pointerId);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(...ponto(e));
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.buttons !== 1 && e.pointerType === 'mouse') return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const ctx = e.currentTarget.getContext('2d')!;
    ctx.lineTo(...ponto(e));
    ctx.stroke();
    desenhou.current = true;
  };
  const limpar = () => {
    const c = canvas.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    desenhou.current = false;
  };

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const nome = new FormData(e.currentTarget).get('nome');
        if (!desenhou.current) return alert('Peça para o cliente assinar no quadro.');
        canvas.current!.toBlob((blob) => {
          const fd = new FormData();
          fd.set('id', osId);
          fd.set('nome', String(nome));
          fd.set('assinatura', new File([blob!], 'assinatura.png', { type: 'image/png' }));
          startTransition(() => enviar(fd));
        }, 'image/png');
      }}
    >
      <canvas
        ref={canvas}
        width={600}
        height={200}
        aria-label="Quadro de assinatura"
        className="w-full touch-none rounded-md border-2 border-dashed border-border bg-white"
        onPointerDown={inicio}
        onPointerMove={move}
      />
      <div className="flex flex-wrap gap-3">
        <Input name="nome" placeholder="Nome de quem assinou" required minLength={2} className="max-w-xs" aria-label="Nome de quem assinou" />
        <Button type="button" variant="outline" onClick={limpar}>Limpar</Button>
        <Button type="submit" disabled={pendente}>{pendente ? 'Enviando…' : 'Salvar assinatura'}</Button>
      </div>
      <Alerta>{estado?.erro}</Alerta>
      <Alerta tipo="ok">{estado?.ok}</Alerta>
    </form>
  );
}
