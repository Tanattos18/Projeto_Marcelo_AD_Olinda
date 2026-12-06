import { NextResponse, type NextRequest } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:3333';
const PUBLICAS = ['/login', '/esqueci-senha', '/redefinir-senha', '/d/', '/convite/'];
const seguro = process.env.NODE_ENV === 'production';

/** Protege as páginas internas e renova o access token pelo refresh token quando ele expira. */
export async function middleware(req: NextRequest) {
  if (PUBLICAS.some((p) => req.nextUrl.pathname.startsWith(p))) return NextResponse.next();
  if (req.cookies.get('at')) return NextResponse.next();

  const rt = req.cookies.get('rt')?.value;
  const paraLogin = () => {
    // Atrás do Caddy, req.url traz o endereço interno (localhost:3434); o domínio público vem nos X-Forwarded-*.
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    const origem = host ? `${req.headers.get('x-forwarded-proto') ?? 'http'}://${host}` : req.nextUrl.origin;
    const r = NextResponse.redirect(new URL('/login', origem));
    r.cookies.delete('rt');
    return r;
  };
  if (!rt) return paraLogin();

  const res = await fetch(`${API_URL}/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: rt }),
  });
  if (!res.ok) return paraLogin();
  const s = await res.json();

  // Repassa o token novo para a própria request, para os server components já o enxergarem.
  req.cookies.set('at', s.accessToken);
  const out = NextResponse.next({ request: { headers: req.headers } });
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: seguro, path: '/' };
  out.cookies.set('at', s.accessToken, { ...base, maxAge: 14 * 60 });
  out.cookies.set('rt', s.refreshToken, { ...base, maxAge: 7 * 86_400 });
  return out;
}

export const config = { matcher: ['/((?!_next|favicon.ico).*)'] };
