import { Snowflake } from 'lucide-react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-2 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
            <Snowflake aria-hidden className="h-6 w-6" />
          </span>
          <h1 className="text-xl font-semibold">Sistema de Refrigeração</h1>
        </div>
        {children}
      </div>
    </main>
  );
}
