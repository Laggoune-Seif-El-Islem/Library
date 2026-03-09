# 📚 Libra — Library & Store Web App

A modern web app built with HTML, CSS, JavaScript + Firebase Firestore.

---

## 🚀 Setup (5 minutes)

### Step 1: Enable Firebase Firestore
1. Go to https://console.firebase.google.com
2. Open your project (`librarymanagement-26adc`)
3. Click **Firestore Database** → **Create database** → **Test mode** → Done

### Step 2: Get your Firebase Web Config
1. In Firebase Console → **Project Settings** (gear icon)
2. Scroll to **"Your apps"** → click **"Add app"** → choose **Web (</>)**
3. Register the app (name it anything)
4. Copy the `firebaseConfig` object shown

### Step 3: Paste config into app.js
Open `app.js` and replace the placeholder at the top:

```js
const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",       // ← replace
  authDomain:        "YOUR_PROJECT...",    // ← replace
  projectId:         "YOUR_PROJECT_ID",   // ← replace
  storageBucket:     "...",               // ← replace
  messagingSenderId: "...",               // ← replace
  appId:             "..."               // ← replace
};
```

### Step 4: Run the app
**Option A — VS Code Live Server (recommended):**
1. Install the "Live Server" extension in VS Code
2. Right-click `index.html` → **Open with Live Server**

**Option B — Python local server:**
```bash
python -m http.server 8080
```
Then open http://localhost:8080

> ⚠️ You MUST use a local server (not just open the file directly) because
> Firebase SDK uses ES modules which require HTTP.

---

## 🌱 Add Sample Data
Once the app is running and Firebase is connected, open the browser console (F12) and run:
```js
seedSampleData()
```
This adds 22 products: 8 books, 5 furniture items, 5 office supplies, 4 stationery items.

---

## ✨ Features
- **Dashboard** — live stats with animated counters, recent transactions
- **Inventory** — search, filter by category, add/edit/delete products
- **New Sale** — product picker, cart, stock validation, one-click checkout
- **Sales History** — all transactions with detailed view modal
- Firebase Firestore as real-time database (no backend needed)
