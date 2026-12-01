import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import 'primereact/resources/themes/lara-dark-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import './index.css';
import { applyThemeToDom, useThemeStore } from './store/useThemeStore';

// Apply persisted or default light pastel theme before initial paint
applyThemeToDom(useThemeStore.getState().theme);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
