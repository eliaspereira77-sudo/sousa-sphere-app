import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  FacebookAuthProvider,
  getAuth,
  GithubAuthProvider,
  GoogleAuthProvider,
  OAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithRedirect,
  signInWithPopup,
  signOut,
  TwitterAuthProvider,
  updateProfile,
  type Auth,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let initErrorMessage: string | null = null;

try {
  if (firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId) {
    appInstance = initializeApp(firebaseConfig);
    try {
      dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
    } catch (fsErr) {
      initErrorMessage = fsErr instanceof Error ? fsErr.message : String(fsErr);
      console.warn('[SOUSA SPHERE · Firebase] Firestore indisponível neste ambiente:', initErrorMessage);
    }
    try {
      authInstance = getAuth(appInstance);
      authInstance.languageCode = 'pt-BR';
    } catch (authErr) {
      const msg = authErr instanceof Error ? authErr.message : String(authErr);
      initErrorMessage = initErrorMessage ? `${initErrorMessage}; ${msg}` : msg;
      console.warn('[SOUSA SPHERE · Firebase] Auth indisponível neste ambiente:', msg);
    }
  }
} catch (err) {
  initErrorMessage = err instanceof Error ? err.message : String(err);
  console.warn('[SOUSA SPHERE · Firebase] Inicialização degradada para modo local:', initErrorMessage);
}

export const db: Firestore | null = dbInstance;
export const auth: Auth | null = authInstance;
export const firebaseInitError: string | null = initErrorMessage;

export const googleAuthProvider = new GoogleAuthProvider();googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
export const microsoftAuthProvider = new OAuthProvider('microsoft.com');
export const twitterAuthProvider = new TwitterAuthProvider();
export const githubAuthProvider = new GithubAuthProvider();
export const facebookAuthProvider = new FacebookAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser ?? null;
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

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('[SOUSA SPHERE · Firebase] Cliente operando offline ou sem conexão ao Firestore.');
    }
  }
}

void testConnection();

export type SocialAuthProviderKey = 'google' | 'microsoft' | 'x' | 'github' | 'facebook';

function requireAuth(): Auth {
  if (!auth) {
    throw new Error(
      'Serviço de autenticação em nuvem indisponível neste navegador/sandbox. Utilize o modo visitante ou abra em uma aba padrão.'
    );
  }
  return auth;
}

export async function signInWithGoogle(): Promise<User> {
  try { const result = await signInWithPopup(requireAuth(), googleAuthProvider); return result.user; } catch (e: any) { const code = String(e?.code || ''); if (code.includes('popup-blocked') || code.includes('cancelled-popup') || code.includes('popup-closed')) { await signInWithRedirect(requireAuth(), googleAuthProvider); return new Promise<User>(() => {}); } throw e; }
}

export async function signInWithProvider(providerKey: SocialAuthProviderKey): Promise<User> {
  const provider =
    providerKey === 'google'
      ? googleAuthProvider
      : providerKey === 'microsoft'
        ? microsoftAuthProvider
        : providerKey === 'x'
          ? twitterAuthProvider
          : providerKey === 'github'
            ? githubAuthProvider
            : facebookAuthProvider;
  try { const result = await signInWithPopup(requireAuth(), provider); return result.user; } catch (e: any) { const code = String(e?.code || ''); if (code.includes('popup-blocked') || code.includes('cancelled-popup') || code.includes('popup-closed')) { await signInWithRedirect(requireAuth(), provider); return new Promise<User>(() => {}); } throw e; }
}

export async function startPhoneSmsSignIn(
  phoneE164: string,
  recaptchaContainer: HTMLElement
): Promise<{ confirmation: ConfirmationResult; verifier: RecaptchaVerifier }> {
  const activeAuth = requireAuth();
  const verifier = new RecaptchaVerifier(activeAuth, recaptchaContainer, {
    size: 'invisible',
  });
  const confirmation = await signInWithPhoneNumber(activeAuth, phoneE164, verifier);
  return { confirmation, verifier };
}

export async function registerWithEmailForm(params: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  city?: string;
  profileMode?: 'hybrid' | 'human' | 'ai';
}): Promise<User> {
  const credential = await createUserWithEmailAndPassword(
    requireAuth(),
    params.email.trim().toLowerCase(),
    params.password
  );
  const displayName = `${params.firstName.trim()} ${params.lastName.trim()}`.trim();
  if (displayName) {
    try { await sendEmailVerification(credential.user); } catch {} await updateProfile(credential.user, { displayName });
  }
  // Arquivo de contas na nuvem: perfil no Firestore (users/{uid}).
  // A senha nunca é gravada aqui — quem guarda a credencial, com hash, é o Firebase Auth.
  if (db) {
    try {
      await setDoc(doc(db, 'users', credential.user.uid), {
        uid: credential.user.uid,
        displayName: displayName || credential.user.email || 'Membro SOUSA Sphere',
        email: credential.user.email || params.email.trim().toLowerCase(),
        city: params.city?.trim() || 'Comunidade Global',
        profileMode: params.profileMode || 'hybrid',
        accountKind: 'personal',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('[SOUSA SPHERE] Conta criada no Auth; perfil no Firestore pendente:', err);
    }
  }
  return credential.user;
}

export async function signInWithEmailForm(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(requireAuth(), email, password);
  return credential.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(requireAuth(), email.trim());
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  try {
    return onAuthStateChanged(auth, callback);
  } catch {
    callback(null);
    return () => {};
  }
}
