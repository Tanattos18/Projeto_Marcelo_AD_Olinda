// Componentes base no estilo shadcn/ui (copiados e enxutos, sem CLI).
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ButtonHTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, HTMLAttributes, SelectHTMLAttributes } from 'react';

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

const variantes = {
  primary: 'bg-primary text-white hover:bg-primary-hover',
  outline: 'border border-border bg-white hover:bg-slate-50',
  ghost: 'hover:bg-slate-100',
};

export function Button({
  className,
  variant = 'primary',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variantes }) {
  return (
    <button
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50',
        variantes[variant],
        className,
      )}
      {...p}
    />
  );
}

const campo =
  'h-10 w-full rounded-md border border-border bg-white px-3 text-sm placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-primary';

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cn(campo, className)} {...p} />
);

export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cn(campo, className)} {...p} />
);

export const Label = ({ className, ...p }: LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className={cn('text-sm font-medium text-slate-700', className)} {...p} />
);

export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-lg border border-border bg-white p-6 shadow-sm', className)} {...p} />
);

export const Alerta = ({ children, tipo = 'erro' }: { children: React.ReactNode; tipo?: 'erro' | 'ok' }) =>
  children ? (
    <p
      role={tipo === 'erro' ? 'alert' : 'status'}
      className={cn(
        'rounded-md px-3 py-2 text-sm',
        tipo === 'erro' ? 'bg-red-50 text-danger' : 'bg-emerald-50 text-emerald-800',
      )}
    >
      {children}
    </p>
  ) : null;
