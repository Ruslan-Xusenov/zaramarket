import * as SecureStore from 'expo-secure-store';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { api } from '../services/api';
import { UserAddress } from '../types/models';
import { useAuth } from './AuthContext';

const GUEST_ADDRESSES_KEY = 'zaramarket_guest_addresses_v1';

async function loadGuestAddresses(): Promise<UserAddress[]> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(GUEST_ADDRESSES_KEY);
      }
    } else {
      raw = await SecureStore.getItemAsync(GUEST_ADDRESSES_KEY);
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function persistGuestAddresses(items: UserAddress[]): Promise<void> {
  const serialized = JSON.stringify(items.slice(0, 12));
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(GUEST_ADDRESSES_KEY, serialized);
      }
      return;
    }
    await SecureStore.setItemAsync(GUEST_ADDRESSES_KEY, serialized, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  } catch {
    // Best-effort guest persistence
  }
}

export interface SaveAddressInput {
  label: string;
  addressLine: string;
  latitude?: number | null;
  longitude?: number | null;
  note?: string;
  isDefault?: boolean;
}

interface AddressesContextValue {
  addresses: UserAddress[];
  defaultAddress: UserAddress | null;
  loading: boolean;
  refreshAddresses: () => Promise<void>;
  addAddress: (payload: SaveAddressInput) => Promise<UserAddress>;
  updateAddress: (
    id: string,
    payload: Partial<SaveAddressInput>
  ) => Promise<void>;
  removeAddress: (id: string) => Promise<void>;
  setAsDefault: (id: string) => Promise<void>;
}

const AddressesContext = createContext<AddressesContextValue | undefined>(
  undefined
);

export function AddressesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshAddresses = useCallback(async () => {
    setLoading(true);
    try {
      if (user) {
        const res = await api.getMyAddresses();
        setAddresses(res.addresses);
      } else {
        const guestList = await loadGuestAddresses();
        setAddresses(guestList);
      }
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshAddresses();
  }, [refreshAddresses]);

  const addAddress = useCallback(
    async (payload: SaveAddressInput): Promise<UserAddress> => {
      if (user) {
        const res = await api.createMyAddress(payload);
        await refreshAddresses();
        return res.address;
      }

      const now = new Date().toISOString();
      const shouldBeDefault = Boolean(payload.isDefault || addresses.length === 0);
      const newEntry: UserAddress = {
        id: `local-${Date.now()}`,
        label: payload.label.trim() || 'Uy',
        addressLine: payload.addressLine.trim(),
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
        note: payload.note?.trim() ?? '',
        isDefault: shouldBeDefault,
        createdAt: now,
        updatedAt: now,
      };
      const next = [
        newEntry,
        ...addresses.map((a) =>
          shouldBeDefault ? { ...a, isDefault: false } : a
        ),
      ];
      setAddresses(next);
      void persistGuestAddresses(next);
      return newEntry;
    },
    [user, addresses, refreshAddresses]
  );

  const updateAddress = useCallback(
    async (id: string, payload: Partial<SaveAddressInput>) => {
      if (user) {
        await api.updateMyAddress(id, payload);
        await refreshAddresses();
        return;
      }
      const next = addresses.map((a) => {
        if (a.id === id) {
          return {
            ...a,
            ...payload,
            updatedAt: new Date().toISOString(),
          };
        }
        return payload.isDefault ? { ...a, isDefault: false } : a;
      });
      setAddresses(next);
      void persistGuestAddresses(next);
    },
    [user, addresses, refreshAddresses]
  );

  const removeAddress = useCallback(
    async (id: string) => {
      if (user) {
        await api.deleteMyAddress(id);
        await refreshAddresses();
        return;
      }
      const filtered = addresses.filter((a) => a.id !== id);
      if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
        filtered[0] = { ...filtered[0]!, isDefault: true };
      }
      setAddresses(filtered);
      void persistGuestAddresses(filtered);
    },
    [user, addresses, refreshAddresses]
  );

  const setAsDefault = useCallback(
    async (id: string) => {
      await updateAddress(id, { isDefault: true });
    },
    [updateAddress]
  );

  const defaultAddress = useMemo(
    () => addresses.find((a) => a.isDefault) ?? addresses[0] ?? null,
    [addresses]
  );

  const value = useMemo(
    () => ({
      addresses,
      defaultAddress,
      loading,
      refreshAddresses,
      addAddress,
      updateAddress,
      removeAddress,
      setAsDefault,
    }),
    [
      addresses,
      defaultAddress,
      loading,
      refreshAddresses,
      addAddress,
      updateAddress,
      removeAddress,
      setAsDefault,
    ]
  );

  return (
    <AddressesContext.Provider value={value}>
      {children}
    </AddressesContext.Provider>
  );
}

export function useAddresses(): AddressesContextValue {
  const ctx = useContext(AddressesContext);
  if (!ctx) {
    throw new Error('useAddresses must be used inside AddressesProvider');
  }
  return ctx;
}
