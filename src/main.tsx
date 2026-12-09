import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Safe Service Worker registration (ignores iframe/preview restrictions gracefully)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    try {
      const isEmbeddedPreview = window.self !== window.top;
      if (isEmbeddedPreview) {
        return;
      }
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Silently ignore registration issues in restricted environments
      });
    } catch {
      // Ignore cross-origin frame access errors
    }
  });
}
