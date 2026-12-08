import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  isGeminiConfigured,
  askAgriAssistant,
  analyzeCropDiseaseImage,
  FarmerContextInput,
  ChatHistoryTurn,
} from './src/server/gemini.ts';
import { fetchLiveWeather } from './src/server/weather.ts';
import {
  getSchemesWithEvaluation,
  syncSchemesWithOfficialSources,
  startSchemeSyncScheduler,
} from './src/server/schemes.ts';
import { fetchMandiPrices } from './src/server/market.ts';
import {
  generateCropAdvisory,
  generateFertilizerAdvisory,
  SOIL_TYPES,
  WATER_SOURCES,
  WATER_PATTERNS,
} from './src/server/advisory.ts';
import { getCentralizedNotifications } from './src/server/notifications.ts';
import {
  loadStore,
  saveStore,
  hashPasscode,
  verifyPasscodeHash,
} from './src/server/store.ts';

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);

// Body parsing with generous limit for base64 leaf images (10 MB)
app.use(express.json({ limit: '10mb' }));

// Simple in-memory rate limiter per IP for API endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = rateBucket.get(ip);
    if (!entry || entry.resetAt <= now) {
      rateBucket.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (entry.count >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: 'Too many requests. Please wait a moment and try again.',
      });
    }
    entry.count += 1;
    next();
  };
}

// In-memory signed admin session tokens (HMAC-SHA256)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
function issueAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + 8 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const token = header.slice('Bearer '.length).trim();
  if (!verifyAdminToken(token)) {
    return res.status(401).json({ success: false, error: 'Invalid or expired admin session.' });
  }
  next();
}

// ================= HEALTH & METADATA =================
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: isGeminiConfigured(),
    dataGovConfigured: Boolean(process.env.DATA_GOV_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/options', (_req, res) => {
  res.json({
    success: true,
    soilTypes: SOIL_TYPES,
    waterSources: WATER_SOURCES,
    waterPatterns: WATER_PATTERNS,
  });
});

// ================= LIVE WEATHER =================
app.get('/api/weather', rateLimit(40, 60_000), async (req, res) => {
  try {
    const village = typeof req.query.village === 'string' ? req.query.village : '';
    const mandal = typeof req.query.mandal === 'string' ? req.query.mandal : '';
    const district = typeof req.query.district === 'string' ? req.query.district : 'Karimnagar';
    const state = typeof req.query.state === 'string' ? req.query.state : 'Telangana';
    const forceRefresh = req.query.refresh === 'true';

    const data = await fetchLiveWeather({ village, mandal, district, state, forceRefresh });
    res.json({ success: true, data });
  } catch (err) {
    console.error('Weather API error:', err);
    res.status(502).json({
      success: false,
      error: 'Unable to retrieve live meteorological data right now. Please try refreshing shortly.',
    });
  }
});

// ================= MANDI MARKET PRICES =================
app.get('/api/market', rateLimit(40, 60_000), async (req, res) => {
  try {
    const crop = typeof req.query.crop === 'string' ? req.query.crop : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const market = typeof req.query.market === 'string' ? req.query.market : undefined;
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;

    const data = await fetchMandiPrices({ crop, state, district, market, date });
    res.json({ success: true, ...data });
  } catch (err) {
    console.error('Market API error:', err);
    res.status(500).json({ success: false, error: 'Failed to retrieve mandi price information.' });
  }
});

// ================= GOVERNMENT SCHEMES =================
app.post('/api/schemes/match', (req, res) => {
  const profile = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, string>;
  const result = getSchemesWithEvaluation(profile);
  res.json({ success: true, ...result });
});

app.post('/api/schemes/sync', rateLimit(10, 60_000), async (req, res) => {
  try {
    const state = typeof req.body?.state === 'string' && req.body.state.trim() ? req.body.state.trim() : 'Telangana';
    const result = await syncSchemesWithOfficialSources(state);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Scheme sync error:', err);
    res.status(500).json({ success: false, error: 'Scheme verification sync encountered an error.' });
  }
});

// ================= NOTIFICATIONS & SYNC =================
app.get('/api/notifications', rateLimit(40, 60_000), async (req, res) => {
  try {
    const village = typeof req.query.village === 'string' ? req.query.village : '';
    const mandal = typeof req.query.mandal === 'string' ? req.query.mandal : '';
    const district = typeof req.query.district === 'string' ? req.query.district : 'Karimnagar';
    const state = typeof req.query.state === 'string' ? req.query.state : 'Telangana';

    const data = await getCentralizedNotifications({ village, mandal, district, state });
    res.json({ success: true, ...data });
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ success: false, error: 'Unable to load notifications.' });
  }
});

// ================= CROP & FERTILIZER ADVISORY =================
app.post('/api/advisory/crop', async (req, res) => {
  try {
    const body = req.body || {};
    let liveWeatherSummary = null;
    try {
      const wx = await fetchLiveWeather({
        district: typeof body.district === 'string' ? body.district : 'Karimnagar',
        state: typeof body.state === 'string' ? body.state : 'Telangana',
      });
      liveWeatherSummary = {
        temperature: wx.temperature,
        rainProbability: wx.rainProbability,
        humidity: wx.humidity,
      };
    } catch {
      // Optional weather enrichment
    }

    const result = generateCropAdvisory({
      soilType: String(body.soilType || 'Loamy Soil'),
      season: String(body.season || 'Kharif'),
      waterAvailability: String(body.waterAvailability || 'Rainfed / Monsoon Dependent'),
      waterPattern: typeof body.waterPattern === 'string' ? body.waterPattern : undefined,
      irrigationFrequency: typeof body.irrigationFrequency === 'string' ? body.irrigationFrequency : undefined,
      soilMoisture: typeof body.soilMoisture === 'string' ? body.soilMoisture : undefined,
      previousCrop: typeof body.previousCrop === 'string' ? body.previousCrop : undefined,
      district: typeof body.district === 'string' ? body.district : undefined,
      state: typeof body.state === 'string' ? body.state : undefined,
      landArea: typeof body.landArea === 'string' ? body.landArea : undefined,
      soilPH: body.soilPH !== '' && body.soilPH != null ? Number(body.soilPH) : null,
      soilEC: body.soilEC !== '' && body.soilEC != null ? Number(body.soilEC) : null,
      soilN: body.soilN !== '' && body.soilN != null ? Number(body.soilN) : null,
      soilP: body.soilP !== '' && body.soilP != null ? Number(body.soilP) : null,
      soilK: body.soilK !== '' && body.soilK != null ? Number(body.soilK) : null,
      organicCarbon: body.organicCarbon !== '' && body.organicCarbon != null ? Number(body.organicCarbon) : null,
      liveWeatherSummary,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Crop advisory error:', err);
    res.status(400).json({ success: false, error: 'Invalid crop recommendation parameters.' });
  }
});

app.post('/api/advisory/fertilizer', (req, res) => {
  try {
    const body = req.body || {};
    const result = generateFertilizerAdvisory({
      crop: String(body.crop || 'Paddy'),
      growthStage: String(body.growthStage || 'Tillering'),
      soilType: typeof body.soilType === 'string' ? body.soilType : undefined,
      soilN: body.soilN !== '' && body.soilN != null ? Number(body.soilN) : null,
      soilP: body.soilP !== '' && body.soilP != null ? Number(body.soilP) : null,
      soilK: body.soilK !== '' && body.soilK != null ? Number(body.soilK) : null,
      soilPH: body.soilPH !== '' && body.soilPH != null ? Number(body.soilPH) : null,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Fertilizer advisory error:', err);
    res.status(400).json({ success: false, error: 'Invalid fertilizer advisory parameters.' });
  }
});

// ================= GEMINI AI ASSISTANT =================
app.post('/api/ai/chat', rateLimit(25, 60_000), async (req, res) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 2000) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid farming question (1–2000 characters).',
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        success: false,
        requiresCredential: 'GEMINI_API_KEY',
        error: 'Gemini AI Assistant is not yet configured with GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const farmerProfile = (req.body?.farmerProfile || {}) as FarmerContextInput;
    const language = typeof req.body?.language === 'string' ? req.body.language : 'en';
    const history = Array.isArray(req.body?.history)
      ? (req.body.history as ChatHistoryTurn[]).filter(
          (h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string'
        )
      : [];

    // Retrieve actual module context for live weather, schemes, and market status
    const [weatherRes, marketRes] = await Promise.allSettled([
      fetchLiveWeather({
        village: farmerProfile.village,
        mandal: farmerProfile.mandal,
        district: farmerProfile.district,
        state: farmerProfile.state,
      }),
      fetchMandiPrices({
        crop: farmerProfile.primaryCrop?.split(' ')[0],
        state: farmerProfile.state,
      }),
    ]);

    const schemesEval = getSchemesWithEvaluation(farmerProfile);

    const liveContext = {
      weather:
        weatherRes.status === 'fulfilled'
          ? {
              isLive: weatherRes.value.isLive,
              location: weatherRes.value.location,
              temperatureC: weatherRes.value.temperature,
              humidityPct: weatherRes.value.humidity,
              rainProbPct: weatherRes.value.rainProbability,
              windKmh: weatherRes.value.windSpeed,
              condition: weatherRes.value.condition,
              advice: weatherRes.value.farmingAdvice,
              fetchedAt: weatherRes.value.fetchedAt,
            }
          : { isLive: false, note: 'Weather API temporarily unavailable' },
      schemesSummary: schemesEval.schemes.slice(0, 8).map((s) => ({
        name: s.name,
        level: s.level,
        eligibility: s.eligibilityCategory,
        status: s.applicationStatus,
        officialWebsite: s.officialWebsite,
        maxBenefit: s.maxBenefitAmount,
      })),
      marketSummary:
        marketRes.status === 'fulfilled'
          ? {
              isLive: marketRes.value.isLive,
              statusNotice: marketRes.value.statusNotice,
              records: marketRes.value.records.slice(0, 6),
            }
          : { isLive: false },
    };

    const result = await askAgriAssistant({
      message,
      history,
      farmerProfile,
      language,
      liveContext,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    console.error('AI chat error:', err);
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Unable to generate AI response right now.',
    });
  }
});

// ================= GEMINI VISION CROP DISEASE DETECTION =================
app.post('/api/disease/analyze', rateLimit(15, 60_000), async (req, res) => {
  try {
    const dataUrl = typeof req.body?.image === 'string' ? req.body.image : '';
    const cropType = typeof req.body?.cropType === 'string' ? req.body.cropType.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'en';

    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
    if (!match) {
      return res.status(400).json({
        success: false,
        error: 'Please upload a valid JPEG, PNG, or WebP leaf image.',
      });
    }

    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const imageBase64 = match[2];
    if (imageBase64.length > 8_500_000) {
      return res.status(400).json({
        success: false,
        error: 'Image file is too large. Please upload an image under 6 MB.',
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        success: false,
        requiresCredential: 'GEMINI_API_KEY',
        error: 'Image disease analysis requires GEMINI_API_KEY configured in Settings > Secrets.',
      });
    }

    const analysis = await analyzeCropDiseaseImage({
      imageBase64,
      mimeType,
      cropType,
      notes,
      language,
    });

    res.json({ success: true, data: analysis });
  } catch (err) {
    console.error('Disease detection error:', err);
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Could not analyze the uploaded leaf image.',
    });
  }
});

// ================= CONTACT US & ADMIN ENQUIRIES =================
app.post('/api/contact', rateLimit(10, 60_000), (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'General Enquiry';

  if (!name || name.length > 120) {
    return res.status(400).json({ success: false, error: 'Please enter a valid name (max 120 characters).' });
  }
  if (!email && !mobile) {
    return res.status(400).json({ success: false, error: 'Please provide either an email address or mobile number.' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  if (mobile && !/^[0-9+\-\s()]{7,20}$/.test(mobile)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid mobile number.' });
  }
  if (!subject || subject.length > 200) {
    return res.status(400).json({ success: false, error: 'Please enter a subject (max 200 characters).' });
  }
  if (!message || message.length < 10 || message.length > 2000) {
    return res.status(400).json({ success: false, error: 'Message must be between 10 and 2000 characters.' });
  }

  const store = loadStore();
  const now = new Date().toISOString();
  const record = {
    id: `enq_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    name,
    email,
    mobile,
    subject,
    message,
    category,
    status: 'open' as const,
    createdAt: now,
    updatedAt: now,
  };
  store.enquiries.unshift(record);
  store.enquiries = store.enquiries.slice(0, 500);
  saveStore(store);

  res.status(201).json({
    success: true,
    enquiryId: record.id,
    createdAt: record.createdAt,
  });
});

app.get('/api/admin/status', (_req, res) => {
  const store = loadStore();
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  res.json({
    success: true,
    needsBootstrap: !envPass && !store.adminPasswordHash,
    envConfigured: Boolean(envPass),
  });
});

app.post('/api/admin/bootstrap', rateLimit(5, 60_000), (req, res) => {
  const store = loadStore();
  if (process.env.ADMIN_PASSCODE?.trim() || store.adminPasswordHash) {
    return res.status(409).json({
      success: false,
      error: 'Admin passcode is already configured. Please log in.',
    });
  }
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (passcode.length < 8 || passcode.length > 100) {
    return res.status(400).json({
      success: false,
      error: 'Choose an admin passcode with at least 8 characters.',
    });
  }
  store.adminPasswordHash = hashPasscode(passcode);
  saveStore(store);
  const token = issueAdminToken();
  res.json({ success: true, token });
});

app.post('/api/admin/login', rateLimit(10, 60_000), (req, res) => {
  const store = loadStore();
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  if (envPass) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ success: false, error: 'Incorrect admin passcode.' });
    }
    return res.json({ success: true, token: issueAdminToken() });
  }

  if (!store.adminPasswordHash) {
    return res.status(400).json({
      success: false,
      needsBootstrap: true,
      error: 'No admin passcode claimed yet. Please set up the admin passcode first.',
    });
  }

  if (!verifyPasscodeHash(passcode, store.adminPasswordHash)) {
    return res.status(401).json({ success: false, error: 'Incorrect admin passcode.' });
  }

  res.json({ success: true, token: issueAdminToken() });
});

app.get('/api/admin/enquiries', requireAdminAuth, (_req, res) => {
  const store = loadStore();
  res.json({
    success: true,
    enquiries: store.enquiries,
  });
});

app.patch('/api/admin/enquiries/:id', requireAdminAuth, (req, res) => {
  const id = req.params.id;
  const status = req.body?.status;
  if (status !== 'open' && status !== 'reviewed' && status !== 'resolved') {
    return res.status(400).json({ success: false, error: 'Invalid enquiry status.' });
  }
  const store = loadStore();
  const target = store.enquiries.find((e) => e.id === id);
  if (!target) {
    return res.status(404).json({ success: false, error: 'Enquiry not found.' });
  }
  target.status = status;
  target.updatedAt = new Date().toISOString();
  saveStore(store);
  res.json({ success: true, enquiry: target });
});

// ================= START SERVER + VITE / STATIC =================
async function startServer() {
  startSchemeSyncScheduler();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RythuSathi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RythuSathi server:', err);
  process.exit(1);
});
