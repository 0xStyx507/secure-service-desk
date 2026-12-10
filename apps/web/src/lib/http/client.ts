import { demoFetch } from '../../demo/transport';
import { HttpClient } from './HttpClient';
import { SessionManager } from './SessionManager';

export const httpClient =
  import.meta.env.MODE === 'pages' ? new HttpClient('/api', demoFetch) : new HttpClient();
export const sessionManager = new SessionManager(httpClient);
