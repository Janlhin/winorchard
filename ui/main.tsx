/**
 * Starts the window: loads the styles and puts the app inside TanStack Query's provider (see api/queries.ts).
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from 'preact';
import { queryClient, showCachedUpdates } from './api/queries';
import { App } from './App';
import { BatchProvider } from './batch/useBatch';
import { disableBrowserFeatures } from './shell/noBrowser';
import './styles/app.css';

disableBrowserFeatures();
await showCachedUpdates();

render(
  <QueryClientProvider client={queryClient}>
    <BatchProvider>
      <App />
    </BatchProvider>
  </QueryClientProvider>,
  document.getElementById('root')!,
);
