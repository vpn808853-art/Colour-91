import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '64kb' }));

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
        : 'player@chromawin.app';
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
      order_note: `ChromaWin Wallet Recharge ${orderId}`,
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
    console.log(`ChromaWin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
