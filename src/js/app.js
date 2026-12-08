/**
 * RythuSathi - Main Application Controller
 * Connects UI views, 8-language RTL/LTR support, Web Speech voice I/O,
 * Express/Gemini/Open-Meteo/Agmarknet/Schemes APIs, and Firebase Auth/Firestore sync.
 */

import { translations, SUPPORTED_LANGUAGES } from './translations.js';
import {
  SOIL_TYPE_OPTIONS,
  WATER_SOURCE_OPTIONS,
  WATER_PATTERN_OPTIONS,
  FARMER_CATEGORY_OPTIONS,
  mockCalendarEvents,
  getSavedLanguage,
  saveLanguage,
  getSavedFarmer,
  saveFarmer,
  getReadAlertIds,
  saveReadAlertIds,
  getSavedAccessibility,
  saveAccessibility,
  getSavedDiseaseHistory,
  saveDiseaseHistory,
  getSavedChatHistory,
  saveChatHistory,
} from './state.js';
import {
  getCropRecommendation,
  getFertilizerRecommendation,
  detectDisease,
  getWeather,
  getMarketPrices,
  getMatchedSchemes,
  syncSchemes,
  getNotifications,
  sendChatMessage,
  submitContactEnquiry,
  getAdminStatus,
  bootstrapAdminPasscode,
  loginAdminPasscode,
  fetchAdminEnquiries,
  updateAdminEnquiryStatus,
} from './api.js';
import {
  startListening,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
  announceToScreenReader,
} from './speech.js';
import {
  subscribeAuthState,
  signInWithGooglePopup,
  signOutFirebase,
  loadFarmerProfileFromCloud,
  saveFarmerProfileToCloud,
  saveDiseaseScanToCloud,
  loadDiseaseHistoryFromCloud,
  saveChatMessageToCloud,
  loadChatHistoryFromCloud,
  saveEnquiryToCloud,
} from './firebase.js';
import samplePhotoUrl from '../assets/images/disease_leaf_sample_1790341269552.jpg';

// Application State
let currentLang = getSavedLanguage();
if (!translations[currentLang]) currentLang = 'en';

let farmer = getSavedFarmer();
let readAlertIds = new Set(getReadAlertIds());
let a11ySettings = getSavedAccessibility();
let diseaseHistory = getSavedDiseaseHistory();
let chatHistory = getSavedChatHistory();

let currentWeatherData = null;
let currentSchemesData = [];
let currentSchemesSyncMeta = null;
let currentMarketData = null;
let currentNotifications = [];
let currentNotifSyncStatus = null;

let currentSelectedCrop = 'Paddy';
let selectedScheme = null;
let currentRegStep = 1;
let uploadedDiseasePhoto = null;
let firebaseUser = null;

// Admin token strictly held in JS memory only (never stored in localStorage)
let adminToken = null;
let adminNeedsBootstrap = false;

// ================= SECURITY & UTILITY HELPERS =================
function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeUrl(url) {
  if (!url || typeof url !== 'string') return '#';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback
  }
  return '#';
}

function formatDateTime(iso) {
  if (!iso) return 'Not yet synced';
  try {
    return new Date(iso).toLocaleString(currentLang === 'en' ? 'en-IN' : currentLang, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

let toastTimer = null;
function showToast(message, isError = false) {
  const el = document.getElementById('appToastBanner');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('error', Boolean(isError));
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 4200);
}

export function t(key) {
  const dict = translations[currentLang] || translations.en;
  return dict[key] || translations.en[key] || key;
}

function translateOption(groupKey, value) {
  const dict = translations[currentLang] || translations.en;
  const map = dict[groupKey];
  if (map && map[value]) return map[value];
  return value;
}

function populateSelectWithOptions(selectId, options, groupKey, preferredValue) {
  const el = document.getElementById(selectId);
  if (!el) return;
  const currentVal = el.value || preferredValue || options[0];
  el.innerHTML = options
    .map(
      (opt) =>
        `<option value="${escapeHtml(opt)}">${escapeHtml(translateOption(groupKey, opt))}</option>`
    )
    .join('');
  if (options.includes(currentVal)) {
    el.value = currentVal;
  } else if (preferredValue && options.includes(preferredValue)) {
    el.value = preferredValue;
  }
}

function populateAllDynamicSelects() {
  populateSelectWithOptions('cropRecSoil', SOIL_TYPE_OPTIONS, 'soilLabels', farmer.soilType);
  populateSelectWithOptions('profSoil', SOIL_TYPE_OPTIONS, 'soilLabels', farmer.soilType);
  populateSelectWithOptions('regSoil', SOIL_TYPE_OPTIONS, 'soilLabels', farmer.soilType);

  populateSelectWithOptions('cropRecWater', WATER_SOURCE_OPTIONS, 'waterLabels', farmer.irrigation);
  populateSelectWithOptions('profIrrig', WATER_SOURCE_OPTIONS, 'waterLabels', farmer.irrigation);
  populateSelectWithOptions('regIrrig', WATER_SOURCE_OPTIONS, 'waterLabels', farmer.irrigation);

  populateSelectWithOptions('cropRecWaterPattern', WATER_PATTERN_OPTIONS, 'waterPatternLabels', farmer.waterPattern);
  populateSelectWithOptions('profWaterPattern', WATER_PATTERN_OPTIONS, 'waterPatternLabels', farmer.waterPattern);

  populateSelectWithOptions('profCategory', FARMER_CATEGORY_OPTIONS, 'categoryLabels', farmer.farmerCategory);
  populateSelectWithOptions('regCategory', FARMER_CATEGORY_OPTIONS, 'categoryLabels', farmer.farmerCategory);
}

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  populateAllDynamicSelects();
  initLanguage();
  initNavigation();
  initFirebaseAuth();
  initDashboard();
  initCropRecommendation();
  initFertilizerRecommendation();
  initDiseaseDetection();
  initWeather();
  initMarketPrices();
  initGovernmentSchemes();
  initCalendar();
  initAlerts();
  initProfile();
  initVoiceAssistant();
  initContactAndAdmin();
  initRegistrationWizard();
  initAudioButtons();

  // Default view
  switchView(farmer.isLoggedIn ? 'dashboard' : 'landing');

  // Initial background data loads
  refreshLiveWeather(false);
  refreshSchemes(false);
  refreshMarketPrices();
  refreshNotifications();
  runInitialCropAndFertilizerDefaults();
});

async function runInitialCropAndFertilizerDefaults() {
  try {
    const cropRes = await getCropRecommendation({
      soilType: farmer.soilType,
      season: 'Kharif',
      waterAvailability: farmer.irrigation,
      waterPattern: farmer.waterPattern,
      district: farmer.district,
      state: farmer.state,
      landArea: farmer.landArea,
    });
    renderCropRecResult(cropRes.data);
  } catch {
    // non-fatal
  }

  try {
    const fertRes = await getFertilizerRecommendation({
      crop: farmer.primaryCrop?.split(' ')[0] || 'Paddy',
      growthStage: 'Tillering / Vegetative',
      soilType: farmer.soilType,
    });
    renderFertilizerResult(fertRes.data);
  } catch {
    // non-fatal
  }
}

// ================= LANGUAGE & RTL =================
export function initLanguage() {
  const select = document.getElementById('languageSelect');
  if (select) {
    select.value = currentLang;
    select.addEventListener('change', (e) => {
      setLanguage(e.target.value);
    });
  }
  applyLanguageDirection(currentLang);
  applyTranslations();
}

function applyLanguageDirection(lang) {
  const meta = SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[0];
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;
}

export function setLanguage(lang) {
  if (!translations[lang]) return;
  currentLang = lang;
  saveLanguage(lang);

  const select = document.getElementById('languageSelect');
  if (select) select.value = lang;

  applyLanguageDirection(lang);
  applyTranslations();
  populateAllDynamicSelects();

  renderDashboard();
  renderWeatherDisplay();
  renderMarketDisplay();
  renderSchemes();
  renderCalendar();
  renderAlerts();
  renderDiseaseHistory();
  renderChatHistory();

  announceToScreenReader(t('a11yAnnounceLang'));
}

export function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const val = t(key);
    if (val) {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        el.placeholder = val;
      } else {
        el.textContent = val;
      }
    }
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    el.placeholder = t(key);
  });
}

// ================= ACCESSIBILITY & AUDIO =================
export function initAccessibility() {
  const dropdownToggle = document.getElementById('a11yDropdownToggle');
  const dropdownPanel = document.getElementById('a11yDropdownPanel');
  const readPageBtn = document.getElementById('a11yReadPageBtn');
  const stopAudioBtn = document.getElementById('a11yStopAudioBtn');
  const toggleTextBtn = document.getElementById('a11yToggleTextSizeBtn');
  const toggleContrastBtn = document.getElementById('a11yToggleContrastBtn');

  if (a11ySettings.fontSize === 'large') {
    document.documentElement.classList.add('text-size-large');
  }
  if (a11ySettings.highContrast) {
    document.documentElement.classList.add('high-contrast');
    toggleContrastBtn?.classList.add('active');
  }

  if (dropdownToggle && dropdownPanel) {
    dropdownToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = dropdownPanel.classList.toggle('open');
      dropdownToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    document.addEventListener('click', (e) => {
      if (!dropdownToggle.contains(e.target) && !dropdownPanel.contains(e.target)) {
        dropdownPanel.classList.remove('open');
        dropdownToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  readPageBtn?.addEventListener('click', () => {
    const activeSection = document.querySelector('.view-section.active');
    if (activeSection) {
      const textToRead = activeSection.innerText.slice(0, 900);
      speakText(
        textToRead,
        currentLang,
        () => readPageBtn.classList.add('text-emerald-700', 'font-bold'),
        () => readPageBtn.classList.remove('text-emerald-700', 'font-bold')
      );
    }
    dropdownPanel?.classList.remove('open');
  });

  stopAudioBtn?.addEventListener('click', () => {
    stopSpeaking();
    resetAudioButtonStates();
    dropdownPanel?.classList.remove('open');
  });

  toggleTextBtn?.addEventListener('click', () => {
    const isLarge = document.documentElement.classList.toggle('text-size-large');
    a11ySettings.fontSize = isLarge ? 'large' : 'normal';
    saveAccessibility(a11ySettings);
    const label = document.getElementById('a11yTextSizeLabel');
    if (label) label.textContent = isLarge ? t('decreaseText') : t('increaseText');
  });

  toggleContrastBtn?.addEventListener('click', () => {
    const isHigh = document.documentElement.classList.toggle('high-contrast');
    a11ySettings.highContrast = isHigh;
    saveAccessibility(a11ySettings);
    toggleContrastBtn.classList.toggle('active', isHigh);
  });
}

export function initAudioButtons() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-listen');
    if (!btn) return;

    // Dedicated listeners handle their own specific formatting where registered,
    // except generic data-speak-target buttons and dynamic chat/alert listen buttons.
    if (
      btn.id === 'listenCropRecBtn' ||
      btn.id === 'listenFertBtn' ||
      btn.id === 'listenDiseaseBtn' ||
      btn.id === 'listenWeatherBtn' ||
      btn.id === 'listenMarketBtn' ||
      btn.id === 'listenSchemeModalBtn' ||
      btn.id === 'listenCalendarBtn'
    ) {
      return;
    }

    if (btn.classList.contains('speaking')) {
      stopSpeaking();
      resetAudioButtonStates();
      return;
    }

    stopSpeaking();
    resetAudioButtonStates();

    let textToSpeak = '';
    const targetId = btn.getAttribute('data-speak-target');
    if (targetId) {
      const targetEl = document.getElementById(targetId);
      if (targetEl) textToSpeak = targetEl.innerText;
    } else {
      const parentCard = btn.closest('.chat-bubble, .alert-card, .advisory-item-card');
      if (parentCard) textToSpeak = parentCard.innerText;
    }

    if (!textToSpeak) return;

    btn.classList.add('speaking');
    btn.innerHTML = `<span>${escapeHtml(t('btnStopListen'))}</span>`;
    speakText(
      textToSpeak,
      currentLang,
      () => btn.classList.add('speaking'),
      () => resetAudioButtonStates()
    );
  });
}

function resetAudioButtonStates() {
  document.querySelectorAll('.btn-listen.speaking').forEach((b) => {
    b.classList.remove('speaking');
    b.innerHTML = `<span>${escapeHtml(t('btnListen'))}</span>`;
  });
}

// ================= NAVIGATION =================
export function initNavigation() {
  const sidebar = document.getElementById('appSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const mobileToggle = document.getElementById('mobileMenuToggle');
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');

  const openMobileSidebar = () => {
    sidebar?.classList.add('open');
    backdrop?.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeMobileSidebar = () => {
    sidebar?.classList.remove('open');
    backdrop?.classList.remove('open');
    document.body.style.overflow = '';
  };

  mobileToggle?.addEventListener('click', openMobileSidebar);
  closeSidebarBtn?.addEventListener('click', closeMobileSidebar);
  backdrop?.addEventListener('click', closeMobileSidebar);

  document.querySelectorAll('[data-nav-view]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const target = btn.getAttribute('data-nav-view');
      if (target) {
        switchView(target);
        closeMobileSidebar();
      }
    });
  });

  document.getElementById('exploreFeaturesBtn')?.addEventListener('click', () => {
    document.getElementById('featuresSection')?.scrollIntoView({ behavior: 'smooth' });
  });

  const sidebarSettingsBtn = document.getElementById('sidebarSettingsBtn');
  const a11yPanel = document.getElementById('a11yDropdownPanel');
  if (sidebarSettingsBtn && a11yPanel) {
    sidebarSettingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      a11yPanel.classList.toggle('open');
      if (window.innerWidth <= 900) closeMobileSidebar();
      announceToScreenReader(t('accessibilityTitle'));
    });
  }

  const brand = document.getElementById('brandHomeBtn');
  if (brand) {
    const goHome = () => {
      switchView(farmer.isLoggedIn ? 'dashboard' : 'landing');
      closeMobileSidebar();
    };
    brand.addEventListener('click', goHome);
    brand.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') goHome();
    });
  }
}

export function switchView(viewName) {
  stopSpeaking();
  resetAudioButtonStates();

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.remove('active');
  });

  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.sidebar-nav-btn[data-nav-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-nav-view') === viewName);
  });

  const viewTitleKeyMap = {
    landing: 'appName',
    dashboard: 'navMyFarm',
    'crop-rec': 'srvCrop',
    fertilizer: 'srvFert',
    disease: 'srvDisease',
    weather: 'srvWeather',
    market: 'srvMarket',
    schemes: 'srvSchemes',
    calendar: 'srvCalendar',
    'ai-assistant': 'navAssistant',
    alerts: 'navAlerts',
    profile: 'navProfile',
    contact: 'navContact',
  };
  const titleKey = viewTitleKeyMap[viewName] || 'navMyFarm';
  const headerTitleEl = document.getElementById('headerPageTitle');
  if (headerTitleEl) {
    headerTitleEl.textContent = t(titleKey);
    headerTitleEl.setAttribute('data-i18n', titleKey);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (viewName === 'dashboard') renderDashboard();
  if (viewName === 'weather') renderWeatherDisplay();
  if (viewName === 'market') renderMarketDisplay();
  if (viewName === 'schemes') renderSchemes();
  if (viewName === 'calendar') renderCalendar();
  if (viewName === 'alerts') renderAlerts();
  if (viewName === 'profile') renderProfileForm();
  if (viewName === 'disease') renderDiseaseHistory();
  if (viewName === 'ai-assistant') renderChatHistory();
  if (viewName === 'contact') refreshAdminStatus();

  announceToScreenReader(`Switched to ${t(titleKey)}`);
}

// ================= FIREBASE AUTH & CLOUD SYNC =================
function initFirebaseAuth() {
  const headerAuthBtn = document.getElementById('headerAuthBtn');
  const profSignInBtn = document.getElementById('profileGoogleSignInBtn');
  const profSignOutBtn = document.getElementById('profileGoogleSignOutBtn');

  const triggerGoogleSignIn = async () => {
    try {
      const user = await signInWithGooglePopup();
      showToast(`Signed in as ${user.displayName || user.email}`);
    } catch (err) {
      console.error('Google Sign-In error:', err);
      showToast('Google sign-in was cancelled or failed. Local profile remains active.', true);
    }
  };

  const triggerSignOut = async () => {
    try {
      await signOutFirebase();
      showToast('Signed out from cloud account.');
    } catch (err) {
      console.error(err);
    }
  };

  headerAuthBtn?.addEventListener('click', () => {
    if (firebaseUser) {
      switchView('profile');
    } else {
      triggerGoogleSignIn();
    }
  });
  profSignInBtn?.addEventListener('click', triggerGoogleSignIn);
  profSignOutBtn?.addEventListener('click', triggerSignOut);

  subscribeAuthState(async (user) => {
    firebaseUser = user;
    updateAuthUi();

    if (user) {
      try {
        const cloudProfile = await loadFarmerProfileFromCloud(user.uid);
        if (cloudProfile) {
          farmer = { ...farmer, ...cloudProfile, isLoggedIn: true };
          saveFarmer(farmer);
          if (cloudProfile.preferredLanguage && translations[cloudProfile.preferredLanguage]) {
            setLanguage(cloudProfile.preferredLanguage);
          }
          populateAllDynamicSelects();
          renderDashboard();
          renderProfileForm();
          refreshLiveWeather(false);
          refreshSchemes(false);
        } else {
          if (!farmer.email && user.email) farmer.email = user.email;
          if (farmer.name === 'Ramesh Reddy' && user.displayName) farmer.name = user.displayName;
          await saveFarmerProfileToCloud(user.uid, farmer);
        }

        const [cloudScans, cloudChats] = await Promise.all([
          loadDiseaseHistoryFromCloud(user.uid),
          loadChatHistoryFromCloud(user.uid),
        ]);
        if (Array.isArray(cloudScans) && cloudScans.length > 0) {
          diseaseHistory = cloudScans.map((s) => ({
            id: s.id,
            cropSelected: s.cropSelected,
            cropIdentified: s.cropIdentified,
            possibleCondition: s.diseaseName,
            severity: s.severity,
            summary: s.summary,
            analyzedAt: s.createdAt?.toDate ? s.createdAt.toDate().toISOString() : new Date().toISOString(),
          }));
          saveDiseaseHistory(diseaseHistory);
          renderDiseaseHistory();
        }
        if (Array.isArray(cloudChats) && cloudChats.length > 0) {
          chatHistory = cloudChats.map((c) => ({
            role: c.role,
            content: c.content,
            timestamp: c.createdAt?.toDate ? c.createdAt.toDate().toISOString() : new Date().toISOString(),
          }));
          saveChatHistory(chatHistory);
          renderChatHistory();
        }
      } catch (err) {
        console.warn('Cloud sync load warning:', err);
      }
    }
  });
}

function updateAuthUi() {
  const headerLabel = document.getElementById('headerAuthLabel');
  const profStatus = document.getElementById('profileAuthStatus');
  const profEmail = document.getElementById('profileAuthEmail');
  const signInBtn = document.getElementById('profileGoogleSignInBtn');
  const signOutBtn = document.getElementById('profileGoogleSignOutBtn');

  if (firebaseUser) {
    if (headerLabel) headerLabel.textContent = t('cloudSynced');
    if (profStatus) profStatus.textContent = `☁️ ${t('cloudSynced')}: ${firebaseUser.displayName || 'Farmer'}`;
    if (profEmail) profEmail.textContent = firebaseUser.email || 'Synced with Firestore';
    signInBtn?.classList.add('hidden');
    signOutBtn?.classList.remove('hidden');
  } else {
    if (headerLabel) headerLabel.textContent = t('signInGoogle');
    if (profStatus) profStatus.textContent = t('localOnlyMode');
    if (profEmail) profEmail.textContent = 'Sign in with Google to save profile, scans & AI chat across devices.';
    signInBtn?.classList.remove('hidden');
    signOutBtn?.classList.add('hidden');
  }
}

// ================= DASHBOARD =================
export function initDashboard() {
  renderDashboard();
}

export function renderDashboard() {
  const greetingEl = document.getElementById('dashGreeting');
  const nameEl = document.getElementById('dashFarmerName');
  const locEl = document.getElementById('dashSummaryLoc');
  const landEl = document.getElementById('dashSummaryLand');
  const cropEl = document.getElementById('dashSummaryCrop');
  const headerName = document.getElementById('headerFarmerName');
  const sidebarName = document.getElementById('sidebarFarmerName');
  const sidebarTag = document.getElementById('sidebarFarmerTag');

  const hour = new Date().getHours();
  let timeGreeting = t('greetingMorning');
  if (hour >= 12 && hour < 17) timeGreeting = t('greetingAfternoon');
  if (hour >= 17) timeGreeting = t('greetingEvening');

  if (greetingEl) greetingEl.textContent = timeGreeting;
  if (nameEl) nameEl.textContent = `${farmer.name} 👋`;
  if (headerName) headerName.textContent = farmer.name;
  if (sidebarName) sidebarName.textContent = farmer.name;
  if (sidebarTag) sidebarTag.textContent = `${farmer.district} • ${farmer.landArea} Ac`;
  if (locEl) locEl.textContent = [farmer.mandal, farmer.district, farmer.state].filter(Boolean).join(', ');
  if (landEl) landEl.textContent = `${farmer.landArea} ${t('acres')}`;
  if (cropEl) cropEl.textContent = farmer.primaryCrop || 'Paddy';

  // AI profile badge
  const aiBadge = document.getElementById('aiProfileBadge');
  if (aiBadge) {
    aiBadge.textContent = `📍 ${farmer.district}, ${farmer.state} • ${farmer.soilType} • ${farmer.primaryCrop} • ${farmer.irrigation}`;
  }

  // Live Weather summary on Dashboard
  const wxMeta = document.getElementById('dashWxMeta');
  const wxTitle = document.getElementById('dashWxTitle');
  const wxDesc = document.getElementById('dashWxDesc');
  if (currentWeatherData && wxTitle && wxDesc && wxMeta) {
    wxMeta.textContent = `${currentWeatherData.temperature}°C • 💧 ${currentWeatherData.rainProbability}%`;
    wxTitle.textContent = `${currentWeatherData.conditionIcon} ${currentWeatherData.condition} — ${currentWeatherData.location}`;
    wxDesc.textContent = currentWeatherData.farmingAdvice?.spraying || currentWeatherData.farmingAdvice?.irrigation || '';
  }

  // Schemes summary on Dashboard
  const schCount = document.getElementById('dashSchemesCount');
  const schTitle = document.getElementById('dashSchemesTitle');
  const schDesc = document.getElementById('dashSchemesDesc');
  if (currentSchemesData.length > 0 && schTitle && schDesc && schCount) {
    const likely = currentSchemesData.filter((s) => s.eligibilityCategory === 'Likely Eligible');
    schCount.textContent = `${likely.length} ${t('eligLikely')}`;
    schTitle.textContent = `${currentSchemesData.length} Verified Schemes (${farmer.state})`;
    schDesc.textContent =
      likely.length > 0
        ? `Top matches: ${likely
            .slice(0, 3)
            .map((s) => s.name)
            .join(', ')}.`
        : 'Review state and central schemes for additional verification steps.';
  }

  // Market + Recent Activity summary
  const mktBadge = document.getElementById('dashMarketBadge');
  const mktTitle = document.getElementById('dashMarketTitle');
  const mktDesc = document.getElementById('dashMarketDesc');
  if (mktBadge && mktTitle && mktDesc) {
    if (currentMarketData) {
      mktBadge.textContent = currentMarketData.isLive ? 'LIVE AGMARKNET' : 'REFERENCE SNAPSHOT';
      const firstRec = currentMarketData.records?.[0];
      mktTitle.textContent = firstRec
        ? `${firstRec.crop}: ₹${firstRec.modalPrice.toLocaleString('en-IN')} / Quintal (${firstRec.market})`
        : 'Mandi Portal Links Ready';
      const recentScan = diseaseHistory[0]
        ? ` Last leaf scan: ${diseaseHistory[0].possibleCondition}.`
        : '';
      mktDesc.textContent = `${currentMarketData.isLive ? 'Live Agmarknet feed connected.' : 'Historical reference shown; check agmarknet.gov.in for today’s live auction rates.'}${recentScan}`;
    }
  }
}

// ================= CROP RECOMMENDATION =================
export function initCropRecommendation() {
  const form = document.getElementById('cropRecForm');
  const resultCard = document.getElementById('cropRecResultCard');
  const loading = document.getElementById('cropRecLoading');
  const listenBtn = document.getElementById('listenCropRecBtn');

  const landInput = document.getElementById('cropRecLand');
  if (landInput) landInput.value = farmer.landArea || '3.5';

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    loading?.classList.remove('hidden');
    resultCard?.classList.add('hidden');

    try {
      const payload = {
        soilType: document.getElementById('cropRecSoil').value,
        season: document.getElementById('cropRecSeason').value,
        waterAvailability: document.getElementById('cropRecWater').value,
        waterPattern: document.getElementById('cropRecWaterPattern').value,
        irrigationFrequency: document.getElementById('cropRecIrrigFreq').value,
        soilMoisture: document.getElementById('cropRecSoilMoisture').value,
        previousCrop: document.getElementById('cropRecPrevCrop').value,
        landArea: document.getElementById('cropRecLand').value,
        district: farmer.district,
        state: farmer.state,
        soilPH: document.getElementById('cropRecPH')?.value,
        soilEC: document.getElementById('cropRecEC')?.value,
        soilN: document.getElementById('cropRecN')?.value,
        soilP: document.getElementById('cropRecP')?.value,
        soilK: document.getElementById('cropRecK')?.value,
        organicCarbon: document.getElementById('cropRecOC')?.value,
      };

      const res = await getCropRecommendation(payload);
      renderCropRecResult(res.data);
      announceToScreenReader(`Recommended Crop: ${res.data.recommendedCrop}`);
    } catch (err) {
      showToast(err.message || t('errorGeneric'), true);
    } finally {
      loading?.classList.add('hidden');
      resultCard?.classList.remove('hidden');
    }
  });

  listenBtn?.addEventListener('click', () => {
    const crop = document.getElementById('recCropName')?.textContent || '';
    const irrig = document.getElementById('recIrrigationAdvice')?.textContent || '';
    const reasons = document.getElementById('recReasonsList')?.innerText || '';
    speakText(`${crop}. ${irrig}. ${reasons}`, currentLang);
  });
}

function renderCropRecResult(data) {
  if (!data) return;
  document.getElementById('recCropName').textContent = data.recommendedCrop || '';
  document.getElementById('recExpectedYield').textContent = `Expected: ${data.expectedYield || ''}`;
  document.getElementById('recVarietiesList').textContent = (data.suitableVarieties || []).join(', ');
  document.getElementById('recDuration').textContent = data.growingDuration || '';
  document.getElementById('recWaterReq').textContent = data.waterRequirement || '';
  document.getElementById('recIrrigationAdvice').textContent = `${data.soilSuitabilityNote || ''} ${data.irrigationAdvice || ''}`.trim();

  const reasonsEl = document.getElementById('recReasonsList');
  if (reasonsEl) {
    reasonsEl.innerHTML = (data.reasons || [])
      .map((r) => `<li><span class="check-icon">✓</span> <span>${escapeHtml(r)}</span></li>`)
      .join('');
  }

  const labWrap = document.getElementById('recLabInsightsWrap');
  const labList = document.getElementById('recLabInsights');
  if (labWrap && labList) {
    if (Array.isArray(data.labInsights) && data.labInsights.length > 0) {
      labWrap.classList.remove('hidden');
      labList.innerHTML = data.labInsights
        .map((i) => `<li><span class="check-icon">•</span> <span>${escapeHtml(i)}</span></li>`)
        .join('');
    } else {
      labWrap.classList.add('hidden');
    }
  }

  const altEl = document.getElementById('recAlternatives');
  if (altEl) {
    altEl.innerHTML = (data.alternatives || [])
      .map((a) => `<li><strong>${escapeHtml(a.crop)}</strong>: ${escapeHtml(a.note)}</li>`)
      .join('');
  }

  const discEl = document.getElementById('recSoilDisclaimer');
  if (discEl && data.soilTestDisclaimer) {
    discEl.textContent = data.soilTestDisclaimer;
  }
}

// ================= FERTILIZER RECOMMENDATION =================
export function initFertilizerRecommendation() {
  const form = document.getElementById('fertilizerForm');
  const listenBtn = document.getElementById('listenFertBtn');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await getFertilizerRecommendation({
        crop: document.getElementById('fertCrop').value,
        growthStage: document.getElementById('fertStage').value,
        soilType: farmer.soilType,
        soilN: document.getElementById('fertN')?.value,
        soilP: document.getElementById('fertP')?.value,
        soilK: document.getElementById('fertK')?.value,
        soilPH: document.getElementById('fertPH')?.value,
      });
      renderFertilizerResult(res.data);
      announceToScreenReader('Fertilizer advisory updated.');
    } catch (err) {
      showToast(err.message || t('errorGeneric'), true);
    }
  });

  listenBtn?.addEventListener('click', () => {
    const card = document.getElementById('fertResultCard');
    if (card) speakText(card.innerText, currentLang);
  });
}

function renderFertilizerResult(data) {
  if (!data) return;
  const shcEl = document.getElementById('fertShcSummary');
  if (shcEl && data.soilHealthStatus) {
    const s = data.soilHealthStatus;
    shcEl.textContent = `Crop: ${data.crop} (${data.growthStage}) • N: ${s.nitrogen} | P: ${s.phosphorus} | K: ${s.potassium} | pH: ${s.ph}`;
  }

  const listEl = document.getElementById('fertNutrientsList');
  if (listEl) {
    listEl.innerHTML = (data.recommendedNutrients || [])
      .map(
        (n) => `
        <div class="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <strong class="text-slate-900">${escapeHtml(n.fertilizer)}</strong>
            <span class="text-xs font-bold bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded">${escapeHtml(n.split)}</span>
          </div>
          <p class="text-sm font-extrabold text-emerald-900 mt-1">${escapeHtml(n.dosage)}</p>
          <p class="text-xs text-slate-700 mt-1">${escapeHtml(n.timing)}</p>
        </div>
      `
      )
      .join('');
  }

  const bulletsEl = document.getElementById('fertBulletsList');
  if (bulletsEl) {
    bulletsEl.innerHTML = (data.advisoryBullets || [])
      .map((b) => `<li><span class="check-icon">✓</span> <span>${escapeHtml(b)}</span></li>`)
      .join('');
  }

  const discEl = document.getElementById('fertDisclaimerText');
  if (discEl && data.disclaimer) discEl.textContent = data.disclaimer;
}

// ================= GEMINI CROP DISEASE DETECTION =================
async function urlToBase64DataUrl(url) {
  if (url.startsWith('data:image/')) return url;
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function initDiseaseDetection() {
  const fileInput = document.getElementById('diseaseFileInput');
  const cameraInput = document.getElementById('diseaseCameraInput');
  const btnCamera = document.getElementById('btnTriggerCamera');
  const btnUpload = document.getElementById('btnTriggerUpload');
  const btnSample = document.getElementById('btnTriggerSample');
  const previewBox = document.getElementById('diseasePreviewBox');
  const previewImg = document.getElementById('diseasePreviewImg');
  const fileNameEl = document.getElementById('diseaseFileName');
  const btnRemove = document.getElementById('btnRemovePhoto');
  const btnCheck = document.getElementById('btnRunDiseaseCheck');
  const loading = document.getElementById('diseaseLoading');
  const resultCard = document.getElementById('diseaseResultCard');
  const errBanner = document.getElementById('diseaseErrorBanner');
  const listenBtn = document.getElementById('listenDiseaseBtn');

  function setPhoto(url, name) {
    uploadedDiseasePhoto = url;
    if (previewImg) previewImg.src = url;
    if (fileNameEl) fileNameEl.textContent = name;
    previewBox?.classList.remove('hidden');
    if (btnCheck) btnCheck.disabled = false;
    resultCard?.classList.add('hidden');
    errBanner?.classList.add('hidden');
  }

  function clearPhoto() {
    uploadedDiseasePhoto = null;
    previewBox?.classList.add('hidden');
    if (btnCheck) btnCheck.disabled = true;
    resultCard?.classList.add('hidden');
    errBanner?.classList.add('hidden');
    if (fileInput) fileInput.value = '';
    if (cameraInput) cameraInput.value = '';
  }

  function handleFileSelected(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Please select a JPEG, PNG, or WebP leaf image.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => setPhoto(ev.target.result, file.name);
    reader.readAsDataURL(file);
  }

  btnCamera?.addEventListener('click', () => cameraInput?.click());
  btnUpload?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', handleFileSelected);
  cameraInput?.addEventListener('change', handleFileSelected);

  btnSample?.addEventListener('click', async () => {
    try {
      const dataUrl = await urlToBase64DataUrl(samplePhotoUrl);
      setPhoto(dataUrl, 'sample_leaf_image.jpg');
    } catch {
      setPhoto(samplePhotoUrl, 'sample_leaf_image.jpg');
    }
  });

  btnRemove?.addEventListener('click', clearPhoto);

  btnCheck?.addEventListener('click', async () => {
    if (!uploadedDiseasePhoto) return;
    loading?.classList.remove('hidden');
    resultCard?.classList.add('hidden');
    errBanner?.classList.add('hidden');

    try {
      const base64Image = await urlToBase64DataUrl(uploadedDiseasePhoto);
      const cropType = document.getElementById('diseaseCropSelect')?.value?.trim() || '';
      const notes = document.getElementById('diseaseNotesInput')?.value?.trim() || '';

      const res = await detectDisease({
        image: base64Image,
        cropType,
        notes,
        language: currentLang,
      });
      const d = res.data;

      renderDiseaseResult(d);
      resultCard?.classList.remove('hidden');

      const record = {
        id: `scan_${Date.now()}`,
        cropSelected: cropType || d.cropIdentified || 'Unspecified',
        cropIdentified: d.cropIdentified,
        possibleCondition: d.possibleCondition,
        severity: d.severity,
        summary: (d.symptoms || []).slice(0, 2).join(' '),
        analyzedAt: d.analyzedAt || new Date().toISOString(),
      };
      diseaseHistory = [record, ...diseaseHistory].slice(0, 20);
      saveDiseaseHistory(diseaseHistory);
      renderDiseaseHistory();
      renderDashboard();

      if (firebaseUser) {
        saveDiseaseScanToCloud(firebaseUser.uid, { ...record, language: currentLang }).catch((e) =>
          console.warn('Firestore scan save warning:', e)
        );
      }

      announceToScreenReader(`Analysis complete: ${d.possibleCondition}`);
    } catch (err) {
      if (errBanner) {
        errBanner.textContent = err.message || 'Unable to analyze leaf image right now.';
        errBanner.classList.remove('hidden');
      }
      showToast(err.message || 'Disease analysis failed.', true);
    } finally {
      loading?.classList.add('hidden');
    }
  });

  listenBtn?.addEventListener('click', () => {
    const card = document.getElementById('diseaseResultCard');
    if (card) speakText(card.innerText, currentLang);
  });

  renderDiseaseHistory();
}

function renderDiseaseResult(d) {
  document.getElementById('diseaseCategoryBadge').textContent = d.conditionCategory || 'Diagnosis';
  document.getElementById('diseaseResultName').textContent = d.possibleCondition || '';
  document.getElementById('diseaseCropIdentified').textContent = d.cropIdentified || '';
  document.getElementById('diseaseConfidenceText').textContent = d.confidenceAssessment || '';
  document.getElementById('diseaseSeverityText').textContent = d.severity || '';

  const qBox = document.getElementById('diseaseQualityBox');
  const qNote = document.getElementById('diseaseImgQualityNote');
  if (qNote) qNote.textContent = d.imageQualityNote || '';
  if (qBox) {
    qBox.className = d.imageQualitySufficient
      ? 'p-3 rounded-xl mb-4 text-xs border bg-emerald-50 border-emerald-200 text-emerald-950'
      : 'p-3 rounded-xl mb-4 text-xs border bg-red-50 border-red-200 text-red-900';
  }

  const fillList = (id, items) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = (items || []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  };

  fillList('diseaseSymptomsList', d.symptoms);
  fillList('diseaseCausesList', d.possibleCauses);
  document.getElementById('diseaseNutrientNote').textContent = d.nutrientDeficiencyNotes || '';
  fillList('diseaseManagementList', d.managementPractices);
  fillList('diseasePreventionList', d.preventiveMeasures);
  fillList('diseaseNextStepsList', d.suggestedNextSteps);
  document.getElementById('diseaseExpertText').textContent = d.whenToContactExpert || '';
  document.getElementById('diseaseDisclaimerText').textContent = d.preliminaryDisclaimer || '';
}

function renderDiseaseHistory() {
  const el = document.getElementById('diseaseHistoryList');
  if (!el) return;
  if (!diseaseHistory || diseaseHistory.length === 0) {
    el.innerHTML = `<p class="text-slate-500 text-sm">${escapeHtml(t('diseaseNoHistory'))}</p>`;
    return;
  }
  el.innerHTML = diseaseHistory
    .slice(0, 8)
    .map(
      (item) => `
      <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between flex-wrap gap-2">
        <div>
          <strong class="text-slate-900">${escapeHtml(item.possibleCondition)}</strong>
          <span class="text-xs text-slate-600 block">${escapeHtml(item.cropIdentified || item.cropSelected)} • Severity: ${escapeHtml(item.severity)}</span>
          <p class="text-xs text-slate-700 mt-0.5">${escapeHtml(item.summary || '')}</p>
        </div>
        <span class="text-xs text-slate-500">${escapeHtml(formatDateTime(item.analyzedAt))}</span>
      </div>
    `
    )
    .join('');
}

// ================= LIVE WEATHER =================
export function initWeather() {
  document.getElementById('refreshWeatherBtn')?.addEventListener('click', () => {
    refreshLiveWeather(true);
  });

  document.getElementById('listenWeatherBtn')?.addEventListener('click', () => {
    if (!currentWeatherData) return;
    const wx = currentWeatherData;
    const speech = `${wx.location}. ${wx.temperature} degrees, ${wx.condition}. Rain probability ${wx.rainProbability} percent. ${wx.farmingAdvice.irrigation} ${wx.farmingAdvice.spraying}`;
    speakText(speech, currentLang);
  });
}

async function refreshLiveWeather(forceRefresh = false) {
  const banner = document.getElementById('weatherStatusBanner');
  try {
    const res = await getWeather({
      village: farmer.village,
      mandal: farmer.mandal,
      district: farmer.district,
      state: farmer.state,
      refresh: forceRefresh,
    });
    currentWeatherData = res.data;
    if (banner) {
      if (currentWeatherData.isStale) {
        banner.textContent = 'Upstream weather API could not be reached; showing cached forecast.';
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    }
    renderWeatherDisplay();
    renderDashboard();
    if (forceRefresh) showToast('Live weather updated.');
  } catch (err) {
    if (banner) {
      banner.textContent = err.message || 'Unable to fetch live weather right now.';
      banner.classList.remove('hidden');
    }
  }
}

function renderWeatherDisplay() {
  if (!currentWeatherData) return;
  const wx = currentWeatherData;
  document.getElementById('weatherLocationText').textContent = `📍 ${wx.location}`;
  document.getElementById('weatherTempMain').textContent = `${wx.temperature}°C`;
  document.getElementById('weatherConditionText').textContent = `${wx.conditionIcon} ${wx.condition} (${wx.tempMin}° / ${wx.tempMax}°C)`;
  document.getElementById('weatherMetaLine').textContent = `${t('weatherSourceLabel')}: ${wx.source} • ${t('weatherUpdatedLabel')}: ${formatDateTime(wx.fetchedAt)}`;
  document.getElementById('weatherRainProb').textContent = `${wx.rainProbability}% (${wx.rainfallMm} mm)`;
  document.getElementById('weatherHumidity').textContent = `${wx.humidity}%`;
  document.getElementById('weatherWind').textContent = `${wx.windSpeed} km/h`;

  document.getElementById('wxAdviceIrrigation').textContent = wx.farmingAdvice?.irrigation || '';
  document.getElementById('wxAdviceSpraying').textContent = wx.farmingAdvice?.spraying || '';
  document.getElementById('wxAdviceFertilizer').textContent = wx.farmingAdvice?.fertilizer || '';
  document.getElementById('wxAdviceHarvest').textContent = wx.farmingAdvice?.harvest || '';

  const alertsSec = document.getElementById('weatherAlertsSection');
  const alertsList = document.getElementById('weatherAlertsList');
  if (alertsSec && alertsList) {
    if (wx.generatedAlerts && wx.generatedAlerts.length > 0) {
      alertsSec.classList.remove('hidden');
      alertsList.innerHTML = wx.generatedAlerts
        .map(
          (a) => `
          <div class="p-4 rounded-xl border ${a.severity === 'danger' ? 'bg-red-50 border-red-300' : 'bg-amber-50 border-amber-300'}">
            <strong class="block text-slate-900">${escapeHtml(a.title)}</strong>
            <p class="text-sm text-slate-700 mt-1">${escapeHtml(a.description)}</p>
            <p class="text-xs font-bold text-emerald-900 mt-1">Action: ${escapeHtml(a.actionTip)}</p>
          </div>
        `
        )
        .join('');
    } else {
      alertsSec.classList.add('hidden');
    }
  }

  const forecastEl = document.getElementById('weatherForecastContainer');
  if (forecastEl) {
    forecastEl.innerHTML = (wx.forecast || [])
      .map(
        (f) => `
        <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
          <p class="text-xs font-bold text-slate-500 uppercase">${escapeHtml(f.day)}</p>
          <div class="text-2xl my-1">${escapeHtml(f.icon)}</div>
          <p class="text-sm font-extrabold text-slate-900">${f.tempMax}° / ${f.tempMin}°C</p>
          <p class="text-xs text-blue-700 font-bold">💧 ${f.rainProb}% (${f.rainMm} mm)</p>
        </div>
      `
      )
      .join('');
  }
}

// ================= MANDI MARKET PRICES =================
export function initMarketPrices() {
  const chips = document.querySelectorAll('.crop-chip-btn');
  const filterForm = document.getElementById('marketFilterForm');
  const listenBtn = document.getElementById('listenMarketBtn');

  const stateInput = document.getElementById('marketStateInput');
  if (stateInput && farmer.state) stateInput.value = farmer.state;

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      chips.forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      currentSelectedCrop = chip.getAttribute('data-crop-filter') || 'Paddy';
      const cropIn = document.getElementById('marketCropInput');
      if (cropIn) cropIn.value = currentSelectedCrop;
      refreshMarketPrices();
    });
  });

  filterForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const typedCrop = document.getElementById('marketCropInput')?.value?.trim();
    if (typedCrop) currentSelectedCrop = typedCrop;
    refreshMarketPrices();
  });

  listenBtn?.addEventListener('click', () => {
    const crop = document.getElementById('marketCropSelectedTitle')?.textContent || '';
    const price = document.getElementById('marketPriceBig')?.textContent || '';
    const loc = document.getElementById('marketLocationText')?.textContent || '';
    const status = currentMarketData?.isLive ? 'Live Agmarknet quote.' : 'Historical reference snapshot.';
    speakText(`${crop}. ${price}. ${loc}. ${status}`, currentLang);
  });
}

async function refreshMarketPrices() {
  try {
    const crop = document.getElementById('marketCropInput')?.value?.trim() || currentSelectedCrop;
    const state = document.getElementById('marketStateInput')?.value?.trim() || 'all';
    const district = document.getElementById('marketDistrictInput')?.value?.trim() || 'all';
    const market = document.getElementById('marketYardInput')?.value?.trim() || 'all';

    currentMarketData = await getMarketPrices({ crop, state, district, market });
    renderMarketDisplay();
    renderDashboard();
  } catch (err) {
    showToast(err.message || 'Failed to load mandi data.', true);
  }
}

export function renderMarketDisplay() {
  if (!currentMarketData) return;
  const d = currentMarketData;

  const banner = document.getElementById('marketStatusBanner');
  const pill = document.getElementById('marketLiveStatusPill');
  const notice = document.getElementById('marketStatusNotice');
  const fetchedText = document.getElementById('marketFetchedAtText');
  const linksEl = document.getElementById('marketOfficialLinks');

  if (banner && pill) {
    if (d.isLive) {
      banner.className = 'p-4 rounded-xl border mb-5 text-sm bg-emerald-50 border-emerald-300';
      pill.className = 'text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-700 text-white';
      pill.textContent = t('marketLiveBadge');
    } else {
      banner.className = 'p-4 rounded-xl border mb-5 text-sm bg-amber-50 border-amber-300';
      pill.className = 'text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-amber-700 text-white';
      pill.textContent = t('marketHistoricalBadge');
    }
  }
  if (notice) notice.textContent = d.statusNotice || '';
  if (fetchedText) fetchedText.textContent = formatDateTime(d.fetchedAt);
  if (linksEl) {
    linksEl.innerHTML =
      `<strong>${escapeHtml(t('officialMarketLinksLabel'))}</strong> ` +
      (d.officialLinks || [])
        .map(
          (l) =>
            `<a href="${safeUrl(l.url)}" target="_blank" rel="noopener noreferrer" class="underline font-bold text-emerald-900">${escapeHtml(l.label)} ↗</a>`
        )
        .join(' • ');
  }

  const first = d.records?.[0];
  const titleEl = document.getElementById('marketCropSelectedTitle');
  const locEl = document.getElementById('marketLocationText');
  const priceEl = document.getElementById('marketPriceBig');
  const rangeEl = document.getElementById('marketMinMaxRange');

  if (first) {
    if (titleEl) titleEl.textContent = `${first.crop} (${first.variety})`;
    if (locEl) locEl.textContent = `${first.market}, ${first.district}, ${first.state} • ${first.marketDate}`;
    if (priceEl) priceEl.textContent = `₹${Number(first.modalPrice || 0).toLocaleString('en-IN')}`;
    if (rangeEl) {
      rangeEl.textContent = `Min ₹${Number(first.minPrice || 0).toLocaleString('en-IN')} – Max ₹${Number(first.maxPrice || 0).toLocaleString('en-IN')} (${first.unit})`;
    }
  } else {
    if (titleEl) titleEl.textContent = 'No matching mandi records';
    if (locEl) locEl.textContent = 'Try clearing district/market filters or visit Agmarknet directly.';
    if (priceEl) priceEl.textContent = '--';
    if (rangeEl) rangeEl.textContent = '';
  }

  const listEl = document.getElementById('marketRecordsList');
  if (listEl) {
    listEl.innerHTML = (d.records || [])
      .map(
        (r) => `
        <div class="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between flex-wrap gap-3">
          <div>
            <strong class="text-slate-900">${escapeHtml(r.crop)} — ${escapeHtml(r.variety)}</strong>
            <p class="text-xs text-slate-600">${escapeHtml(r.market)}, ${escapeHtml(r.district)}, ${escapeHtml(r.state)} • ${escapeHtml(r.marketDate)}</p>
            <span class="text-xs text-slate-500">${escapeHtml(r.dataSource)}</span>
          </div>
          <div class="text-right">
            <strong class="text-lg text-emerald-900">₹${Number(r.modalPrice || 0).toLocaleString('en-IN')} / qtl</strong>
            <p class="text-xs text-slate-600">Min ₹${Number(r.minPrice || 0).toLocaleString('en-IN')} • Max ₹${Number(r.maxPrice || 0).toLocaleString('en-IN')}</p>
          </div>
        </div>
      `
      )
      .join('');
  }
}

// ================= GOVERNMENT SCHEMES =================
export function initGovernmentSchemes() {
  document.getElementById('btnSyncSchemes')?.addEventListener('click', () => refreshSchemes(true));
  document.getElementById('schemeEligFilter')?.addEventListener('change', renderSchemes);
  document.getElementById('schemeLevelFilter')?.addEventListener('change', renderSchemes);

  document.getElementById('closeSchemeModalBtn')?.addEventListener('click', closeSchemeModal);
  document.getElementById('closeSchemeFooterBtn')?.addEventListener('click', closeSchemeModal);
  document.getElementById('modalCheckEligBtn')?.addEventListener('click', () => {
    const box = document.getElementById('modalEligSummaryBox');
    if (box) {
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      box.classList.add('ring-2', 'ring-emerald-600');
      setTimeout(() => box.classList.remove('ring-2', 'ring-emerald-600'), 1500);
    }
  });

  document.getElementById('listenSchemeModalBtn')?.addEventListener('click', () => {
    if (!selectedScheme) return;
    speakText(
      `${selectedScheme.name}. Status: ${selectedScheme.eligibilityCategory}. Benefit: ${selectedScheme.financialAssistance}. How to apply: ${selectedScheme.applicationProcedure}`,
      currentLang
    );
  });
}

async function refreshSchemes(manualSync = false) {
  try {
    const res = manualSync
      ? await syncSchemes(farmer.state || 'Telangana')
      : await getMatchedSchemes(farmer);
    // Re-evaluate against full farmer profile after sync
    if (manualSync) {
      const matched = await getMatchedSchemes(farmer);
      currentSchemesData = matched.schemes || [];
      currentSchemesSyncMeta = matched.syncMeta || null;
      showToast('Government schemes verified against official portals.');
    } else {
      currentSchemesData = res.schemes || [];
      currentSchemesSyncMeta = res.syncMeta || null;
    }
    renderSchemes();
    renderDashboard();
    if (manualSync) refreshNotifications();
  } catch (err) {
    showToast(err.message || 'Failed to sync government schemes.', true);
  }
}

export function renderSchemes() {
  const container = document.getElementById('schemesCardsContainer');
  const metaText = document.getElementById('schemeSyncMetaText');
  const staleBanner = document.getElementById('schemeStaleBanner');
  const countBadge = document.getElementById('schemeCountBadge');
  if (!container) return;

  if (metaText && currentSchemesSyncMeta) {
    const m = currentSchemesSyncMeta;
    metaText.textContent = m.lastSuccessfulAt
      ? `Last verified ${formatDateTime(m.lastSuccessfulAt)} (Periodic sync every ${m.syncFrequencyHours}h)`
      : `Awaiting initial portal check (Periodic sync every ${m.syncFrequencyHours}h)`;
  }

  if (staleBanner && currentSchemesSyncMeta) {
    if (currentSchemesSyncMeta.staleWarning) {
      staleBanner.textContent = `⚠ Live scheme portal verification failed (${currentSchemesSyncMeta.lastError || 'network unreachable'}). Verify deadlines on official portals before applying.`;
      staleBanner.classList.remove('hidden');
    } else {
      staleBanner.classList.add('hidden');
    }
  }

  const eligFilter = document.getElementById('schemeEligFilter')?.value || 'all';
  const levelFilter = document.getElementById('schemeLevelFilter')?.value || 'all';

  const filtered = currentSchemesData.filter((s) => {
    if (eligFilter !== 'all' && s.eligibilityCategory !== eligFilter) return false;
    if (levelFilter !== 'all' && s.level !== levelFilter) return false;
    return true;
  });

  if (countBadge) {
    countBadge.textContent = `${filtered.length} / ${currentSchemesData.length} Schemes`;
  }

  container.innerHTML = filtered
    .map((s) => {
      const badgeCls =
        s.eligibilityCategory === 'Likely Eligible'
          ? 'likely'
          : s.eligibilityCategory === 'Additional Verification Required'
            ? 'verify'
            : 'not-eligible';
      const badgeText =
        s.eligibilityCategory === 'Likely Eligible'
          ? t('eligLikely')
          : s.eligibilityCategory === 'Additional Verification Required'
            ? t('eligVerify')
            : t('eligNotEligible');

      const trackLinkHtml = s.trackingUrl
        ? `<a href="${safeUrl(s.trackingUrl)}" target="_blank" rel="noopener noreferrer" class="btn-secondary text-xs py-2 px-3 min-h-[38px]">${escapeHtml(t('btnTrackApp'))}</a>`
        : '';

      return `
        <div class="quick-card">
          <div>
            <div class="flex items-center justify-between flex-wrap gap-1.5 mb-2">
              <span class="elig-badge ${badgeCls}">${escapeHtml(badgeText)}</span>
              <span class="text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">${escapeHtml(s.level)} • ${escapeHtml(s.category)}</span>
            </div>
            <h3 class="quick-card-title text-lg mb-1">${escapeHtml(s.name)}</h3>
            <p class="text-xs text-slate-500 mb-2">${escapeHtml(s.department)}</p>
            <p class="text-xs font-bold text-emerald-900 mb-2">${escapeHtml(s.maxBenefitAmount)}</p>
            <p class="quick-card-desc mb-3 text-xs">${escapeHtml(s.description)}</p>
            <p class="text-xs font-semibold text-slate-600 mb-3">Status: ${escapeHtml(s.applicationStatus)}</p>
          </div>
          <div class="flex flex-col gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <button type="button" class="btn-secondary text-xs py-2 px-3 min-h-[38px] flex-1 open-scheme-btn" data-scheme-id="${escapeHtml(s.id)}">
                ${escapeHtml(t('btnViewScheme'))}
              </button>
              <a href="${safeUrl(s.officialWebsite)}" target="_blank" rel="noopener noreferrer" class="btn-primary text-xs py-2 px-3 min-h-[38px] flex-1">
                ${escapeHtml(t('btnApplyOfficial'))}
              </a>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <a href="${safeUrl(s.guidelinesUrl)}" target="_blank" rel="noopener noreferrer" class="btn-secondary text-xs py-1.5 px-2.5 min-h-[34px]">
                ${escapeHtml(t('btnDownloadGuidelines'))}
              </a>
              ${trackLinkHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.open-scheme-btn').forEach((btn) => {
    btn.addEventListener('click', () => openSchemeModal(btn.getAttribute('data-scheme-id')));
  });
}

function openSchemeModal(id) {
  selectedScheme = currentSchemesData.find((s) => s.id === id);
  if (!selectedScheme) return;
  const s = selectedScheme;

  document.getElementById('modalSchemeTitle').textContent = s.name;
  const matchBadge = document.getElementById('modalSchemeMatch');
  if (matchBadge) {
    const cls =
      s.eligibilityCategory === 'Likely Eligible'
        ? 'likely'
        : s.eligibilityCategory === 'Additional Verification Required'
          ? 'verify'
          : 'not-eligible';
    matchBadge.className = `elig-badge ${cls}`;
    matchBadge.textContent = s.eligibilityCategory;
  }
  document.getElementById('modalSchemeLevel').textContent = `${s.level} Government • ${s.category}`;

  const eligBox = document.getElementById('modalEligSummaryBox');
  if (eligBox) {
    const reasons = [...(s.matchReasons || []), ...(s.verificationReasons || [])];
    eligBox.className =
      s.eligibilityCategory === 'Likely Eligible'
        ? 'p-3 rounded-xl border text-xs bg-emerald-50 border-emerald-200 text-emerald-950'
        : 'p-3 rounded-xl border text-xs bg-amber-50 border-amber-200 text-amber-950';
    eligBox.innerHTML =
      `<strong>${escapeHtml(s.eligibilityCategory)}:</strong>` +
      (reasons.length
        ? `<ul class="list-disc pl-4 mt-1 space-y-0.5">${reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>`
        : ' Review criteria below.');
  }

  document.getElementById('modalSchemeDept').textContent = s.department;
  document.getElementById('modalSchemeStatus').textContent = s.applicationStatus;
  document.getElementById('modalSchemeMaxBenefit').textContent = s.maxBenefitAmount;
  document.getElementById('modalSchemeChannel').textContent = s.applicationChannel;
  document.getElementById('modalSchemeStart').textContent = s.applicationStartDate;
  document.getElementById('modalSchemeDeadline').textContent = s.applicationDeadline;
  document.getElementById('modalSchemeDesc').textContent = s.description;
  document.getElementById('modalSchemePurpose').textContent = s.purpose;
  document.getElementById('modalSchemeBenefits').textContent = s.financialAssistance;
  document.getElementById('modalSchemeEligibility').textContent = s.eligibilityConditions;
  document.getElementById('modalSchemeCategories').textContent = (s.eligibleCategories || []).join(', ');
  document.getElementById('modalSchemeLand').textContent = s.landholdingRequirement;
  document.getElementById('modalSchemeCrops').textContent = (s.applicableCrops || []).join(', ');

  const docsEl = document.getElementById('modalSchemeDocs');
  if (docsEl) {
    docsEl.innerHTML = (s.requiredDocuments || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('');
  }
  document.getElementById('modalSchemeApply').textContent = s.applicationProcedure;
  document.getElementById('modalSchemeHelpline').textContent = s.helpline;
  document.getElementById('modalSchemeVerified').textContent = `${s.verifiedAt?.slice(0, 10) || s.lastVerifiedDate} • ${s.source}`;

  document.getElementById('modalSchemeLink').href = safeUrl(s.officialWebsite);
  document.getElementById('modalSchemeGuidelinesLink').href = safeUrl(s.guidelinesUrl);

  const trackBtn = document.getElementById('modalSchemeTrackLink');
  if (trackBtn) {
    if (s.trackingUrl) {
      trackBtn.href = safeUrl(s.trackingUrl);
      trackBtn.classList.remove('hidden');
    } else {
      trackBtn.classList.add('hidden');
    }
  }

  document.getElementById('schemeDetailModal')?.classList.add('active');
  announceToScreenReader(`Viewing details for ${s.name}`);
}

function closeSchemeModal() {
  document.getElementById('schemeDetailModal')?.classList.remove('active');
}

// ================= FARMING CALENDAR =================
export function initCalendar() {
  renderCalendar();
  document.getElementById('listenCalendarBtn')?.addEventListener('click', () => {
    speakText(`${t('calSpotlightTitle')}. ${t('calSpotlightDesc')}`, currentLang);
  });
}

export function renderCalendar() {
  const container = document.getElementById('calendarTimelineList');
  if (!container) return;

  container.innerHTML = mockCalendarEvents
    .map((evt) => {
      let badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
      let badgeText = t('statusUpcoming');
      if (evt.status === 'completed') {
        badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
        badgeText = `✓ ${t('statusCompleted')}`;
      } else if (evt.status === 'important') {
        badgeClass = 'bg-amber-100 text-amber-900 border-amber-300 font-bold';
        badgeText = `★ ${t('statusImportant')}`;
      }

      return `
        <div class="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs flex items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 mb-1.5">
              <span class="text-xs font-bold text-slate-500">${escapeHtml(evt.date)}</span>
              <span class="text-xs px-2.5 py-0.5 rounded-full border ${badgeClass}">${escapeHtml(badgeText)}</span>
            </div>
            <h4 class="text-base font-bold text-slate-900 mb-1">${escapeHtml(evt.title)}</h4>
            <p class="text-sm text-slate-600">${escapeHtml(evt.desc)}</p>
          </div>
        </div>
      `;
    })
    .join('');
}

// ================= CENTRALIZED ALERTS =================
export function initAlerts() {
  document.getElementById('refreshAlertsBtn')?.addEventListener('click', refreshNotifications);
  document.getElementById('markAllAlertsBtn')?.addEventListener('click', () => {
    currentNotifications.forEach((n) => readAlertIds.add(n.id));
    saveReadAlertIds(Array.from(readAlertIds));
    renderAlerts();
  });

  const bindPref = (id, field) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.checked = farmer[field] !== false;
    el.addEventListener('change', () => {
      farmer[field] = el.checked;
      saveFarmer(farmer);
      if (firebaseUser) saveFarmerProfileToCloud(firebaseUser.uid, farmer).catch(() => {});
      renderAlerts();
    });
  };
  bindPref('prefNotifyWeather', 'notifyWeather');
  bindPref('prefNotifySchemes', 'notifySchemes');
  bindPref('prefNotifyMarket', 'notifyMarket');
  bindPref('prefNotifyDisease', 'notifyDisease');
}

async function refreshNotifications() {
  try {
    const res = await getNotifications({
      village: farmer.village,
      mandal: farmer.mandal,
      district: farmer.district,
      state: farmer.state,
    });
    currentNotifications = res.notifications || [];
    currentNotifSyncStatus = res.syncStatus || null;
    renderAlerts();
  } catch (err) {
    console.warn('Notifications fetch warning:', err);
  }
}

export function renderAlerts() {
  const container = document.getElementById('alertsListContainer');
  const syncEl = document.getElementById('alertsSyncMeta');
  if (syncEl && currentNotifSyncStatus) {
    const s = currentNotifSyncStatus;
    syncEl.textContent = `Weather synced: ${formatDateTime(s.weatherLastSyncedAt)} | Schemes verified: ${formatDateTime(s.schemeLastSyncedAt)} (Auto-sync every ${s.schemeSyncFrequencyHours}h)`;
  }

  const visible = currentNotifications.filter((n) => {
    if (n.category === 'weather' && farmer.notifyWeather === false) return false;
    if (n.category === 'scheme' && farmer.notifySchemes === false) return false;
    if (n.category === 'market' && farmer.notifyMarket === false) return false;
    if (n.category === 'disease' && farmer.notifyDisease === false) return false;
    return true;
  });

  const unreadCount = visible.filter((n) => !readAlertIds.has(n.id)).length;
  ['sidebarAlertsBadge', 'headerAlertsBadge'].forEach((id) => {
    const badge = document.getElementById(id);
    if (!badge) return;
    if (unreadCount > 0) {
      badge.textContent = String(unreadCount);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  });

  if (!container) return;
  if (visible.length === 0) {
    container.innerHTML = '<div class="p-6 bg-white border border-slate-200 rounded-xl text-sm text-slate-600">No active alerts matching your notification preferences.</div>';
    return;
  }

  container.innerHTML = visible
    .map((n) => {
      const isRead = readAlertIds.has(n.id);
      const icon =
        n.category === 'weather' ? '🌦️' : n.category === 'scheme' ? '🏛️' : n.category === 'market' ? '💰' : '🌱';

      return `
        <article class="alert-card ${!isRead ? 'unread' : ''}" data-id="${escapeHtml(n.id)}">
          <div class="alert-card-top-row">
            <div class="alert-category-badge">
              <span aria-hidden="true">${icon}</span>
              <span>${escapeHtml((n.category || 'advisory').toUpperCase())}</span>
            </div>
            <span class="alert-timestamp">${escapeHtml(formatDateTime(n.createdAt))} • ${escapeHtml(n.source || '')}</span>
          </div>
          <h3 class="alert-card-title">${escapeHtml(n.title)}</h3>
          <p class="alert-card-desc">${escapeHtml(n.description)}</p>
          <div class="alert-card-footer flex-wrap gap-2">
            <button type="button" class="btn-listen"><span>${escapeHtml(t('btnListen'))}</span></button>
            <div class="flex items-center gap-2">
              ${!isRead ? `<span class="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">${escapeHtml(t('alertNewBadge'))}</span>` : ''}
              <button type="button" class="btn-secondary text-xs py-1.5 px-3 min-h-[36px] toggle-alert-read-btn" data-alert-id="${escapeHtml(n.id)}">
                ${escapeHtml(isRead ? t('btnMarkUnread') : t('btnMarkRead'))}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('.toggle-alert-read-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-alert-id');
      if (!id) return;
      if (readAlertIds.has(id)) readAlertIds.delete(id);
      else readAlertIds.add(id);
      saveReadAlertIds(Array.from(readAlertIds));
      renderAlerts();
    });
  });
}

// ================= PROFILE =================
export function initProfile() {
  const form = document.getElementById('editProfileForm');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    farmer.name = document.getElementById('profName').value.trim() || farmer.name;
    farmer.farmerCategory = document.getElementById('profCategory').value;
    farmer.mobile = document.getElementById('profMobile').value.trim();
    farmer.email = document.getElementById('profEmail').value.trim();
    farmer.state = document.getElementById('profState').value.trim() || 'Telangana';
    farmer.district = document.getElementById('profDistrict').value.trim() || 'Karimnagar';
    farmer.mandal = document.getElementById('profMandal').value.trim();
    farmer.village = document.getElementById('profVillage').value.trim();
    farmer.landArea = document.getElementById('profLand').value || '3.5';
    farmer.soilType = document.getElementById('profSoil').value;
    farmer.primaryCrop = document.getElementById('profCrop').value.trim();
    farmer.irrigation = document.getElementById('profIrrig').value;
    farmer.waterPattern = document.getElementById('profWaterPattern').value;
    farmer.activities = document.getElementById('profActivities').value.trim();
    farmer.preferredLanguage = currentLang;

    saveFarmer(farmer);
    populateAllDynamicSelects();
    renderDashboard();

    if (firebaseUser) {
      try {
        await saveFarmerProfileToCloud(firebaseUser.uid, farmer);
      } catch (err) {
        console.warn('Cloud profile save warning:', err);
      }
    }

    refreshLiveWeather(false);
    refreshSchemes(false);
    refreshNotifications();

    const msg = document.getElementById('profileSaveMsg');
    if (msg) {
      msg.classList.remove('hidden');
      setTimeout(() => msg.classList.add('hidden'), 3500);
    }
    announceToScreenReader('Profile updated successfully');
  });
}

export function renderProfileForm() {
  if (!farmer) return;
  document.getElementById('profName').value = farmer.name || '';
  document.getElementById('profCategory').value = farmer.farmerCategory || FARMER_CATEGORY_OPTIONS[0];
  document.getElementById('profMobile').value = farmer.mobile || '';
  document.getElementById('profEmail').value = farmer.email || '';
  document.getElementById('profState').value = farmer.state || 'Telangana';
  document.getElementById('profDistrict').value = farmer.district || 'Karimnagar';
  document.getElementById('profMandal').value = farmer.mandal || '';
  document.getElementById('profVillage').value = farmer.village || '';
  document.getElementById('profLand').value = farmer.landArea || '';
  document.getElementById('profSoil').value = farmer.soilType || SOIL_TYPE_OPTIONS[0];
  document.getElementById('profCrop').value = farmer.primaryCrop || '';
  document.getElementById('profIrrig').value = farmer.irrigation || WATER_SOURCE_OPTIONS[0];
  document.getElementById('profWaterPattern').value = farmer.waterPattern || WATER_PATTERN_OPTIONS[0];
  document.getElementById('profActivities').value = farmer.activities || 'Crop Cultivation';
}

// ================= GEMINI AI ASSISTANT =================
export function initVoiceAssistant() {
  const mainVoiceBtn = document.getElementById('mainVoiceAskBtn');
  const mainMicBtn = document.getElementById('mainChatMicBtn');
  const chatVoiceBtn = document.getElementById('chatVoiceBtn');
  const listeningBanner = document.getElementById('aiListeningBanner');
  const mainForm = document.getElementById('mainChatForm');
  const mainInput = document.getElementById('aiMainInput');
  const focusBtn = document.getElementById('focusAiInputBtn');

  const floatingTrigger = document.getElementById('floatingChatTrigger');
  const chatPanel = document.getElementById('chatPanel');
  const closeChat = document.getElementById('closeChatBtn');
  const miniForm = document.getElementById('chatInputForm');
  const miniInput = document.getElementById('chatMessageInput');

  focusBtn?.addEventListener('click', () => mainInput?.focus());

  floatingTrigger?.addEventListener('click', () => {
    chatPanel?.classList.toggle('open');
    renderChatHistory();
  });
  closeChat?.addEventListener('click', () => chatPanel?.classList.remove('open'));

  function triggerVoiceCapture(targetInput, onComplete) {
    if (!isSpeechRecognitionSupported()) {
      showToast(t('voiceNotSupported'), true);
      return;
    }

    startListening({
      lang: currentLang,
      onStart: () => {
        listeningBanner?.classList.remove('hidden');
        mainVoiceBtn?.classList.add('listening');
        announceToScreenReader(t('listeningPrompt'));
      },
      onResult: (transcript, isFinal) => {
        if (targetInput) targetInput.value = transcript;
        if (isFinal) {
          listeningBanner?.classList.add('hidden');
          mainVoiceBtn?.classList.remove('listening');
          onComplete?.(transcript);
        }
      },
      onError: () => {
        listeningBanner?.classList.add('hidden');
        mainVoiceBtn?.classList.remove('listening');
      },
      onEnd: () => {
        listeningBanner?.classList.add('hidden');
        mainVoiceBtn?.classList.remove('listening');
      },
    });
  }

  mainVoiceBtn?.addEventListener('click', () => {
    triggerVoiceCapture(mainInput, (msg) => sendAssistantMessage(msg));
  });
  mainMicBtn?.addEventListener('click', () => {
    triggerVoiceCapture(mainInput, (msg) => sendAssistantMessage(msg));
  });
  chatVoiceBtn?.addEventListener('click', () => {
    triggerVoiceCapture(miniInput, (msg) => sendAssistantMessage(msg));
  });

  mainForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = mainInput?.value?.trim();
    if (!txt) return;
    mainInput.value = '';
    sendAssistantMessage(txt);
  });

  miniForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = miniInput?.value?.trim();
    if (!txt) return;
    miniInput.value = '';
    sendAssistantMessage(txt);
  });

  document.querySelectorAll('.quick-q-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.textContent.trim();
      if (q) sendAssistantMessage(q);
    });
  });

  renderChatHistory();
}

function renderChatHistory() {
  const boxes = [
    document.getElementById('mainChatMessagesBox'),
    document.getElementById('chatMessagesBox'),
  ].filter(Boolean);

  for (const box of boxes) {
    if (chatHistory.length === 0) {
      box.innerHTML = `
        <div class="chat-bubble assistant">
          <p class="font-bold text-emerald-950 mb-1">Namaste! 🙏</p>
          <p>${escapeHtml(t('aiSubtitle'))}</p>
        </div>
      `;
    } else {
      box.innerHTML = chatHistory
        .map((m) => {
          if (m.role === 'user') {
            return `<div class="chat-bubble user">${escapeHtml(m.content)}</div>`;
          }
          return `
            <div class="chat-bubble assistant">
              <p class="whitespace-pre-line mb-2">${escapeHtml(m.content)}</p>
              <button type="button" class="btn-listen text-xs py-1 px-2.5 min-h-[34px]"><span>${escapeHtml(t('btnListen'))}</span></button>
            </div>
          `;
        })
        .join('');
    }
    box.scrollTop = box.scrollHeight;
  }
}

async function sendAssistantMessage(text) {
  const errBanner = document.getElementById('aiErrorBanner');
  errBanner?.classList.add('hidden');

  const priorHistory = chatHistory.slice(-10).map((m) => ({ role: m.role, content: m.content }));
  const userTurn = { role: 'user', content: text, timestamp: new Date().toISOString() };
  chatHistory = [...chatHistory, userTurn].slice(-30);
  saveChatHistory(chatHistory);
  renderChatHistory();

  if (firebaseUser) {
    saveChatMessageToCloud(firebaseUser.uid, { ...userTurn, language: currentLang }).catch(() => {});
  }

  // Show loading bubble in both chat boxes
  const boxes = [
    document.getElementById('mainChatMessagesBox'),
    document.getElementById('chatMessagesBox'),
  ].filter(Boolean);
  const loaders = boxes.map((box) => {
    const typing = document.createElement('div');
    typing.className = 'chat-bubble assistant text-xs flex items-center gap-2';
    typing.innerHTML = '<span class="spinner w-3 h-3"></span> <span>Analyzing with Gemini AI...</span>';
    box.appendChild(typing);
    box.scrollTop = box.scrollHeight;
    return typing;
  });

  try {
    const res = await sendChatMessage({
      message: text,
      history: priorHistory,
      farmerProfile: farmer,
      language: currentLang,
    });
    loaders.forEach((l) => l.remove());

    const replyText = res.data?.reply || '';
    const botTurn = { role: 'assistant', content: replyText, timestamp: new Date().toISOString() };
    chatHistory = [...chatHistory, botTurn].slice(-30);
    saveChatHistory(chatHistory);
    renderChatHistory();

    if (firebaseUser) {
      saveChatMessageToCloud(firebaseUser.uid, { ...botTurn, language: currentLang }).catch(() => {});
    }

    announceToScreenReader(replyText);
  } catch (err) {
    loaders.forEach((l) => l.remove());
    if (errBanner) {
      errBanner.textContent = err.message || 'Unable to contact AI Assistant right now.';
      errBanner.classList.remove('hidden');
    }
    showToast(err.message || 'AI Assistant error', true);
  }
}

// ================= CONTACT US & ADMIN ENQUIRIES =================
export function initContactAndAdmin() {
  const contactForm = document.getElementById('contactForm');
  const feedback = document.getElementById('contactFormFeedback');
  const adminForm = document.getElementById('adminAuthForm');
  const adminLogout = document.getElementById('adminLogoutBtn');

  // Pre-fill contact name/email/mobile from profile if empty
  const nameIn = document.getElementById('contactName');
  const emailIn = document.getElementById('contactEmail');
  const mobileIn = document.getElementById('contactMobile');
  if (nameIn && !nameIn.value && farmer.name) nameIn.value = farmer.name;
  if (emailIn && !emailIn.value && farmer.email) emailIn.value = farmer.email;
  if (mobileIn && !mobileIn.value && farmer.mobile) mobileIn.value = farmer.mobile;

  contactForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (feedback) feedback.classList.add('hidden');

    const payload = {
      name: document.getElementById('contactName').value.trim(),
      email: document.getElementById('contactEmail').value.trim(),
      mobile: document.getElementById('contactMobile').value.trim(),
      category: document.getElementById('contactCategory').value,
      subject: document.getElementById('contactSubject').value.trim(),
      message: document.getElementById('contactMessage').value.trim(),
    };

    try {
      const res = await submitContactEnquiry(payload);
      if (firebaseUser) {
        saveEnquiryToCloud(firebaseUser.uid, payload).catch(() => {});
      }
      contactForm.reset();
      if (feedback) {
        feedback.className = 'p-3 mb-4 rounded-xl text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300';
        feedback.textContent = `${t('contactSuccessMsg')} Reference ID: ${res.enquiryId}`;
        feedback.classList.remove('hidden');
      }
      if (adminToken) loadAdminEnquiriesList();
    } catch (err) {
      if (feedback) {
        feedback.className = 'p-3 mb-4 rounded-xl text-xs font-semibold bg-red-50 text-red-900 border border-red-200';
        feedback.textContent = err.message || t('errorGeneric');
        feedback.classList.remove('hidden');
      }
    }
  });

  adminForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const passcode = document.getElementById('adminPasscodeInput')?.value || '';
    try {
      const res = adminNeedsBootstrap
        ? await bootstrapAdminPasscode(passcode)
        : await loginAdminPasscode(passcode);
      adminToken = res.token;
      adminNeedsBootstrap = false;
      document.getElementById('adminPasscodeInput').value = '';
      adminForm.classList.add('hidden');
      adminLogout?.classList.remove('hidden');
      document.getElementById('adminEnquiriesPanel')?.classList.remove('hidden');
      await loadAdminEnquiriesList();
      showToast('Admin enquiries panel unlocked.');
    } catch (err) {
      showToast(err.message || 'Authentication failed.', true);
    }
  });

  adminLogout?.addEventListener('click', () => {
    adminToken = null;
    adminForm?.classList.remove('hidden');
    adminLogout.classList.add('hidden');
    document.getElementById('adminEnquiriesPanel')?.classList.add('hidden');
    document.getElementById('adminEnquiriesList').innerHTML = '';
    refreshAdminStatus();
  });
}

async function refreshAdminStatus() {
  if (adminToken) return;
  try {
    const status = await getAdminStatus();
    adminNeedsBootstrap = Boolean(status.needsBootstrap);
    const submitBtn = document.getElementById('adminAuthSubmitBtn');
    const hint = document.getElementById('adminAuthHint');
    if (submitBtn) {
      submitBtn.textContent = adminNeedsBootstrap ? t('adminSetupBtn') : t('adminLoginBtn');
    }
    if (hint) {
      hint.textContent = adminNeedsBootstrap
        ? 'First-time setup: enter an 8+ character admin passcode to claim and unlock enquiry review.'
        : 'Enter your configured admin passcode (or ADMIN_PASSCODE) to review farmer enquiries.';
    }
  } catch {
    // non-fatal
  }
}

async function loadAdminEnquiriesList() {
  if (!adminToken) return;
  const listEl = document.getElementById('adminEnquiriesList');
  if (!listEl) return;

  try {
    const res = await fetchAdminEnquiries(adminToken);
    const items = res.enquiries || [];
    if (items.length === 0) {
      listEl.innerHTML = '<p class="text-sm text-slate-500">No farmer enquiries submitted yet.</p>';
      return;
    }

    listEl.innerHTML = items
      .map(
        (item) => `
        <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5 text-sm">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <strong class="text-slate-900">${escapeHtml(item.subject)}</strong>
            <select class="form-control py-1 px-2 min-h-[34px] text-xs w-auto admin-status-select" data-enq-id="${escapeHtml(item.id)}">
              <option value="open" ${item.status === 'open' ? 'selected' : ''}>Open</option>
              <option value="reviewed" ${item.status === 'reviewed' ? 'selected' : ''}>Reviewed</option>
              <option value="resolved" ${item.status === 'resolved' ? 'selected' : ''}>Resolved</option>
            </select>
          </div>
          <p class="text-xs text-slate-600">${escapeHtml(item.name)} • ${escapeHtml(item.email || item.mobile)} • ${escapeHtml(item.category)} • ${escapeHtml(formatDateTime(item.createdAt))}</p>
          <p class="text-slate-800">${escapeHtml(item.message)}</p>
        </div>
      `
      )
      .join('');

    listEl.querySelectorAll('.admin-status-select').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-enq-id');
        try {
          await updateAdminEnquiryStatus(adminToken, id, sel.value);
          showToast('Enquiry status updated.');
        } catch (err) {
          showToast(err.message || 'Status update failed.', true);
        }
      });
    });
  } catch (err) {
    showToast(err.message || 'Failed to load enquiries.', true);
  }
}

// ================= REGISTRATION WIZARD =================
export function initRegistrationWizard() {
  const modal = document.getElementById('registerModal');
  const nextBtn = document.getElementById('wizardNextBtn');
  const backBtn = document.getElementById('wizardBackBtn');
  const submitBtn = document.getElementById('wizardSubmitBtn');
  const closeBtn = document.getElementById('closeRegModalBtn');
  const stepIndicator = document.getElementById('wizardStepIndicator');

  document.querySelectorAll('[data-open-reg]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('regName').value = farmer.name || '';
      document.getElementById('regMobile').value = farmer.mobile || '';
      document.getElementById('regLang').value = currentLang;
      document.getElementById('regState').value = farmer.state || 'Telangana';
      document.getElementById('regDistrict').value = farmer.district || 'Karimnagar';
      document.getElementById('regMandal').value = farmer.mandal || '';
      document.getElementById('regVillage').value = farmer.village || '';
      document.getElementById('regLand').value = farmer.landArea || '3.5';
      document.getElementById('regCrop').value = farmer.primaryCrop || 'Paddy (MTU 1010)';
      modal?.classList.add('active');
    });
  });

  closeBtn?.addEventListener('click', () => modal?.classList.remove('active'));

  function updateSteps() {
    for (let i = 1; i <= 4; i++) {
      document.getElementById(`stepPane${i}`)?.classList.toggle('hidden', i !== currentRegStep);
    }
    if (stepIndicator) stepIndicator.textContent = `Step ${currentRegStep} of 4`;
    backBtn?.classList.toggle('hidden', currentRegStep === 1);
    nextBtn?.classList.toggle('hidden', currentRegStep === 4);
    submitBtn?.classList.toggle('hidden', currentRegStep !== 4);

    if (currentRegStep === 4) {
      const summary = document.getElementById('regStep4Summary');
      if (summary) {
        summary.textContent = `Personalized advisories will be updated for ${document.getElementById('regLand').value} Acres of ${document.getElementById('regCrop').value} in ${document.getElementById('regDistrict').value}, ${document.getElementById('regState').value}.`;
      }
    }
  }

  nextBtn?.addEventListener('click', () => {
    if (currentRegStep < 4) {
      currentRegStep++;
      updateSteps();
    }
  });

  backBtn?.addEventListener('click', () => {
    if (currentRegStep > 1) {
      currentRegStep--;
      updateSteps();
    }
  });

  submitBtn?.addEventListener('click', async () => {
    farmer.name = document.getElementById('regName').value.trim() || farmer.name;
    farmer.mobile = document.getElementById('regMobile').value.trim();
    const chosenLang = document.getElementById('regLang').value;
    farmer.state = document.getElementById('regState').value.trim() || farmer.state;
    farmer.district = document.getElementById('regDistrict').value.trim() || farmer.district;
    farmer.mandal = document.getElementById('regMandal').value.trim();
    farmer.village = document.getElementById('regVillage').value.trim();
    farmer.landArea = document.getElementById('regLand').value || farmer.landArea;
    farmer.soilType = document.getElementById('regSoil').value;
    farmer.farmerCategory = document.getElementById('regCategory').value;
    farmer.primaryCrop = document.getElementById('regCrop').value.trim() || farmer.primaryCrop;
    farmer.irrigation = document.getElementById('regIrrig').value;
    farmer.preferredLanguage = chosenLang;
    farmer.isLoggedIn = true;

    saveFarmer(farmer);
    if (chosenLang !== currentLang) setLanguage(chosenLang);
    if (firebaseUser) {
      saveFarmerProfileToCloud(firebaseUser.uid, farmer).catch(() => {});
    }

    modal?.classList.remove('active');
    currentRegStep = 1;
    updateSteps();
    switchView('dashboard');
    refreshLiveWeather(false);
    refreshSchemes(false);
    refreshNotifications();
  });
}
