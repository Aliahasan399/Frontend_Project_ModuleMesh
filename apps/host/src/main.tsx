import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/sora';
import '@modulemesh/design-tokens/tokens.css';
import './styles/global.css';
import { App } from './App';
import { connectEventBus } from './stores/events';
import { initThemeSync } from './stores/settings';
import { bridgeRemoteStatusToEvents } from './federation/status-bridge';

const container = document.getElementById('root');
if (!container) throw new Error('Host root element is missing');

// Theme before first paint (the inline script in index.html already set the attribute;
// this keeps `system` in sync with OS changes while the app is open).
initThemeSync();
// The single subscription that mirrors the bus into the persisted history store.
connectEventBus();
// Mirrors federation runtime status transitions into the typed event bus.
bridgeRemoteStatusToEvents();

createRoot(container).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
