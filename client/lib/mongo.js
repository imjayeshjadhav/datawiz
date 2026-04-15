// MongoDB connection helper. Uses a cached client across HMR / serverless
// invocations so we don't open a new connection per request.
//
// If MONGODB_URI is not set, every export here becomes a no-op and the
// upload/chat routes transparently fall back to the in-memory store in
// datasets.js. That keeps local dev working before a DB is wired up.

import { MongoClient, ObjectId } from 'mongodb';
import dns from 'dns';

const URI = process.env.MONGODB_URI || '';
const DB_NAME = process.env.MONGODB_DB || 'datawiz';
const COLLECTION = 'datasets';

export const mongoEnabled = Boolean(URI);

// Force public DNS resolvers. Atlas `mongodb+srv://` URIs require SRV
// record lookups, and many ISPs / Windows DNS stacks refuse those
// queries (seen as `querySrv ECONNREFUSED`). Google + Cloudflare always
// resolve SRV correctly.
try {
  dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch {}

const g = globalThis;
if (!g.__datawizMongo) g.__datawizMongo = { client: null, promise: null };

async function getClient() {
  if (!mongoEnabled) return null;
  if (g.__datawizMongo.client) return g.__datawizMongo.client;
  if (!g.__datawizMongo.promise) {
    g.__datawizMongo.promise = new MongoClient(URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    })
      .connect()
      .then((c) => {
        g.__datawizMongo.client = c;
        return c;
      })
      .catch((e) => {
        g.__datawizMongo.promise = null;
        throw e;
      });
  }
  return g.__datawizMongo.promise;
}

export async function getDatasetsCollection() {
  const client = await getClient();
  if (!client) return null;
  return client.db(DB_NAME).collection(COLLECTION);
}

export function toObjectId(id) {
  try {
    return new ObjectId(id);
  } catch {
    return null;
  }
}

export { ObjectId };
