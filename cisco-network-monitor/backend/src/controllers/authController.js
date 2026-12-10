import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { recordAudit } from '../services/auditService.js';
import { logger } from '../utils/logger.js';

export async function ensureDefaultAdmin() {
  const count = await User.countDocuments();
  if (count === 0) {
    const passwordHash = await bcrypt.hash(env.adminPassword, 12);
    await User.create({
      username: env.adminUsername,
      email: env.adminEmail,
      passwordHash,
      role: 'admin',
      isActive: true,
    });
    logger.info('Seeded default administrator user', { username: env.adminUsername });
    return;
  }

  // Keep seeded admin credentials in sync with .env when explicitly configured
  if (process.env.ADMIN_PASSWORD) {
    const adminUser = await User.findOne({
      $or: [{ username: env.adminUsername }, { email: env.adminEmail.toLowerCase() }, { role: 'admin' }],
    }).sort({ createdAt: 1 });
    if (adminUser) {
      let changed = false;
      if (adminUser.username !== env.adminUsername) {
        adminUser.username = env.adminUsername;
        changed = true;
      }
      if (adminUser.email !== env.adminEmail.toLowerCase()) {
        adminUser.email = env.adminEmail.toLowerCase();
        changed = true;
      }
      const matches = await bcrypt.compare(env.adminPassword, adminUser.passwordHash);
      if (!matches) {
        adminUser.passwordHash = await bcrypt.hash(env.adminPassword, 12);
        changed = true;
      }
      if (changed) {
        await adminUser.save();
        logger.info('Synchronized administrator credentials from .env', {
          username: adminUser.username,
        });
      }
    }
  }
}

export async function login(req, res, next) {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({
      $or: [{ username }, { email: username.toLowerCase() }],
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = jwt.sign(
      { sub: user._id.toString(), username: user.username, role: user.role },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    await recordAudit({
      user: { id: user._id.toString(), username: user.username },
      action: 'LOGIN',
      resource: 'User',
      resourceId: user._id.toString(),
      ipAddress: req.ip,
    });

    return res.json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: user.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function listUsers(_req, res, next) {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    return res.json({ users: users.map((u) => u.toJSON()) });
  } catch (err) {
    return next(err);
  }
}

export async function createUser(req, res, next) {
  try {
    const { username, email, password, role } = req.body;
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      username,
      email,
      passwordHash,
      role: role || 'viewer',
    });

    await recordAudit({
      user: req.user,
      action: 'CREATE_USER',
      resource: 'User',
      resourceId: user._id.toString(),
      details: { username, role: user.role },
      ipAddress: req.ip,
    });

    return res.status(201).json({ user: user.toJSON() });
  } catch (err) {
    return next(err);
  }
}
