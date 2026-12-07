import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getMessaging, getToken, onMessage } from "firebase/messaging";
import firebaseConfig from '@/firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// getMessaging throws on browsers/environments without supported messaging APIs — keep it lazy/safe.
export const messaging = (() => {
  if (typeof window === "undefined" || typeof navigator === "undefined") return null;
  try {
    return getMessaging(app);
  } catch {
    return null;
  }
})();

export const requestNotificationPermission = async () => {
  if (!messaging) return null;
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const token = await getToken(messaging, {
        vapidKey: 'BDDAQGYC7_Syc_A8m6hCGuraAE_toaGDGILTP-FRjB_lmGkcfjtItjtCyJ0C4ZBEJAwuDhKnMJ4q5aKL1UUBkNQ'
      });
      return token;
    }
  } catch (error) {
    console.error("Error asking for notification permission", error);
  }
  return null;
};

