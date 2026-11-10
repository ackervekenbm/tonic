import { createAuthClient } from 'better-auth/react';

// No baseURL: same origin (the API serves the SPA; Vite proxies /api in dev).
export const authClient = createAuthClient();
export const { useSession } = authClient;
