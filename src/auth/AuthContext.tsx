import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usersApi } from '../api/endpoints';

interface AuthUser {
  id: string;
  email?: string;
  role: 'Player' | 'Admin';
}

interface AuthContextValue {
  user: AuthUser | null;
  isAdmin: boolean;
  // True until the first answer from GET /api/users/me: the route guards wait for it instead of bouncing a signed-in
  // user to /login for one render.
  loading: boolean;
  // Call after a successful login or registration: the session cookie is already set, this loads who it belongs to.
  login: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// The identity comes from the server (GET /api/users/me, authenticated by the HttpOnly cookie), not from decoding a token
// in the browser: the page never holds the token, so it has nothing to decode. UI gating only; every request is
// authorized server-side.
async function fetchUser(): Promise<AuthUser | null> {
  try {
    const me = await usersApi.me();
    return { id: me.id, email: me.email, role: me.role === 'Admin' ? 'Admin' : 'Player' };
  } catch {
    return null; // 401 (no session) or the backend is unreachable: treat as signed out
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchUser().then((found) => {
      if (!active) return;
      setUser(found);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async () => {
    setUser(await fetchUser());
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAdmin: user?.role === 'Admin',
      loading,
      login,
      logout: () => {
        // Asks the server to revoke the token and clear the cookie; local state is cleared unconditionally so a
        // network hiccup cannot strand the user mid-logout.
        void usersApi.logout().catch(() => {});
        setUser(null);
      },
    }),
    [user, loading, login],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
