import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Workspace } from '../features/workspace/Workspace';
import type { CurrentUser } from '../types';
import '../styles.css';

const user: CurrentUser = {
  sub: 'demo-support',
  email: 'soporte@example.invalid',
  roles: ['SUPPORT'],
  authzVersion: 1,
};

function resetDemo(): Promise<void> {
  window.location.reload();
  return Promise.resolve();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Workspace user={user} onLogout={resetDemo} />
  </StrictMode>,
);
