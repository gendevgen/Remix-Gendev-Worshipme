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
import {
  cancelTauriGoogleBrowserLogin,
  clearTauriSavedGoogleSession,
  getTauriSavedGoogleSession,
  isTauriDesktop,
  startTauriGoogleBrowserLogin,
  type DesktopGoogleSession,
} from '@/src/services/platform';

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
  authMode: 'google';
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth: Auth = getAuth(app);

// Keep sensitive tokens strictly in memory — never in localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
let cachedDesktopIdToken: string | null = null;
let desktopSessionProfile: GoogleAccountProfile | null = null;
let latestFirebaseUser: User | null = null;
let authInitialized = false;
let initStarted = false;

const authListeners = new Set<
  (state: { ready: boolean; user: GoogleAccountProfile | null }) => void
>();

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

function mapDesktopSession(sess: DesktopGoogleSession | null): GoogleAccountProfile | null {
  if (!sess || !sess.email?.trim()) return null;
  return {
    uid: sess.uid,
    email: sess.email.trim(),
    displayName:
      sess.displayName?.trim() || sess.email.split('@')[0] || 'Pengguna Google',
    photoURL: sess.photoUrl || null,
    authMode: 'google',
  };
}

function resolveCurrentProfile(): GoogleAccountProfile | null {
  if (isTauriDesktop()) {
    return desktopSessionProfile || mapFirebaseUser(latestFirebaseUser);
  }
  return mapFirebaseUser(latestFirebaseUser);
}

function emitAuthState() {
  const current = resolveCurrentProfile();
  for (const listener of authListeners) {
    listener({ ready: authInitialized, user: current });
  }
}

function ensureAuthInitialized() {
  if (initStarted) return;
  initStarted = true;

  if (isTauriDesktop()) {
    void getTauriSavedGoogleSession()
      .then((saved) => {
        if (saved) {
          desktopSessionProfile = mapDesktopSession(saved);
          cachedDesktopIdToken = saved.idToken || null;
          cachedAccessToken = saved.accessToken || null;
        }
      })
      .catch(() => {})
      .finally(() => {
        authInitialized = true;
        emitAuthState();
      });
    return;
  }

  // Web browser flow: wait for persistence + any returning redirect result before reporting ready
  void setPersistence(auth, browserLocalPersistence).catch(() => {});

  let redirectChecked = false;
  let authStateReceived = false;

  const markReadyIfComplete = () => {
    if (redirectChecked && authStateReceived && !authInitialized) {
      authInitialized = true;
      emitAuthState();
    } else if (authInitialized) {
      emitAuthState();
    }
  };

  void getRedirectResult(auth)
    .then((result) => {
      if (result) {
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          cachedAccessToken = credential.accessToken;
        }
        latestFirebaseUser = result.user;
      }
    })
    .catch(() => {
      // Ignore when not returning from redirect
    })
    .finally(() => {
      redirectChecked = true;
      markReadyIfComplete();
    });

  onAuthStateChanged(auth, (firebaseUser) => {
    latestFirebaseUser = firebaseUser;
    if (!firebaseUser) {
      cachedAccessToken = null;
    }
    authStateReceived = true;
    markReadyIfComplete();
  });
}

export function subscribeGoogleAuthState(
  onChange: (state: { ready: boolean; user: GoogleAccountProfile | null }) => void
): () => void {
  authListeners.add(onChange);
  ensureAuthInitialized();
  onChange({ ready: authInitialized, user: resolveCurrentProfile() });

  return () => {
    authListeners.delete(onChange);
  };
}

export function getCurrentGoogleProfile(): GoogleAccountProfile | null {
  return resolveCurrentProfile();
}

export async function getGoogleIdToken(forceRefresh = false): Promise<string | null> {
  if (isTauriDesktop()) {
    if (cachedDesktopIdToken) return cachedDesktopIdToken;
    const saved = await getTauriSavedGoogleSession().catch(() => null);
    if (saved?.idToken) {
      cachedDesktopIdToken = saved.idToken;
      return saved.idToken;
    }
  }
  const activeUser = auth.currentUser || latestFirebaseUser;
  if (!activeUser) return null;
  try {
    return await activeUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export async function cancelGoogleSignIn(): Promise<void> {
  if (isTauriDesktop()) {
    await cancelTauriGoogleBrowserLogin();
  }
}

/**
 * Mandatory Google Sign-In for Chatbot AI:
 * - On Laptop Desktop (Tauri): opens the laptop's default web browser (Chrome/Edge/Firefox)
 *   for Google account selection and automatically returns focus to GENDEV WORSHIPME.
 * - On Web Browser: opens Google's real account-selection window via Firebase Auth.
 */
export async function signInWithGoogle(): Promise<GoogleAccountProfile> {
  if (isTauriDesktop()) {
    const sess = await startTauriGoogleBrowserLogin(JSON.stringify(firebaseConfig));
    const mapped = mapDesktopSession(sess);
    if (!mapped) {
      throw new Error('Akun Google tidak memiliki alamat email yang valid.');
    }
    desktopSessionProfile = mapped;
    cachedDesktopIdToken = sess.idToken || null;
    cachedAccessToken = sess.accessToken || null;
    authInitialized = true;
    emitAuthState();
    return mapped;
  }

  const provider = createGoogleProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
    latestFirebaseUser = result.user;
    const mapped = mapFirebaseUser(result.user);
    if (!mapped) {
      throw new Error('Akun Google tidak memiliki alamat email yang dapat dibaca.');
    }
    authInitialized = true;
    emitAuthState();
    return mapped;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err && 'code' in err
        ? String((err as { code?: string }).code)
        : '';

    // When popup is blocked in a top-level browser tab, seamlessly use full redirect flow
    if (
      code === 'auth/popup-blocked' &&
      typeof window !== 'undefined' &&
      window.top === window.self
    ) {
      await signInWithRedirect(auth, provider);
      return new Promise<GoogleAccountProfile>(() => {
        // Browser navigates to Google Sign-In immediately
      });
    }

    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Jendela login Google ditutup sebelum proses masuk selesai.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Popup login Google diblokir browser. Izinkan popup untuk situs ini lalu klik "Masuk dengan Google" lagi.'
      );
    }
    if (code === 'auth/cancelled-popup-request') {
      throw new Error('Permintaan login Google sebelumnya dibatalkan. Silakan klik tombol Masuk lagi.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'Domain saat ini belum terdaftar di Firebase Auth. Buka aplikasi melalui alamat resmi atau aplikasi desktop.'
      );
    }
    if (code === 'auth/network-request-failed') {
      throw new Error(
        'Koneksi internet diperlukan untuk login menggunakan akun Google Anda.'
      );
    }
    throw err instanceof Error ? err : new Error('Gagal masuk dengan akun Google.');
  }
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  cachedDesktopIdToken = null;
  desktopSessionProfile = null;
  latestFirebaseUser = null;
  if (isTauriDesktop()) {
    await clearTauriSavedGoogleSession();
  }
  try {
    await signOut(auth);
  } catch {
    // Ignore offline sign-out errors
  }
  emitAuthState();
}
