import { z } from 'zod';
import { LOCALES, ROLES } from '@/lib/constants';

const email = z.string().trim().toLowerCase().pipe(z.email());

export const createFirstAdminSchema = z.object({
  email,
  name: z.string().trim().min(1).max(100),
  password: z.string(),
});

export const inviteSchema = z.object({ email, role: z.enum(ROLES), locale: z.enum(LOCALES) });

export const acceptInvitationSchema = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(1).max(100),
  password: z.string().max(1024),
  locale: z.enum(LOCALES),
});

export const changeRoleSchema = z.object({ userId: z.uuid(), role: z.enum(ROLES) });

export const setActiveSchema = z.object({ userId: z.uuid(), active: z.boolean() });
