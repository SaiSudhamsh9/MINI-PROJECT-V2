/**
 * RythuSathi API Service Layer
 * Connects directly to Express backend endpoints for:
 * - Gemini AI Assistant (/api/ai/chat)
 * - Gemini Vision Crop Disease Detection (/api/disease/analyze)
 * - Live Open-Meteo Weather & Advisories (/api/weather)
 * - Official Agmarknet Mandi Prices (/api/market)
 * - Government Schemes Discovery, Eligibility & Sync (/api/schemes/*)
 * - Crop & Fertilizer Advisory (/api/advisory/*)
 * - Centralized Notifications (/api/notifications)
 * - Contact Enquiries & Admin Access (/api/contact, /api/admin/*)
 */

async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  let body = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  if (!res.ok || body.success === false) {
    const err = new Error(body.error || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.requiresCredential = body.requiresCredential;
    err.needsBootstrap = body.needsBootstrap;
    throw err;
  }
  return body;
}

export async function getCropRecommendation(params = {}) {
  return requestJson('/api/advisory/crop', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function getFertilizerRecommendation(params = {}) {
  return requestJson('/api/advisory/fertilizer', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function detectDisease({ image, cropType, notes, language }) {
  return requestJson('/api/disease/analyze', {
    method: 'POST',
    body: JSON.stringify({ image, cropType, notes, language }),
  });
}

export async function getWeather(params = {}) {
  const qs = new URLSearchParams();
  if (params.village) qs.set('village', params.village);
  if (params.mandal) qs.set('mandal', params.mandal);
  if (params.district) qs.set('district', params.district);
  if (params.state) qs.set('state', params.state);
  if (params.refresh) qs.set('refresh', 'true');
  return requestJson(`/api/weather?${qs.toString()}`);
}

export async function getMarketPrices(filter = {}) {
  const qs = new URLSearchParams();
  if (filter.crop) qs.set('crop', filter.crop);
  if (filter.state && filter.state !== 'all') qs.set('state', filter.state);
  if (filter.district && filter.district !== 'all') qs.set('district', filter.district);
  if (filter.market && filter.market !== 'all') qs.set('market', filter.market);
  if (filter.date) qs.set('date', filter.date);
  return requestJson(`/api/market?${qs.toString()}`);
}

export async function getMatchedSchemes(farmerProfile = {}) {
  return requestJson('/api/schemes/match', {
    method: 'POST',
    body: JSON.stringify(farmerProfile),
  });
}

export async function syncSchemes(state = 'Telangana') {
  return requestJson('/api/schemes/sync', {
    method: 'POST',
    body: JSON.stringify({ state }),
  });
}

export async function getNotifications(params = {}) {
  const qs = new URLSearchParams();
  if (params.village) qs.set('village', params.village);
  if (params.mandal) qs.set('mandal', params.mandal);
  if (params.district) qs.set('district', params.district);
  if (params.state) qs.set('state', params.state);
  return requestJson(`/api/notifications?${qs.toString()}`);
}

export async function sendChatMessage({ message, history, farmerProfile, language }) {
  return requestJson('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify({ message, history, farmerProfile, language }),
  });
}

export async function submitContactEnquiry(payload) {
  return requestJson('/api/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getAdminStatus() {
  return requestJson('/api/admin/status');
}

export async function bootstrapAdminPasscode(passcode) {
  return requestJson('/api/admin/bootstrap', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export async function loginAdminPasscode(passcode) {
  return requestJson('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export async function fetchAdminEnquiries(token) {
  return requestJson('/api/admin/enquiries', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export async function updateAdminEnquiryStatus(token, id, status) {
  return requestJson(`/api/admin/enquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
}
