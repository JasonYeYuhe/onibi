import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { initLocale } from './i18n';
import { App } from './app/App';
import { UpdateBanner } from './app/UpdateBanner';
import { startInstallWatch } from './app/install';

initLocale();
startInstallWatch();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UpdateBanner />
    <App />
  </StrictMode>,
);
