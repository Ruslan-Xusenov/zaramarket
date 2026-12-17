import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { api } from '../services/api';
import { setUnauthorizedListener } from '../services/apiClient';
import {
  syncPushTokenWithBackend,
  unregisterActivePushToken,
} from '../services/pushService';
import { tokenStorage } from '../services/tokenStorage';
import { PartnerDashboardResponse, User } from '../types/models';

interface AuthContextValue {
  user: User | null;
  partnerOverview: PartnerDashboardResponse | null;
  isLoading: boolean;
  login: (phone: string, password: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [partnerOverview, setPartnerOverview] =
    useState<PartnerDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearLocalSession = useCallback(async () => {
    setUser(null);
    setPartnerOverview(null);
    await tokenStorage.clearTokens();
  }, []);

  const refreshProfile = useCallback(async () => {
    const res = await api.getMe();
    setUser((prev) => {
      if (
        prev &&
        prev.id === res.user.id &&
        prev.fullName === res.user.fullName &&
        prev.phone === res.user.phone &&
        prev.email === res.user.email &&
        prev.role === res.user.role
      ) {
        return prev;
      }
      return res.user;
    });
    setPartnerOverview(res.partnerOverview);
    void syncPushTokenWithBackend();
  }, []);

  useEffect(() => {
    setUnauthorizedListener(() => {
      setUser(null);
      setPartnerOverview(null);
    });

    (async () => {
      try {
        const accessToken = await tokenStorage.getAccessToken();
        if (accessToken) {
          await refreshProfile();
        }
      } catch {
        await clearLocalSession();
      } finally {
        setIsLoading(false);
      }
    })();

    return () => setUnauthorizedListener(null);
  }, [clearLocalSession, refreshProfile]);

  const login = useCallback(
    async (phone: string, password: string) => {
      const res = await api.login({ phone, password });
      await tokenStorage.saveTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      try {
        await refreshProfile();
      } catch {
        // Fallback already has user from login response
      }
    },
    [refreshProfile]
  );

  const register = useCallback(
    async (payload: {
      fullName: string;
      phone: string;
      email?: string;
      password: string;
    }) => {
      const res = await api.register(payload);
      await tokenStorage.saveTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      setPartnerOverview(null);
      void syncPushTokenWithBackend();
    },
    []
  );

  const logout = useCallback(async () => {
    const [accessToken, refreshToken] = await Promise.all([
      tokenStorage.getAccessToken(),
      tokenStorage.getRefreshToken(),
    ]);
    // Immediately clear React state and local tokens so role stacks unmount before any screen refetches
    await clearLocalSession();
    void unregisterActivePushToken(accessToken);
    if (refreshToken) {
      void api.logout(refreshToken).catch(() => {
        // Best-effort refresh revocation
      });
    }
  }, [clearLocalSession]);

  const deleteAccount = useCallback(
    async (password: string) => {
      const accessToken = await tokenStorage.getAccessToken();
      await api.deleteAccount(password);
      await clearLocalSession();
      void unregisterActivePushToken(accessToken);
    },
    [clearLocalSession]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      partnerOverview,
      isLoading,
      login,
      register,
      logout,
      deleteAccount,
      refreshProfile,
    }),
    [
      user,
      partnerOverview,
      isLoading,
      login,
      register,
      logout,
      deleteAccount,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
