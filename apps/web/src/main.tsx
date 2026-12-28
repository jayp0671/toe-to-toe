import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AppRoutes } from './app-routes.tsx';
import { AuthGate } from './auth/session.tsx';
import { applyTheme, savedTheme } from './settings/theme.ts';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

applyTheme(savedTheme());

const queryClient = new QueryClient();

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AppRoutes Gate={AuthGate} />
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);
