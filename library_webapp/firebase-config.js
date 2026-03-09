import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore }   from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAnQpBxmLm5sJSRaexjPgW49cZ2Wu_KJfE",
    authDomain: "librarymanagement-26adc.firebaseapp.com",
    projectId: "librarymanagement-26adc",
    storageBucket: "librarymanagement-26adc.firebasestorage.app",
    messagingSenderId: "595591819925",
    appId: "1:595591819925:web:7e9a1c6a56490d7f7b219c",
    measurementId: "G-SJY17LHLG0"
  };

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);