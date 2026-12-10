import Link from 'next/link';
import { supabaseEnabled } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { NavLinks } from './NavLinks';
import { ThemeToggle } from './ThemeToggle';
import { LogoutButton } from './LogoutButton';

export async function Header() {
  let email: string | null = null;
  if (supabaseEnabled) {
    const supabase = await createClient();
    email = (await supabase.auth.getUser()).data.user?.email ?? null;
  }

  return (
    <header className="header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="Início">
          <span className="brand-app">
            ILMT Analyzer
            <small>Integridade e totalidade</small>
          </span>
        </Link>
        <nav className="nav" aria-label="Principal">
          {(!supabaseEnabled || email) && <NavLinks />}
          {email && <span className="user">{email}</span>}
          {email && <LogoutButton />}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
