/**
 * RythuSathi - Application State Store
 * Persists farmer profile, language, accessibility, disease scan history,
 * AI chat history, and notification read states locally (and syncs to Firestore when signed in).
 */

const STORAGE_KEYS = {
  LANG: 'rythusathi_lang',
  USER: 'rythusathi_user',
  READ_ALERTS: 'rythusathi_read_alerts',
  A11Y: 'rythusathi_a11y',
  DISEASE_HISTORY: 'rythusathi_disease_history',
  CHAT_HISTORY: 'rythusathi_chat_history',
};

export const SOIL_TYPE_OPTIONS = [
  'Black Cotton Soil',
  'Deep Black Soil',
  'Medium Black Soil',
  'Shallow Black Soil',
  'Red Sandy Soil',
  'Red Loamy Soil',
  'Sandy Soil',
  'Sandy Loam',
  'Clay Soil',
  'Clay Loam',
  'Alluvial Soil',
  'Laterite Soil',
  'Loamy Soil',
  'Saline Soil',
  'Alkaline Soil',
  'Gravelly Soil',
  'Mixed Soil',
  'Other / Unknown',
];

export const WATER_SOURCE_OPTIONS = [
  'Canal Irrigation',
  'Borewell',
  'Open Well',
  'Rainfed / Monsoon Dependent',
  'Drip Irrigation',
  'Sprinkler Irrigation',
  'Tank Irrigation',
  'River Irrigation',
  'Farm Pond',
  'Community Irrigation',
  'Mixed Water Sources',
  'Limited Water Availability',
  'Seasonal Water Availability',
  'Other',
];

export const WATER_PATTERN_OPTIONS = [
  'Water availability throughout the year',
  'Water availability during monsoon only',
  'Water shortage during summer',
  'Groundwater-dependent irrigation',
];

export const FARMER_CATEGORY_OPTIONS = [
  'Small & Marginal Farmer',
  'Medium Farmer',
  'Large Farmer',
  'Tenant / Sharecropper',
  'Women Farmer',
  'FPO / Cooperative',
];

export const defaultFarmer = {
  id: 'farmer_local',
  name: 'Ramesh Reddy',
  mobile: '',
  email: '',
  state: 'Telangana',
  district: 'Karimnagar',
  mandal: 'Choppadandi',
  village: 'Choppadandi',
  landArea: '3.5',
  soilType: 'Black Cotton Soil',
  primaryCrop: 'Paddy (MTU 1010)',
  irrigation: 'Canal Irrigation',
  waterPattern: 'Water availability throughout the year',
  farmerCategory: 'Small & Marginal Farmer',
  activities: 'Crop Cultivation',
  preferredLanguage: 'en',
  notifyWeather: true,
  notifySchemes: true,
  notifyMarket: true,
  notifyDisease: true,
  isLoggedIn: true,
};

export const mockCalendarEvents = [
  {
    id: 'cal_1',
    date: 'Jun 15 - Jun 25',
    title: 'Nursery Preparation & Seed Treatment',
    stage: 'Seedling',
    status: 'completed',
    desc: 'Prepare raised nursery beds and treat certified seeds before sowing.',
  },
  {
    id: 'cal_2',
    date: 'Jul 10 - Jul 18',
    title: 'Main Field Preparation & Transplanting',
    stage: 'Transplanting',
    status: 'completed',
    desc: 'Maintain recommended row spacing and apply basal Phosphorus/Potash per Soil Health Card.',
  },
  {
    id: 'cal_3',
    date: 'Aug 02 - Aug 06',
    title: 'First Weeding & Water Regulation',
    stage: 'Early Vegetative',
    status: 'completed',
    desc: 'Run mechanical cono-weeder between rows and aerate root zone.',
  },
  {
    id: 'cal_4',
    date: 'Aug 20 - Aug 25',
    title: 'Active Tillering & Split Top-Dressing',
    stage: 'Tillering',
    status: 'important',
    desc: 'Apply split Urea on moist (not deep flooded) soil; check weather forecast before broadcasting.',
  },
  {
    id: 'cal_5',
    date: 'Sep 10 - Sep 15',
    title: 'Panicle Initiation & Pest Scouting',
    stage: 'Panicle Initiation',
    status: 'upcoming',
    desc: 'Monitor pheromone traps and leaf margins early morning for blight or stem borer.',
  },
  {
    id: 'cal_6',
    date: 'Oct 05 - Oct 12',
    title: 'Flowering & Grain Filling Moisture Care',
    stage: 'Flowering',
    status: 'upcoming',
    desc: 'Avoid moisture stress during pollination and grain filling.',
  },
  {
    id: 'cal_7',
    date: 'Nov 01 - Nov 10',
    title: 'Field Drainage & Harvest Readiness',
    stage: 'Maturity',
    status: 'upcoming',
    desc: 'Drain water 10 days prior to harvest; dry grain safely before storage or mandi sale.',
  },
];

export function getSavedLanguage() {
  return localStorage.getItem(STORAGE_KEYS.LANG) || 'en';
}

export function saveLanguage(lang) {
  localStorage.setItem(STORAGE_KEYS.LANG, lang);
}

export function getSavedFarmer() {
  const data = localStorage.getItem(STORAGE_KEYS.USER);
  if (data) {
    try {
      return { ...defaultFarmer, ...JSON.parse(data) };
    } catch {
      return { ...defaultFarmer };
    }
  }
  return { ...defaultFarmer };
}

export function saveFarmer(farmer) {
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(farmer));
}

export function getReadAlertIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.READ_ALERTS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveReadAlertIds(ids) {
  localStorage.setItem(STORAGE_KEYS.READ_ALERTS, JSON.stringify(ids.slice(-200)));
}

export function getSavedAccessibility() {
  const data = localStorage.getItem(STORAGE_KEYS.A11Y);
  if (data) {
    try {
      return JSON.parse(data);
    } catch {
      return { fontSize: 'normal', highContrast: false };
    }
  }
  return { fontSize: 'normal', highContrast: false };
}

export function saveAccessibility(settings) {
  localStorage.setItem(STORAGE_KEYS.A11Y, JSON.stringify(settings));
}

export function getSavedDiseaseHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DISEASE_HISTORY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveDiseaseHistory(list) {
  localStorage.setItem(STORAGE_KEYS.DISEASE_HISTORY, JSON.stringify(list.slice(0, 20)));
}

export function getSavedChatHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CHAT_HISTORY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(list) {
  localStorage.setItem(STORAGE_KEYS.CHAT_HISTORY, JSON.stringify(list.slice(-30)));
}
