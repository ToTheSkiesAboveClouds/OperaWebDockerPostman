import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, setSessionExpiredHandler, tokens } from "./api.js";

// Состояние входа для всего приложения: кто вошёл, идёт ли проверка токена при загрузке.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // loading = true, пока при старте проверяем сохранённый токен запросом /api/auth/me/
  const [loading, setLoading] = useState(Boolean(tokens.access || tokens.refresh));
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setExpired(true);
    });
  }, []);

  useEffect(() => {
    if (!tokens.access && !tokens.refresh) return;
    let cancelled = false;
    api
      .me()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(() => {
        tokens.clear();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api.login(username, password);
    tokens.set(data.access, data.refresh);
    setUser(await api.me());
    setExpired(false);
  }, []);

  const signup = useCallback(async (payload) => {
    const data = await api.signup(payload);
    tokens.set(data.access, data.refresh);
    setUser(data.user);
    setExpired(false);
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokens.refresh;
    try {
      // сервер заносит refresh в чёрный список; если запрос не удался, всё равно выходим локально
      if (refresh) await api.logout(refresh);
    } catch {
      /* токен мог уже истечь: выход всё равно выполняем */
    } finally {
      tokens.clear();
      setUser(null);
      setExpired(false);
    }
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const me = await api.updateMe(payload);
    setUser(me);
    return me;
  }, []);

  const value = useMemo(
    () => ({ user, loading, expired, login, signup, logout, updateProfile, clearExpired: () => setExpired(false) }),
    [user, loading, expired, login, signup, logout, updateProfile]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
