import crypto from 'crypto';
import { Router } from 'express';
import {
  COOKIE_NAME,
  hashOtp,
  isAdminEmail,
  requireUser,
  signAuthToken,
  type AuthRequest,
} from '../lib/auth';
import { sendOtpEmail } from '../lib/mailer';
import { getOtpConfig } from '../lib/store-helpers';
import { Otp, User } from '../models';

export const authRouter = Router();

authRouter.post('/auth/request-otp', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim().slice(0, 80);
    const phone = String(req.body.phone || '').trim().replace(/[\s-]/g, '').slice(0, 20);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    if (name.length < 2) {
      return res.status(400).json({ error: 'Please enter your name' });
    }
    if (phone && !/^(\+?88)?01[3-9]\d{8}$/.test(phone)) {
      return res.status(400).json({ error: 'Enter a valid mobile number or leave it empty' });
    }

    const ip = String(req.ip || req.socket.remoteAddress || '').slice(0, 80);
    const otpCfg = await getOtpConfig();
    const last = await Otp.findOne({ email }).sort({ createdAt: -1 }).lean();
    if (
      otpCfg.resend_wait_seconds > 0 &&
      last?.createdAt &&
      Date.now() - new Date(last.createdAt).getTime() < otpCfg.resend_wait_seconds * 1000
    ) {
      return res.status(429).json({
        error: `Please wait ${otpCfg.resend_wait_seconds} seconds before requesting another code`,
      });
    }

    const dayAgo = new Date(Date.now() - 86_400_000);
    if (otpCfg.codes_per_email_per_day > 0) {
      const daily = await Otp.countDocuments({ email, createdAt: { $gte: dayAgo } });
      if (daily >= otpCfg.codes_per_email_per_day) {
        return res.status(429).json({ error: 'Too many codes requested. Try again later.' });
      }
    }
    if (otpCfg.codes_per_ip_per_day > 0 && ip) {
      const ipDaily = await Otp.countDocuments({ ip, createdAt: { $gte: dayAgo } });
      if (ipDaily >= otpCfg.codes_per_ip_per_day) {
        return res.status(429).json({ error: 'Too many codes requested from this network. Try again later.' });
      }
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await Otp.create({
      email,
      name,
      phone,
      ip,
      codeHash: hashOtp(email, code),
      expiresAt: new Date(Date.now() + otpCfg.valid_seconds * 1000),
    });

    await sendOtpEmail(email, code, req.body.lang === 'en' ? 'en' : 'bn');
    res.json({ ok: true, message: `Code sent to ${email}` });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/verify-otp', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').trim();

    const otpCfg = await getOtpConfig();
    const otp = await Otp.findOne({ email, used: false }).sort({ createdAt: -1 });
    if (!otp || otp.expiresAt < new Date()) {
      return res.status(400).json({ error: 'Code expired. Request a new one.' });
    }
    if (otp.attempts >= otpCfg.max_attempts) {
      return res.status(429).json({ error: 'Too many wrong attempts. Request a new code.' });
    }
    if (otp.codeHash !== hashOtp(email, code)) {
      otp.attempts += 1;
      await otp.save();
      return res.status(400).json({ error: 'Incorrect code' });
    }

    otp.used = true;
    await otp.save();

    const role = isAdminEmail(email) ? 'admin' : 'customer';
    let user = await User.findOne({ email });
    if (user?.blocked && role !== 'admin') {
      return res.status(403).json({ error: 'Your account is blocked. Please contact support.' });
    }
    if (!user) {
      const ip = otp.ip || String(req.ip || req.socket.remoteAddress || '').slice(0, 80);
      if (otpCfg.signups_per_ip_per_day > 0 && ip) {
        const dayAgo = new Date(Date.now() - 86_400_000);
        const signups = await User.countDocuments({ signupIp: ip, createdAt: { $gte: dayAgo } });
        if (signups >= otpCfg.signups_per_ip_per_day) {
          return res.status(429).json({
            error: 'Too many sign-ups from this network today. Try again later.',
          });
        }
      }
      user = await User.create({
        email,
        role,
        name: otp.name || '',
        phone: otp.phone || '',
        signupIp: ip,
      });
    } else {
      let changed = false;
      if (user.role !== role) {
        user.role = role;
        changed = true;
      }
      if (otp.name && user.name !== otp.name) {
        user.name = otp.name;
        changed = true;
      }
      if (otp.phone && user.phone !== otp.phone) {
        user.phone = otp.phone;
        changed = true;
      }
      if (changed) await user.save();
    }

    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(COOKIE_NAME, signAuthToken(String(user._id)), {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      maxAge: 14 * 86400 * 1000,
      path: '/',
    });

    res.json({
      ok: true,
      user: {
        id: String(user._id),
        email: user.email,
        name: user.name || '',
        phone: user.phone || '',
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/admin-login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const adminEmail = (process.env.ADMIN_DEMO_EMAIL || 'admin@tantri.com').trim().toLowerCase();
    const adminPass = (process.env.ADMIN_DEMO_PASSWORD || 'Admin@1234').trim();

    if (email !== adminEmail || password !== adminPass) {
      return res.status(401).json({ error: 'Invalid admin email or password' });
    }

    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({ email, role: 'admin', name: 'Admin' });
    } else if (user.role !== 'admin') {
      user.role = 'admin';
      await user.save();
    }

    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(COOKIE_NAME, signAuthToken(String(user._id)), {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      maxAge: 14 * 86400 * 1000,
      path: '/',
    });

    res.json({
      ok: true,
      user: {
        id: String(user._id),
        email: user.email,
        name: user.name || '',
        phone: user.phone || '',
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

authRouter.get('/me', (req: AuthRequest, res) => {
  res.json({ user: req.user || null });
});

authRouter.put('/me', requireUser, async (req: AuthRequest, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user!.id, {
      name: String(req.body.name || '').slice(0, 80),
      phone: String(req.body.phone || '').slice(0, 20),
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
