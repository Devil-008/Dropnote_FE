import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { applyThemeToDom, useThemeStore } from './store/useThemeStore';

// Apply persisted or default light pastel theme before initial paint
applyThemeToDom(useThemeStore.getState().theme);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
