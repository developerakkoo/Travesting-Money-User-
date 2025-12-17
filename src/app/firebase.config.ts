import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAnalytics } from 'firebase/analytics';
import { environment } from '../environments/environment';

// Initialize Firebase
export const firebaseApp = initializeApp(environment.firebase);

// Initialize Firebase services
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const storage = getStorage(firebaseApp);

// Create a separate Firebase app instance for unauthenticated storage operations
// This helps bypass automatic auth token inclusion in storage requests
export const firebaseAppUnauth = initializeApp(
  {
    ...environment.firebase,
    // Use a different app name to create a separate instance
  },
  'firebase-unauth-storage'
);

// Storage instance from the unauthenticated app
// Note: This still uses the same Firebase project, but creates a separate app context
export const storageUnauth = getStorage(firebaseAppUnauth);

// Initialize Analytics (only in browser environment)
export const analytics = typeof window !== 'undefined' ? getAnalytics(firebaseApp) : null;

// Export the app instance
export default firebaseApp;
