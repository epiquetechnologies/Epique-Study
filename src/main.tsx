import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { isNativeStandaloneApp } from './utils/api';

// Ensure desktop/local runs resolve through `localhost` (Firebase Auth authorized domain), never 127.0.0.1
if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
  const nextUrl = window.location.href.replace('://127.0.0.1', '://localhost');
  window.location.replace(nextUrl);
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD && !isNativeStandaloneApp()) {
    registerSW({ immediate: true });
  } else {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      for (const reg of regs) {
        reg.unregister();
      }
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
