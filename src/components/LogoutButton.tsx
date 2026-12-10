'use client';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function LogoutButton() {
  const router = useRouter();
  const logout = async () => {
    await createClient().auth.signOut();
    router.replace('/login');
    router.refresh();
  };
  return (
    <button type="button" className="link" onClick={logout}>
      Sign out
    </button>
  );
}
