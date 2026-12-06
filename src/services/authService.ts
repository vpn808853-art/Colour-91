import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../config/firebase';
import { OperationType } from '../types/game';

export interface MemberSession {
  userId10: string;
  email: string;
  displayName: string;
  token: string;
}

export interface AuthSessionState {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
}

const pendingWalletInit = new Map<string, Promise<void>>();

export async function checkIsFirebaseAdmin(user: User | null): Promise<boolean> {
  if (!user || !isFirebaseConfigured) return false;
  return Boolean(
    user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified
  );
}

export async function ensureUserWalletDoc(user: User): Promise<void> {
  if (!isFirebaseConfigured || !db) return;

  const existingPromise = pendingWalletInit.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  const task = (async () => {
    try {
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(userRef);
        if (!snap.exists()) {
          const displayName =
            (user.displayName && user.displayName.trim().slice(0, 80)) ||
            (user.email ? user.email.split('@')[0].slice(0, 80) : 'Player');
          transaction.set(userRef, {
            uid: user.uid,
            displayName,
            email: (user.email || '').slice(0, 120),
            isAnonymous: user.isAnonymous,
            balance: 0,
            totalDeposited: 0,
            totalWithdrawn: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      pendingWalletInit.delete(user.uid);
    }
  })();

  pendingWalletInit.set(user.uid, task);
  return task;
}

export function subscribeAuthState(
  callback: (state: AuthSessionState) => void
): () => void {
  if (!isFirebaseConfigured || !auth) {
    callback({ authReady: true, user: null, isAdmin: false });
    return () => {};
  }

  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        await ensureUserWalletDoc(user);
      } catch (err) {
        console.error('Error initializing user wallet doc:', err);
      }
      const isAdmin = await checkIsFirebaseAdmin(user);
      callback({ authReady: true, user, isAdmin });
    } else {
      callback({ authReady: true, user: null, isAdmin: false });
    }
  });
}

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return 'Enable this sign-in method in Firebase Console → Authentication → Sign-in method, or use Google Sign-In.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing.';
  }
  return error instanceof Error ? error.message : 'Authentication failed.';
}

export async function signInWithGoogle(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = displayName.trim().slice(0, 80) || 'Player';
    await updateProfile(result.user, { displayName: cleanName });
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function signInGuest(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured.');
  }
  try {
    const result = await signInAnonymously(auth);
    await ensureUserWalletDoc(result.user);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

export async function signOutUser(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return;
  await signOut(auth);
}

export async function registerMemberByEmail(
  email: string,
  displayName: string
): Promise<{
  userId10: string;
  password: string;
  email: string;
  displayName: string;
  token: string;
}> {
  const res = await fetch('/api/auth/register-id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, displayName }),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Failed to generate User ID and Password.'
    );
  }
  return {
    userId10: String(data.userId10 || ''),
    password: String(data.password || ''),
    email: String(data.email || ''),
    displayName: String(data.displayName || ''),
    token: String(data.token || ''),
  };
}

export async function loginMemberWithId(
  userId: string,
  password: string
): Promise<MemberSession> {
  const res = await fetch('/api/auth/login-id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password }),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Invalid User ID or Password.'
    );
  }
  return {
    userId10: String(data.userId10 || ''),
    email: String(data.email || ''),
    displayName: String(data.displayName || ''),
    token: String(data.token || ''),
  };
}

