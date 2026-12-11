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
      console.error(`Firebase auth/unauthorized-domain for hostname: ${hostname}`);
      alert(
        `Firebase Authorization Error:\n\nThe domain "${hostname}" is not authorized for Google Sign-In in your Firebase Project.\n\nTo fix this:\n1. Go to your Firebase Console (console.firebase.google.com)\n2. Navigate to Authentication -> Settings -> Authorized domains\n3. Click "Add domain" and add:\n   ${hostname}`
      );
    }
    throw error;
  }
};

export const logOutFirebase = () => signOut(auth);
