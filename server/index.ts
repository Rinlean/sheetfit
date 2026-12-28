import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createImmichRouter } from './immichProxy.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';

const app = express();
app.use('/api/immich', createImmichRouter());
app.use(express.static(distDir));

// SPA fallback
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, host, () => {
  console.log(`SheetFit listening on http://${host}:${port}`);
});
