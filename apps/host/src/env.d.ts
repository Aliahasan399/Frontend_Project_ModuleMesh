/// <reference types="vite/client" />

// Fontsource packages ship only CSS; importing them for their side effect is intentional.
declare module '@fontsource-variable/manrope';
declare module '@fontsource-variable/jetbrains-mono';
declare module '@fontsource-variable/sora';

/** Build-time constants injected by vite.config.ts. */
declare const __HOST_VERSIONS__: {
  react: string;
  'react-dom': string;
  'react-router': string;
};
