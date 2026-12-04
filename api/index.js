import { getDb } from '../server/db.js';
import { createApp } from '../server/index.js';

const app = createApp();

export default async function handler(req, res) {
  await getDb();
  return app(req, res);
}
