import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/theme.css';
import './styles/editorial.css';
import './styles/mobile-nav.css';
import './styles/mobile-detail.css';
import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
