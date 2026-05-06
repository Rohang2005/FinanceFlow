import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/app/api/client';
import {
  DEFAULT_USER_PREFERENCES,
  normalizeUserPreferences,
  type UserPreferences,
} from '@/app/preferences';

type PreferencesContextValue = {
  preferences: UserPreferences;
  setPreferences: React.Dispatch<React.SetStateAction<UserPreferences>>;
  refresh: () => Promise<void>;
  ready: boolean;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const me = await api<{ preferences?: Partial<UserPreferences> }>('/me');
      setPreferences(normalizeUserPreferences(me.preferences));
    } catch {
      setPreferences(DEFAULT_USER_PREFERENCES);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', preferences.darkMode);
    try { localStorage.setItem('ff-dark-mode', preferences.darkMode ? '1' : '0'); } catch {}
  }, [preferences.darkMode]);

  const value = useMemo(
    () => ({
      preferences,
      setPreferences,
      refresh,
      ready,
    }),
    [preferences, ready, refresh],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider');
  return ctx;
}
