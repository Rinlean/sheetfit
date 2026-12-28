import express, { type Request, type Response, type Router } from 'express';

export interface ImmichConfig {
  baseUrl: string;
  apiKey: string;
}

export function validateImmichUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Immich URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Immich URL must be a valid URL (e.g. http://192.168.1.10:2283).' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Immich URL must use http:// or https://.' };
  }
  const normalized = parsed.toString().replace(/\/+$/, '');
  return { ok: true, url: normalized };
}

export function resolveImmichConfig(req: Request): { ok: true; config: ImmichConfig } | { ok: false; status: number; error: string } {
  const headerUrl = typeof req.headers['x-immich-url'] === 'string' ? req.headers['x-immich-url'] : '';
  const headerKey = typeof req.headers['x-immich-key'] === 'string' ? req.headers['x-immich-key'] : '';
  const rawUrl = headerUrl || process.env.IMMICH_URL || '';
  const apiKey = (headerKey || process.env.IMMICH_API_KEY || '').trim();

  const urlCheck = validateImmichUrl(rawUrl);
  if (!urlCheck.ok) {
    return { ok: false, status: 400, error: urlCheck.error };
  }
  if (!apiKey) {
    return { ok: false, status: 401, error: 'Immich API key is required.' };
  }
  return { ok: true, config: { baseUrl: urlCheck.url, apiKey } };
}

function sendJsonError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: message });
}

async function proxyStream(upstream: globalThis.Response, res: Response): Promise<void> {
  res.status(upstream.status);
  const contentType = upstream.headers.get('content-type');
  if (contentType) {
    res.setHeader('Content-Type', contentType);
  }
  const cacheControl = upstream.headers.get('cache-control');
  if (cacheControl) {
    res.setHeader('Cache-Control', cacheControl);
  }
  const buf = Buffer.from(await upstream.arrayBuffer());
  res.end(buf);
}

export function createImmichRouter(): Router {
  const router = express.Router();

  // JSON parser only for routes that send JSON payloads (keep /assets raw for multipart upload)
  const jsonParser = express.json({ limit: '5mb' });

  router.get('/ping', async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const pingRes = await fetch(`${baseUrl}/api/server/ping`, {
        headers: { 'x-api-key': apiKey },
      });
      if (!pingRes.ok) {
        return sendJsonError(res, pingRes.status, `Immich ping failed (${pingRes.status}).`);
      }
      const ping = await pingRes.json().catch(() => ({ res: 'ok' }));

      const meRes = await fetch(`${baseUrl}/api/users/me`, {
        headers: { 'x-api-key': apiKey },
      });
      if (!meRes.ok) {
        return sendJsonError(
          res,
          meRes.status,
          meRes.status === 401
            ? 'Connected to Immich, but the API key was rejected.'
            : `Failed to verify Immich user (${meRes.status}).`
        );
      }
      const me = (await meRes.json()) as { name?: string; email?: string; id?: string };
      res.json({ ok: true, ping, user: { id: me.id, name: me.name ?? me.email ?? 'Immich user', email: me.email } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Immich server.';
      sendJsonError(res, 502, `Unable to reach Immich server: ${msg}`);
    }
  });

  router.get('/albums', async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const upstream = await fetch(`${baseUrl}/api/albums`, {
        headers: { 'x-api-key': apiKey },
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  router.get('/albums/:id', async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const id = encodeURIComponent(String(req.params.id));
      const upstream = await fetch(`${baseUrl}/api/albums/${id}`, {
        headers: { 'x-api-key': apiKey },
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  router.post('/search', jsonParser, async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const upstream = await fetch(`${baseUrl}/api/search/metadata`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(req.body ?? {}),
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  router.get('/assets/:id/thumbnail', async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const id = encodeURIComponent(String(req.params.id));
      const size = req.query.size === 'preview' ? 'preview' : 'thumbnail';
      const upstream = await fetch(`${baseUrl}/api/assets/${id}/thumbnail?size=${size}`, {
        headers: { 'x-api-key': apiKey },
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  router.get('/assets/:id/original', async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const id = encodeURIComponent(String(req.params.id));
      const upstream = await fetch(`${baseUrl}/api/assets/${id}/original`, {
        headers: { 'x-api-key': apiKey },
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  // Upload a rendered collage back to Immich (multipart/form-data passthrough)
  router.post('/assets', async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    const contentType = req.headers['content-type'];
    if (!contentType || !contentType.includes('multipart/form-data')) {
      return sendJsonError(res, 400, 'Expected multipart/form-data upload.');
    }

    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const body = Buffer.concat(chunks);

      const upstream = await fetch(`${baseUrl}/api/assets`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': contentType,
        },
        body,
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  router.post('/albums', jsonParser, async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const upstream = await fetch(`${baseUrl}/api/albums`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(req.body ?? {}),
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  router.put('/albums/:id/assets', jsonParser, async (req: Request, res: Response) => {
    const resolved = resolveImmichConfig(req);
    if (!resolved.ok) return sendJsonError(res, resolved.status, resolved.error);
    const { baseUrl, apiKey } = resolved.config;

    try {
      const id = encodeURIComponent(String(req.params.id));
      const upstream = await fetch(`${baseUrl}/api/albums/${id}/assets`, {
        method: 'PUT',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(req.body ?? {}),
      });
      await proxyStream(upstream, res);
    } catch (err) {
      sendJsonError(res, 502, err instanceof Error ? err.message : 'Upstream error');
    }
  });

  return router;
}
