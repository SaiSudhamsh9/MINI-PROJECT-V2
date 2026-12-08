import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export interface EnquiryRecord {
  id: string;
  name: string;
  email: string;
  mobile: string;
  subject: string;
  message: string;
  category: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
  updatedAt: string;
}

export interface SystemNotification {
  id: string;
  category: 'weather' | 'scheme' | 'disease' | 'market' | 'advisory';
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  source: string;
  createdAt: string;
}

interface PersistedStore {
  enquiries: EnquiryRecord[];
  adminPasswordHash: string | null;
  schemeSyncMeta: {
    lastAttemptedAt: string | null;
    lastSuccessfulAt: string | null;
    staleWarning: boolean;
    lastError: string | null;
    liveNotes: Record<string, {
      verifiedStatus?: string;
      latestNote?: string;
      deadlineNote?: string;
      portalReachable?: boolean;
      verifiedAt?: string;
      groundingUrls?: Array<{ title: string; uri: string }>;
    }>;
  };
  notifications: SystemNotification[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'rythusathi-store.json');

const DEFAULT_STORE: PersistedStore = {
  enquiries: [],
  adminPasswordHash: null,
  schemeSyncMeta: {
    lastAttemptedAt: null,
    lastSuccessfulAt: null,
    staleWarning: false,
    lastError: null,
    liveNotes: {},
  },
  notifications: [],
};

let cachedStore: PersistedStore | null = null;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): PersistedStore {
  if (cachedStore) return cachedStore;
  try {
    ensureDataDir();
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedStore>;
      cachedStore = {
        enquiries: Array.isArray(parsed.enquiries) ? parsed.enquiries : [],
        adminPasswordHash: typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : null,
        schemeSyncMeta: {
          lastAttemptedAt: parsed.schemeSyncMeta?.lastAttemptedAt ?? null,
          lastSuccessfulAt: parsed.schemeSyncMeta?.lastSuccessfulAt ?? null,
          staleWarning: Boolean(parsed.schemeSyncMeta?.staleWarning),
          lastError: parsed.schemeSyncMeta?.lastError ?? null,
          liveNotes: parsed.schemeSyncMeta?.liveNotes ?? {},
        },
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      };
      return cachedStore;
    }
  } catch (err) {
    console.warn('Could not load store, initializing fresh store:', err);
  }
  cachedStore = structuredClone(DEFAULT_STORE);
  return cachedStore;
}

export function saveStore(store: PersistedStore) {
  cachedStore = store;
  try {
    ensureDataDir();
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist server store:', err);
  }
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeHash(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}
