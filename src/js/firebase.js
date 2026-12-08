import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase client appears offline. Please verify firebase-applet-config.json.');
    }
  }
}
testConnection();

export function subscribeAuthState(callback) {
  return onAuthStateChanged(auth, (user) => {
    callback(user);
  });
}

export async function signInWithGooglePopup() {
  const result = await signInWithPopup(auth, googleAuthProvider);
  return result.user;
}

export async function signOutFirebase() {
  await signOut(auth);
}

export async function loadFarmerProfileFromCloud(uid) {
  if (!uid) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFarmerProfileToCloud(uid, farmer) {
  if (!uid) return;
  const path = `users/${uid}`;
  try {
    const existing = await getDoc(doc(db, 'users', uid));
    const payload = {
      uid,
      name: String(farmer.name || 'Farmer').slice(0, 120),
      mobile: String(farmer.mobile || '').slice(0, 25),
      email: String(farmer.email || auth.currentUser?.email || '').slice(0, 160),
      state: String(farmer.state || 'Telangana').slice(0, 80),
      district: String(farmer.district || 'Karimnagar').slice(0, 80),
      mandal: String(farmer.mandal || '').slice(0, 80),
      village: String(farmer.village || '').slice(0, 80),
      landArea: String(farmer.landArea || '3.5').slice(0, 20),
      soilType: String(farmer.soilType || 'Black Cotton Soil').slice(0, 80),
      primaryCrop: String(farmer.primaryCrop || 'Paddy').slice(0, 80),
      irrigation: String(farmer.irrigation || 'Canal Irrigation').slice(0, 80),
      waterPattern: String(farmer.waterPattern || 'Water availability throughout the year').slice(0, 80),
      farmerCategory: String(farmer.farmerCategory || 'Small & Marginal Farmer').slice(0, 80),
      activities: String(farmer.activities || 'Crop Cultivation').slice(0, 200),
      preferredLanguage: farmer.preferredLanguage || 'en',
      notifyWeather: farmer.notifyWeather !== false,
      notifySchemes: farmer.notifySchemes !== false,
      notifyMarket: farmer.notifyMarket !== false,
      notifyDisease: farmer.notifyDisease !== false,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDiseaseScanToCloud(uid, scan) {
  if (!uid) return;
  const path = `users/${uid}/diseaseHistory`;
  try {
    await addDoc(collection(db, 'users', uid, 'diseaseHistory'), {
      uid,
      cropSelected: String(scan.cropSelected || 'Unspecified').slice(0, 80),
      cropIdentified: String(scan.cropIdentified || '').slice(0, 120),
      diseaseName: String(scan.possibleCondition || 'Analyzed').slice(0, 160),
      severity: String(scan.severity || 'Not assessable').slice(0, 80),
      summary: String(scan.summary || '').slice(0, 1000),
      language: String(scan.language || 'en').slice(0, 10),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadDiseaseHistoryFromCloud(uid) {
  if (!uid) return [];
  const path = `users/${uid}/diseaseHistory`;
  try {
    const q = query(
      collection(db, 'users', uid, 'diseaseHistory'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatMessageToCloud(uid, msg) {
  if (!uid) return;
  const path = `users/${uid}/chatHistory`;
  try {
    await addDoc(collection(db, 'users', uid, 'chatHistory'), {
      uid,
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: String(msg.content || '').slice(0, 4000),
      language: String(msg.language || 'en').slice(0, 10),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadChatHistoryFromCloud(uid) {
  if (!uid) return [];
  const path = `users/${uid}/chatHistory`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chatHistory'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEnquiryToCloud(uid, enquiry) {
  if (!uid) return;
  const path = 'enquiries';
  try {
    await addDoc(collection(db, 'enquiries'), {
      uid,
      name: String(enquiry.name || '').slice(0, 120),
      email: String(enquiry.email || '').slice(0, 160),
      mobile: String(enquiry.mobile || '').slice(0, 25),
      subject: String(enquiry.subject || '').slice(0, 200),
      message: String(enquiry.message || '').slice(0, 2000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
