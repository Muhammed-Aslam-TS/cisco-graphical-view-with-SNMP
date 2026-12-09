import { Router } from 'express';
import { z } from 'zod';
import { createUser, listUsers, login, me } from '../controllers/authController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const createUserSchema = z.object({
  username: z.string().min(3).max(50),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['admin', 'operator', 'viewer']).optional(),
});

router.post('/login', validateBody(loginSchema), login);
router.get('/me', authenticate, me);
router.get('/users', authenticate, authorize('admin'), listUsers);
router.post('/users', authenticate, authorize('admin'), validateBody(createUserSchema), createUser);

export default router;
