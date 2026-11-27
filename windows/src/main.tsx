import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { initTizenRemoteNavigation, installTizenBridgeIfNeeded } from './core/tizenRuntime';
import './styles/lumina.css';

installTizenBridgeIfNeeded();
initTizenRemoteNavigation();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
