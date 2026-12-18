import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/globals.css';
import App from './App';
import { ApiProvider } from './api/ApiContext';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ApiProvider api={window.koderApi}>
      <App />
    </ApiProvider>
  </React.StrictMode>,
);
