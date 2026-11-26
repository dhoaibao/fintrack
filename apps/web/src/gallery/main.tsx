// Dev-only page for checking components against the design canvas. Vite builds
// index.html alone, so none of this reaches production.
import { ToastProvider } from '@fintrack/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../fonts.js';
import './gallery.css';
import { Gallery } from './gallery.js';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <ToastProvider>
      <Gallery />
    </ToastProvider>
  </StrictMode>,
);
