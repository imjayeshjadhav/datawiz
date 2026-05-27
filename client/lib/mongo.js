// MongoDB connection helper. Uses a cached client across HMR / serverless
// invocations so we don't open a new connection per request.
//
// If MONGODB_URI is not set, every export here becomes a no-op and the
// upload/chat routes transparently fall back to the in-memory store in
// datasets.js. That keeps local dev working before a DB is wired up.

import { MongoClient, ObjectId } from 'mongodb';
import { Resolver } from 'node:dns/promises';

const URI = process.env.MONGODB_URI || '';
const DB_NAME = process.env.MONGODB_DB || 'datawiz';
const COLLECTION = 'datasets';

export const mongoEnabled = Boolean(URI);

// ---------------------------------------------------------------------------
// SRV → direct URI resolver
// On restricted networks (campus, VPN, hotel) the system DNS often drops SRV
// queries, which causes `mongodb+srv://` to fail with ECONNREFUSED.  We work
// around this by resolving SRV + TXT records ourselves via Google / Cloudflare
// public DNS before handing a standard `mongodb://` URI to the driver.
// ---------------------------------------------------------------------------

async function resolveSrvUri(srvUri) {
  // Only transform mongodb+srv:// URIs — standard URIs pass through as-is.
  if (!srvUri.startsWith('mongodb+srv://')) return srvUri;

  const url = new URL(srvUri.replace('mongodb+srv://', 'http://'));
  const host = url.hostname; // e.g. cluster0.naq18ex.mongodb.net
  const srvName = `_mongodb._tcp.${host}`;

  const resolver = new Resolver();
  resolver.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);

  // Resolve SRV records to get the actual shard hosts.
  const srvRecords = await resolver.resolveSrv(srvName);
  const hostList = srvRecords
    .map((r) => `${r.name}:${r.port}`)
    .join(',');

  // Resolve TXT records for authSource / replicaSet options.
  let txtParams = '';
  try {
    const txtRecords = await resolver.resolveTxt(host);
    txtParams = txtRecords.flat().join('');
  } catch {
    // TXT record is optional — Atlas always has one, but don't break if missing.
  }

  // Rebuild as a standard mongodb:// URI.
  const creds = url.username
    ? `${url.username}:${url.password}@`
    : '';
  const existingParams = url.search ? url.search.slice(1) : '';
  const allParams = [txtParams, 'ssl=true', existingParams]
    .filter(Boolean)
    .join('&');

  const directUri = `mongodb://${creds}${hostList}${url.pathname}?${allParams}`;
  console.log('[mongo] resolved SRV → direct connection (%d hosts)', srvRecords.length);
  return directUri;
}

const g = globalThis;
if (!g.__datawizMongo) g.__datawizMongo = { client: null, promise: null };

async function getClient() {
  if (!mongoEnabled) return null;
  if (g.__datawizMongo.client) return g.__datawizMongo.client;
  if (!g.__datawizMongo.promise) {
    g.__datawizMongo.promise = (async () => {
      let connUri = URI;
      try {
        connUri = await resolveSrvUri(URI);
      } catch (e) {
        // If our manual resolution fails, fall back to the original URI
        // and let the driver try its own resolution.
        console.warn('[mongo] manual SRV resolution failed, using original URI:', e?.message);
      }
      const client = await new MongoClient(connUri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
        family: 4,
      }).connect();
      g.__datawizMongo.client = client;
      console.log('[mongo] connected to Atlas');
      return client;
    })().catch((e) => {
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
