import type { LocalUser } from '../modules/auth/auth.service';

declare global {
  namespace Express {
    interface Request {
      userContext: LocalUser;
    }
  }
}

export {};
