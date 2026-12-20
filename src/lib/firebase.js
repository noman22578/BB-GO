import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyDYQK4LecaBVsCmXhG1T6kdkETiu6A0ADyQ",
  authDomain: "bb-go1.firebaseapp.com",
  projectId: "bb-go1",
  storageBucket: "bb-go1.firebasestorage.app",
  messagingSenderId: "657214036785",
  appId: "1:657214036785:web:7273be2625f45afdfbee10",
  measurementId: "G-CMGBF01H81"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;
