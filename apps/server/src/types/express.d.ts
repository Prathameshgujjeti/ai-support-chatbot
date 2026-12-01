/**
 * Adds the authenticated admin to Express's `Request` type.
 * `requireAuth` sets it; route handlers behind it can rely on it being present.
 */
export interface AuthenticatedAdmin {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
    }
  }
}
