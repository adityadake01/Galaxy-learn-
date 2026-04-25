import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, collection, addDoc, getDocs, query, where } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);

export const loginWithGoogle = async () => {
  const provider = new GoogleAuthProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google", error);
    throw error;
  }
};

export const logout = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out", error);
    throw error;
  }
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo?: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const saveUser = async (userId: string, name: string, contact: string, userClass: string = 'none') => {
  const path = `users/${userId}`;
  try {
    const { doc, getDoc, setDoc } = await import('firebase/firestore');
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        userId,
        name,
        contact,
        role: 'user',
        class: userClass,
        isBanned: false
      });
    } else {
      const data = userSnap.data();
      await setDoc(userRef, {
        userId,
        name,
        contact,
        role: data.role || 'user',
        class: data.class || userClass,
        isBanned: data.isBanned || false,
        ...(data.profilePhotoUrl ? { profilePhotoUrl: data.profilePhotoUrl } : {})
      }, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const submitComplaint = async (userId: string, userName: string, title: string, description: string) => {
  const path = 'complaints';
  try {
    const { addDoc, collection } = await import('firebase/firestore');
    const docRef = await addDoc(collection(db, path), {
      userId,
      userName,
      title,
      description,
      status: 'pending',
      createdAt: new Date().toISOString()
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const updateUserPhoto = async (userId: string, profilePhotoUrl: string) => {
  const path = `users/${userId}`;
  try {
    const { doc, setDoc } = await import('firebase/firestore');
    const userRef = doc(db, 'users', userId);
    await setDoc(userRef, { profilePhotoUrl }, { merge: true });
  } catch (error) {
     handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const saveResult = async (resultData: {
  userId: string;
  name: string;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
}) => {
  const path = 'results';
  try {
    const docRef = await addDoc(collection(db, path), {
      ...resultData,
      createdAt: new Date().toISOString()
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};
