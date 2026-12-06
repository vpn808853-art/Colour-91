/**
 * Firebase Configuration & Initialization
 * --------------------------------------------------------------------------
 * Configuration is loaded from `/firebase-applet-config.json` (provisioned by
 * AI Studio). If you want to connect your own Firebase project manually, edit
 * `/firebase-applet-config.json` with your project credentials.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { FirestoreErrorInfo, OperationType } from '../types/game';

export const ADMIN_EMAIL = 'arkingbhartiyavikas@gmail.com';
export const SANDBOX_UID = 'sandbox_demo';

function hasValidConfig(cfg: Record<string, string | undefined>): boolean {
  return Boolean(
    cfg &&
      cfg.apiKey &&
      !cfg.apiKey.includes('YOUR_') &&
      cfg.projectId &&
      !cfg.projectId.includes('YOUR_') &&
      cfg.projectId !== 'remixed-project-id'
  );
}

export const isFirebaseConfigured = hasValidConfig(firebaseConfig);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const firebaseApp = app;
export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;
export const googleProvider = new GoogleAuthProvider();

/**
 * Startup Firestore connectivity check (called once on boot).
 */
export async function testFirestoreConnection(): Promise<boolean> {
  if (!isFirebaseConfigured || !dbInstance) return false;
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('the client is offline')
    ) {
      console.error(
        'Firestore appears offline. Please check firebase-applet-config.json.'
      );
      return false;
    }
    // Missing document / permission denied still proves server reachability
    return true;
  }
}

/**
 * Structured Firestore error wrapper per security and diagnostics contract.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = authInstance?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
