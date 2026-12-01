import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { axiosForBackend, clearSession, SESSION_EVENT, type LocalProfile } from '../api/http';

type AuthState = { user: LocalProfile | null; loading: boolean };
const AuthContext = createContext<AuthState>({ user: null, loading: true });
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, loading: true });
  useEffect(() => {
    let request = 0;
    const update = async () => {
      const version = ++request;
      if (!localStorage.getItem('dcinspect.accessToken')) { setState({ user: null, loading: false }); return; }
      try {
        const { data } = await axiosForBackend.get<LocalProfile>('/api/auth/me');
        if (version === request) setState({ user: data, loading: false });
      } catch { if (version === request) setState({ user: null, loading: false }); }
    };
    void update();
    window.addEventListener(SESSION_EVENT, update);
    window.addEventListener('storage', update);
    return () => { request++; window.removeEventListener(SESSION_EVENT, update); window.removeEventListener('storage', update); };
  }, []);
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
export function CanRole({ roles, children, fallback = null }: { roles: string[]; children: ReactNode; fallback?: ReactNode }) {
  const { user } = useAuth();
  return <>{user && roles.includes(user.role) ? children : fallback}</>;
}
export { clearSession as logout };
