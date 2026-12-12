import { initializeApp, getApps } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber, signOut } from 'firebase/auth';
import type { Auth, ConfirmationResult } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export function hasFirebaseWebConfig(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId);
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseClientAuth(): Auth | null {
  if (!hasFirebaseWebConfig()) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
    cachedAuth.languageCode = 'en';
  }
  return cachedAuth;
}

export async function sendFirebasePhoneOtp(
  e164Phone: string,
  recaptchaContainerId: string
): Promise<{ confirmation: ConfirmationResult; verifier: RecaptchaVerifier }> {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    throw new Error('Firebase Web SDK is not configured.');
  }
  const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
    size: 'normal',
  });
  await verifier.render();
  const confirmation = await signInWithPhoneNumber(auth, e164Phone, verifier);
  return { confirmation, verifier };
}

export async function signOutFirebaseClient(): Promise<void> {
  const auth = getFirebaseClientAuth();
  if (auth) {
    await signOut(auth).catch(() => undefined);
  }
}
