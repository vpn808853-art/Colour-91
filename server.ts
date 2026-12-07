import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '64kb' }));

// Ephemeral fallback signing key when SESSION_SECRET is unset
const SESSION_SIGNING_KEY =
  (process.env.SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(__dirname, '.data');
const MEMBERS_FILE = path.join(DATA_DIR, 'members.json');

interface StoredMember {
  userId10: string;
  email: string;
  displayName: string;
  address?: string;
  city?: string;
  pincode?: string;
  salt: string;
  hash: string;
  createdAt: string;
}

function loadMembers(): StoredMember[] {
  try {
    if (!fs.existsSync(MEMBERS_FILE)) return [];
    const raw = fs.readFileSync(MEMBERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredMember[]) : [];
  } catch {
    return [];
  }
}

function saveMembers(members: StoredMember[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempFile = `${MEMBERS_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(members, null, 2), 'utf8');
  fs.renameSync(tempFile, MEMBERS_FILE);
}

function generateUnique10DigitId(existingIds: Set<string>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const id = String(crypto.randomInt(1000000000, 10000000000));
    if (!existingIds.has(id)) return id;
  }
  return String(Date.now()).slice(-10).padStart(10, '9');
}

function generate10CharCapitalPassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const chars: string[] = [];
  for (let i = 0; i < 6; i++) {
    chars.push(letters[crypto.randomInt(0, letters.length)]);
  }
  for (let i = 0; i < 4; i++) {
    chars.push(digits[crypto.randomInt(0, digits.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function signMemberToken(payload: {
  userId10: string;
  email: string;
  displayName: string;
}): string {
  const data = {
    ...payload,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyMemberToken(token: string): {
  userId10: string;
  email: string;
  displayName: string;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as { userId10: string; email: string; displayName: string; exp: number };
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return {
      userId10: parsed.userId10,
      email: parsed.email,
      displayName: parsed.displayName,
    };
  } catch {
    return null;
  }
}

app.post('/api/auth/register-id', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 120) {
      res.status(400).json({ error: 'Please enter a valid Email ID.' });
      return;
    }

    const members = loadMembers();
    const existingIds = new Set(members.map((m) => m.userId10));
    const userId10 = generateUnique10DigitId(existingIds);
    const password = generate10CharCapitalPassword();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const displayName =
      (rawName || rawEmail.split('@')[0] || 'Player').slice(0, 60);

    const member: StoredMember = {
      userId10,
      email: rawEmail,
      displayName,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };

    members.push(member);
    saveMembers(members);

    const token = signMemberToken({ userId10, email: rawEmail, displayName });
    res.json({
      userId10,
      password,
      email: rawEmail,
      displayName,
      token,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create account.',
    });
  }
});

app.post('/api/auth/login-id', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const userId10 =
      typeof body?.userId === 'string' ? body.userId.replace(/\D/g, '') : '';
    const password =
      typeof body?.password === 'string' ? body.password.trim().toUpperCase() : '';

    if (!/^[0-9]{10}$/.test(userId10)) {
      res.status(400).json({ error: 'User ID must be exactly 10 digits.' });
      return;
    }
    if (!/^[A-Z0-9]{10}$/.test(password)) {
      res
        .status(400)
        .json({ error: 'Password must be 10 capital letters/numbers.' });
      return;
    }

    const members = loadMembers();
    const member = members.find((m) => m.userId10 === userId10);
    if (!member) {
      res.status(401).json({ error: 'Invalid 10-digit User ID or Password.' });
      return;
    }

    const computed = hashPassword(password, member.salt);
    const bufA = Buffer.from(computed, 'hex');
    const bufB = Buffer.from(member.hash, 'hex');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      res.status(401).json({ error: 'Invalid 10-digit User ID or Password.' });
      return;
    }

    const token = signMemberToken({
      userId10: member.userId10,
      email: member.email,
      displayName: member.displayName,
    });

    res.json({
      userId10: member.userId10,
      email: member.email,
      displayName: member.displayName,
      address: member.address || '',
      city: member.city || '',
      pincode: member.pincode || '',
      token,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Login failed.',
    });
  }
});

app.post('/api/auth/one-click-signup', (_req: Request, res: Response) => {
  try {
    const members = loadMembers();
    const existingIds = new Set(members.map((m) => m.userId10));
    const userId10 = generateUnique10DigitId(existingIds);
    const password = generate10CharCapitalPassword();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const displayName = `Player ${userId10.slice(-4)}`;

    const member: StoredMember = {
      userId10,
      email: '',
      displayName,
      address: '',
      city: '',
      pincode: '',
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };

    members.push(member);
    saveMembers(members);

    res.json({
      userId10,
      password,
      displayName,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'One-click signup failed.',
    });
  }
});

app.post('/api/member/profile', (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const verified = token ? verifyMemberToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Unauthorized session. Please login again.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const displayName =
      typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, 60) : '';
    const address =
      typeof body?.address === 'string' ? body.address.trim().slice(0, 240) : '';
    const city =
      typeof body?.city === 'string' ? body.city.trim().slice(0, 80) : '';
    const pincode =
      typeof body?.pincode === 'string'
        ? body.pincode.replace(/[^a-zA-Z0-9 -]/g, '').trim().slice(0, 16)
        : '';

    if (displayName.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }

    const members = loadMembers();
    const idx = members.findIndex((m) => m.userId10 === verified.userId10);
    if (idx === -1) {
      res.status(404).json({ error: 'Member account not found.' });
      return;
    }

    members[idx] = {
      ...members[idx],
      displayName,
      address,
      city,
      pincode,
    };
    saveMembers(members);

    const nextToken = signMemberToken({
      userId10: members[idx].userId10,
      email: members[idx].email,
      displayName: members[idx].displayName,
    });

    res.json({
      userId10: members[idx].userId10,
      email: members[idx].email,
      displayName: members[idx].displayName,
      address: members[idx].address || '',
      city: members[idx].city || '',
      pincode: members[idx].pincode || '',
      token: nextToken,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to update profile.',
    });
  }
});

app.get('/api/auth/session', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = token ? verifyMemberToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  res.json(verified);
});

function getCashfreeCredentials(): { appId: string; secretKey: string } {
  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  return { appId, secretKey };
}

function getCashfreeBaseUrl(env: unknown): string {
  return env === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
}

app.get('/api/cashfree/status', (_req: Request, res: Response) => {
  const { appId, secretKey } = getCashfreeCredentials();
  const configured = Boolean(appId && secretKey);
  res.json({
    configured,
    appIdPreview: appId ? `${appId.slice(0, 6)}••••` : null,
  });
});

app.post('/api/cashfree/create-order', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawAmount = Number(body?.amount);
    const customerId =
      typeof body?.customerId === 'string' &&
      /^[a-zA-Z0-9_-]{1,64}$/.test(body.customerId)
        ? body.customerId
        : 'guest_player';
    const customerEmail =
      typeof body?.customerEmail === 'string' &&
      body.customerEmail.includes('@') &&
      body.customerEmail.length <= 120
        ? body.customerEmail.trim()
        : 'player@arkingwin.app';
    const customerPhone =
      typeof body?.customerPhone === 'string' &&
      /^[0-9]{10}$/.test(body.customerPhone)
        ? body.customerPhone
        : '9999999999';
    const env = body?.env === 'production' ? 'production' : 'sandbox';

    if (!Number.isFinite(rawAmount) || rawAmount < 100 || rawAmount > 50000) {
      res.status(400).json({
        error: 'Amount must be between ₹100 and ₹50,000.',
      });
      return;
    }

    const amount = Math.round(rawAmount * 100) / 100;
    const orderId = `cf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const { appId, secretKey } = getCashfreeCredentials();

    if (!appId || !secretKey) {
      res.json({
        configured: false,
        orderId,
        amount,
        env,
        message:
          'Cashfree API keys (CASHFREE_APP_ID & CASHFREE_SECRET_KEY) are not set in server Secrets.',
      });
      return;
    }

    const appUrl = (process.env.APP_URL || '').trim();
    const returnUrl =
      appUrl && /^https?:\/\//i.test(appUrl)
        ? `${appUrl.replace(/\/$/, '')}/?cf_order_id=${orderId}`
        : undefined;

    const payload: Record<string, unknown> = {
      order_id: orderId,
      order_amount: amount,
      order_currency: 'INR',
      customer_details: {
        customer_id: customerId,
        customer_email: customerEmail,
        customer_phone: customerPhone,
      },
      order_note: `ArkingWin Wallet Recharge ${orderId}`,
    };

    if (returnUrl) {
      payload.order_meta = { return_url: returnUrl };
    }

    const cfRes = await fetch(`${getCashfreeBaseUrl(env)}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': '2023-08-01',
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
      body: JSON.stringify(payload),
    });

    const cfData = (await cfRes.json()) as Record<string, unknown>;
    if (!cfRes.ok) {
      res.status(cfRes.status).json({
        configured: true,
        error:
          typeof cfData.message === 'string'
            ? cfData.message
            : 'Cashfree order creation failed.',
      });
      return;
    }

    res.json({
      configured: true,
      orderId: cfData.order_id || orderId,
      paymentSessionId: cfData.payment_session_id,
      orderStatus: cfData.order_status,
      amount,
      env,
    });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected error creating Cashfree order.',
    });
  }
});

app.post('/api/cashfree/verify-order', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const orderId =
      typeof body?.orderId === 'string' ? body.orderId.trim() : '';
    const env = body?.env === 'production' ? 'production' : 'sandbox';

    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(orderId)) {
      res.status(400).json({ error: 'Invalid Cashfree order ID.' });
      return;
    }

    const { appId, secretKey } = getCashfreeCredentials();
    if (!appId || !secretKey) {
      res.status(400).json({
        configured: false,
        verified: false,
        error: 'Cashfree credentials are not configured on the server.',
      });
      return;
    }

    const cfRes = await fetch(
      `${getCashfreeBaseUrl(env)}/orders/${encodeURIComponent(orderId)}`,
      {
        method: 'GET',
        headers: {
          'x-api-version': '2023-08-01',
          'x-client-id': appId,
          'x-client-secret': secretKey,
        },
      }
    );

    const cfData = (await cfRes.json()) as Record<string, unknown>;
    if (!cfRes.ok) {
      res.status(cfRes.status).json({
        verified: false,
        error:
          typeof cfData.message === 'string'
            ? cfData.message
            : 'Failed to verify Cashfree order.',
      });
      return;
    }

    const orderStatus = String(cfData.order_status || 'UNKNOWN');
    res.json({
      configured: true,
      verified: orderStatus === 'PAID',
      orderId: String(cfData.order_id || orderId),
      cfOrderId: String(cfData.cf_order_id || ''),
      orderStatus,
      orderAmount: Number(cfData.order_amount || 0),
    });
  } catch (err) {
    res.status(500).json({
      verified: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected error verifying Cashfree order.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ArkingWin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
