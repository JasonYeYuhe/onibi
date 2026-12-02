import { createContext, useContext, type ReactNode } from 'react';

/**
 * Placeholder for the state other workers wire in (store, identity, drill mode, gateway).
 * Add fields here; screens read them through `useAppState()`.
 */
export interface AppStateValue {
  drill: boolean;
}

const defaultState: AppStateValue = { drill: false };

const AppStateContext = createContext<AppStateValue>(defaultState);

export function AppStateProvider({ value = defaultState, children }: { value?: AppStateValue; children: ReactNode }) {
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateValue {
  return useContext(AppStateContext);
}
