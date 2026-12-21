/**
 * Starts the window: loads the styles and puts the app inside TanStack Query's provider (see api/queries.ts).
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from 'preact';
import { queryClient } from './api/queries';
import { App } from './App';
import './styles/app.css';

render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>,
  document.getElementById('root')!,
);
