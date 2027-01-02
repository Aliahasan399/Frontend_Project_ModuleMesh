import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/sora';
import '@modulemesh/design-tokens/tokens.css';
import './standalone.css';
import IncidentDeskApp from './IncidentDeskApp';

const container = document.getElementById('root');
if (!container) throw new Error('Incident Desk root element is missing');

const requested = new URLSearchParams(window.location.search).get('theme');
document.documentElement.dataset.theme =
  requested === 'light' || requested === 'dark' ? requested : 'dark';

createRoot(container).render(
  <StrictMode>
    <div className="inc-standalone">
      <IncidentDeskApp remoteId="incidents" standalone />
    </div>
  </StrictMode>,
);
