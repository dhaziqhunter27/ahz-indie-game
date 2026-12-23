import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDXRir8K8nPcMGD6U3VqA6MUdR65e0aKCQ",
  authDomain: "ahz-indie-game.firebaseapp.com",
  projectId: "ahz-indie-game",
  storageBucket: "ahz-indie-game.firebasestorage.app",
  messagingSenderId: "983277159062",
  appId: "1:983277159062:web:26121ae93b7a0599e5b8b7",
  measurementId: "G-S94Q8MYBBN"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = 'ahz-indie-game';
let currentUser = null;
let authMode = 'login';

const btnLogout = document.getElementById('btn-logout');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authError = document.getElementById('auth-error');
const btnAuthSubmit = document.getElementById('btn-auth-submit');
const cloudDot = document.getElementById('cloud-dot');
const cloudText = document.getElementById('cloud-text');

function setCloudUI(dotClass, text) {
  if (cloudDot) cloudDot.className = `w-2 h-2 rounded-full ${dotClass}`;
  if (cloudText) cloudText.textContent = text;
}

tabLogin.addEventListener('click', () => {
  authMode = 'login';
  tabLogin.className = 'flex-1 py-1.5 rounded-lg text-xs font-bold bg-white text-stone-900 shadow-sm';
  tabRegister.className = 'flex-1 py-1.5 rounded-lg text-xs font-bold text-stone-600';
  btnAuthSubmit.textContent = 'Log In & Play';
  authError.classList.add('hidden');
});

tabRegister.addEventListener('click', () => {
  authMode = 'register';
  tabRegister.className = 'flex-1 py-1.5 rounded-lg text-xs font-bold bg-white text-stone-900 shadow-sm';
  tabLogin.className = 'flex-1 py-1.5 rounded-lg text-xs font-bold text-stone-600';
  btnAuthSubmit.textContent = 'Create Account & Play';
  authError.classList.add('hidden');
});

btnAuthSubmit.addEventListener('click', async () => {
  const email = authEmail.value.trim();
  const password = authPassword.value;
  authError.classList.add('hidden');
  if (!email || !password) {
    authError.textContent = 'Enter email & password.';
    authError.classList.remove('hidden');
    return;
  }
  btnAuthSubmit.disabled = true;
  btnAuthSubmit.textContent = 'Connecting...';
  try {
    if (authMode === 'register') await createUserWithEmailAndPassword(auth, email, password);
    else await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    authError.textContent = err.message.replace('Firebase: ', '');
    authError.classList.remove('hidden');
    btnAuthSubmit.disabled = false;
    btnAuthSubmit.textContent = authMode === 'register' ? 'Create Account & Play' : 'Log In & Play';
  }
});

btnLogout.addEventListener('click', async () => {
  await signOut(auth);
  window.location.reload();
});

onAuthStateChanged(auth, async user => {
  if (!user) return;
  currentUser = user;
  setCloudUI('bg-amber-400', 'Loading...');
  btnLogout.classList.remove('hidden');
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  const api = window.gameAPI;
  if (api && !api.state.started) {
    api.state.started = true;
    api.updateHUD();
  }
  try {
    const snap = await getDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'saveData', 'shop'));
    if (snap.exists() && api) {
      const d = snap.data();
      if (typeof d.cash === 'number') api.state.cash = d.cash;
      if (typeof d.served === 'number') api.state.served = d.served;
      if (typeof d.day === 'number') api.state.day = Math.min(api.state.maxDays, Math.max(1, d.day));
      if (typeof d.shopName === 'string') {
        api.state.shopName = d.shopName;
        updateShopSignTexture(api.state.shopName);
      }
      api.updateHUD();
    }
    setCloudUI('bg-emerald-500', 'Saved');
  } catch (e) {
    setCloudUI('bg-amber-500', 'Local');
  }
});

window.scheduleCloudSave = async () => {
  const api = window.gameAPI;
  if (!currentUser || !api) return;
  setCloudUI('bg-amber-400', 'Saving...');
  try {
    await setDoc(doc(db, 'artifacts', appId, 'users', currentUser.uid, 'saveData', 'shop'), {
      cash: api.state.cash,
      served: api.state.served,
      day: api.state.day,
      shopName: api.state.shopName,
      updatedAt: Date.now()
    }, { merge: true });
    setCloudUI('bg-emerald-500', 'Saved');
  } catch (e) {
    setCloudUI('bg-amber-500', 'Local');
  }
};
