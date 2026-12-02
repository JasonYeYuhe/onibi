import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main className="p-6">
      <h1 className="text-2xl">Onibi 鬼火</h1>
      <p>When the network dies, the messages walk.</p>
    </main>
  </StrictMode>,
);
