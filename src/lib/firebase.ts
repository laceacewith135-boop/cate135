import { getApp, getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = async () => {
  try {
    return await signInWithPopup(auth, googleAuthProvider);
  } catch (error: any) {
    if (error?.code === 'auth/unauthorized-domain') {
      const hostname = window.location.hostname;
      console.error(`Firebase auth/unauthorized-domain for hostname: ${hostname}. Please add this domain in Firebase Console under Authentication -> Settings -> Authorized domains.`);
    }
    throw error;
  }
};

export const logOutFirebase = () => signOut(auth);
