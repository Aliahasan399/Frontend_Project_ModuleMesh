import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/sora';
import '@modulemesh/design-tokens/tokens.css';
import './standalone.css';
import WorkspaceApp from './WorkspaceApp';

/**
 * Standalone entry point. The same build output that exposes `./WorkspaceApp` through
 * Module Federation also boots as a normal single-page application when opened directly
 * on its own port. No host code is imported here.
 */
const container = document.getElementById('root');
if (!container) throw new Error('Workspace root element is missing');

applyStoredTheme();

createRoot(container).render(
  <StrictMode>
    <div className="ws-standalone">
      <WorkspaceApp remoteId="workspace" standalone />
    </div>
  </StrictMode>,
);

function applyStoredTheme(): void {
  const requested = new URLSearchParams(window.location.search).get('theme');
  const theme = requested === 'light' || requested === 'dark' ? requested : 'dark';
  document.documentElement.dataset.theme = theme;
}
