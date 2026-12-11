import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '@/firebase-applet-config.json';
import { isTauriDesktop } from '@/src/services/platform';

export const GOOGLE_OAUTH_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

export interface GoogleAccountProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  authMode?: 'google' | 'desktop_local';
}

const DESKTOP_PROFILE_STORAGE_KEY = 'gw_desktop_google_profile_v1';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth: Auth = getAuth(app);

// Persist Firebase Auth session locally so the signed-in Google account stays logged in across reloads.
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence configuration errors in restricted environments
});

// Capture OAuth credential if returning from signInWithRedirect flow
void getRedirectResult(auth)
  .then((result) => {
    const credential = result ? GoogleAuthProvider.credentialFromResult(result) : null;
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
  })
  .catch(() => {
    // Ignore when not returning from redirect
  });

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_OAUTH_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

// Keep any OAuth access token strictly in module memory — never in localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
const authListeners = new Set<(state: { ready: boolean; user: GoogleAccountProfile | null }) => void>();
let latestFirebaseUser: User | null = null;
let firebaseInitialized = false;

function loadSavedDesktopProfile(): GoogleAccountProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DESKTOP_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleAccountProfile>;
    if (!parsed || typeof parsed.email !== 'string' || !parsed.email.trim()) return null;
    return {
      uid: parsed.uid || `desktop:${parsed.email.trim().toLowerCase()}`,
      email: parsed.email.trim().toLowerCase(),
      displayName: parsed.displayName?.trim() || parsed.email.split('@')[0] || 'Operator Laptop',
      photoURL: parsed.photoURL || null,
      authMode: 'desktop_local',
    };
  } catch {
    return null;
  }
}

function saveDesktopProfile(profile: GoogleAccountProfile | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!profile) {
      window.localStorage.removeItem(DESKTOP_PROFILE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DESKTOP_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage quota issues
  }
}

function mapFirebaseUser(user: User | null): GoogleAccountProfile | null {
  if (!user || !user.email) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || user.email.split('@')[0] || 'Pengguna Google',
    photoURL: user.photoURL || null,
    authMode: 'google',
  };
}

function resolveCurrentProfile(): GoogleAccountProfile | null {
  const fb = mapFirebaseUser(latestFirebaseUser);
  if (fb) return fb;
  return loadSavedDesktopProfile();
}

function emitAuthState() {
  const current = resolveCurrentProfile();
  for (const listener of authListeners) {
    listener({ ready: firebaseInitialized, user: current });
  }
}

export function subscribeGoogleAuthState(
  onChange: (state: { ready: boolean; user: GoogleAccountProfile | null }) => void
): () => void {
  authListeners.add(onChange);
  if (firebaseInitialized) {
    onChange({ ready: true, user: resolveCurrentProfile() });
  } else {
    const localProfile = loadSavedDesktopProfile();
    if (localProfile) {
      onChange({ ready: true, user: localProfile });
    }
  }

  const unsub = onAuthStateChanged(auth, (firebaseUser) => {
    firebaseInitialized = true;
    latestFirebaseUser = firebaseUser;
    if (!firebaseUser) {
      cachedAccessToken = null;
    }
    emitAuthState();
  });

  return () => {
    authListeners.delete(onChange);
    unsub();
  };
}

export async function signInWithDesktopProfile(
  emailInput?: string,
  displayNameInput?: string
): Promise<GoogleAccountProfile> {
  const rawEmail = (emailInput || '').trim().toLowerCase();
  const normalizedEmail = rawEmail.includes('@')
    ? rawEmail
    : rawEmail
    ? `${rawEmail.replace(/[^a-z0-9._-]/gi, '') || 'operator'}@gmail.com`
    : 'operator@gendevworship.local';

  const cleanName =
    (displayNameInput || '').trim() ||
    normalizedEmail.split('@')[0]?.replace(/[._-]+/g, ' ') ||
    'Operator Multimedia';

  const profile: GoogleAccountProfile = {
    uid: `desktop:${normalizedEmail}`,
    email: normalizedEmail,
    displayName: cleanName.replace(/\b\w/g, (c) => c.toUpperCase()),
    photoURL: null,
    authMode: 'desktop_local',
  };

  saveDesktopProfile(profile);
  firebaseInitialized = true;
  emitAuthState();
  return profile;
}

export async function signInWithGoogle(): Promise<GoogleAccountProfile> {
  const provider = createGoogleProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
    const mapped = mapFirebaseUser(result.user);
    if (!mapped) {
      throw new Error('Akun Google tidak memiliki alamat email yang dapat dibaca.');
    }
    saveDesktopProfile(null);
    return mapped;
  } catch (err: unknown) {
    const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code) : '';
    const isDesktop = isTauriDesktop();

    // When popup is blocked in browser (outside WebView2/iframe), try Firebase redirect flow
    if (code === 'auth/popup-blocked' && !isDesktop && typeof window !== 'undefined' && window.top === window.self) {
      try {
        await signInWithRedirect(auth, provider);
        return new Promise<GoogleAccountProfile>(() => {
          // Browser redirects immediately
        });
      } catch {
        // Fall through to informative message
      }
    }

    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Jendela login Google ditutup sebelum selesai.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        isDesktop
          ? 'Login popup Google diblokir oleh WebView aplikasi desktop Windows. Gunakan form "Masuk Langsung (Mode Laptop / Tanpa Popup)" di bawah agar tetap bisa login dan menyimpan riwayat chat.'
          : 'Popup login Google diblokir oleh browser/iframe. Gunakan "Masuk Langsung Tanpa Popup" di bawah atau izinkan popup browser.'
      );
    }
    if (code === 'auth/cancelled-popup-request') {
      throw new Error('Permintaan login Google sebelumnya dibatalkan.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'Domain aplikasi desktop belum terdaftar di Firebase Auth. Silakan gunakan "Masuk Langsung (Mode Laptop / Tanpa Popup)" di bawah.'
      );
    }
    if (code === 'auth/network-request-failed') {
      throw new Error(
        'Tidak ada koneksi internet untuk login Google. Gunakan "Masuk Langsung (Mode Laptop / Tanpa Popup)" di bawah.'
      );
    }
    throw err instanceof Error ? err : new Error('Gagal masuk dengan akun Google.');
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  saveDesktopProfile(null);
  latestFirebaseUser = null;
  try {
    await signOut(auth);
  } catch {
    // Even if offline / desktop-only, local desktop session is cleared
  }
  emitAuthState();
}
