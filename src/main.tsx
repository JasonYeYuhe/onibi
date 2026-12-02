import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { initLocale } from './i18n';
import { AppShell } from './app/AppShell';
import { AppStateProvider } from './app/AppState';

initLocale();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  </StrictMode>,
);
