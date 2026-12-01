import { SetMetadata } from '@nestjs/common';
import type { LocalRole } from './auth.service';

export const IS_PUBLIC_KEY = 'local-auth-public';
export const ROLES_KEY = 'local-auth-roles';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const NeedLogin = () => SetMetadata(IS_PUBLIC_KEY, false);
export const CanRole = (roles: LocalRole[]) => SetMetadata(ROLES_KEY, roles);
