import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import './index.css';

// Register service worker for PWA (only in production)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('SW registered:', registration);
        
        // iOS: Force cache update check after 1 hour
        setInterval(() => {
          registration.update();
        }, 60 * 60 * 1000);
      })
      .catch((error) => {
        console.log('SW registration failed:', error);
      });
  });
}

// iOS: Prevent double-tap zoom on buttons
document.addEventListener('touchend', (e) => {
  if (e.target instanceof HTMLElement) {
    const tagName = e.target.tagName.toLowerCase();
    if (tagName === 'button' || tagName === 'a' || e.target.closest('button') || e.target.closest('a')) {
      // Allow default but prevent zoom
      e.preventDefault();
      e.target.click();
    }
  }
}, { passive: false });

// iOS: Fix for 100vh issue with dynamic viewport
const setViewportHeight = () => {
  const vh = window.innerHeight * 0.01;
  document.documentElement.style.setProperty('--vh', `${vh}px`);
};

window.addEventListener('resize', setViewportHeight);
window.addEventListener('orientationchange', setViewportHeight);
setViewportHeight();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    >
      <App />
    </BrowserRouter>
  </StrictMode>,
);
