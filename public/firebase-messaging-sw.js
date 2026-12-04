importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyDJfN3_8GU9hr2bQRLMsduNCPOQQeZV0Lc",
  authDomain: "modaaktar-test.firebaseapp.com",
  projectId: "modaaktar-test",
  storageBucket: "modaaktar-test.firebasestorage.app",
  messagingSenderId: "780030169624",
  appId: "1:780030169624:web:5087a9f4afd9692bb0296d",
  measurementId: "G-3TZ72DQSCM"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: payload.notification.image || '/vite.svg'
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
