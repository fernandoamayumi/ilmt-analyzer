import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isEmailAllowed, SUPABASE_KEY, SUPABASE_URL, supabaseEnabled } from '@/lib/supabase/config';

/** Exige login em todas as páginas quando o Supabase está configurado. */
export async function proxy(request: NextRequest) {
  if (!supabaseEnabled) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const onLogin = request.nextUrl.pathname.startsWith('/login');

  // Usuário autenticado, mas fora da lista de e-mails permitidos: encerra a sessão.
  if (data.user && !isEmailAllowed(data.user.email)) {
    const denied = NextResponse.redirect(new URL('/login?erro=acesso', request.url));
    request.cookies.getAll().filter((c) => c.name.startsWith('sb-')).forEach((c) => denied.cookies.delete(c.name));
    return denied;
  }

  if (!data.user && !onLogin) return NextResponse.redirect(new URL('/login', request.url));
  if (data.user && onLogin) return NextResponse.redirect(new URL('/', request.url));
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)'],
};
