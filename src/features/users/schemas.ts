import { z } from 'zod';

export const createFirstAdminSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  name: z.string().trim().min(1).max(100),
  password: z.string(),
});
