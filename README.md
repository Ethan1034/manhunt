# Manhunt

A shared, real-time Manhunt game for up to 200 players. Organizers add names in bulk, assign hunter/runner teams, update game status, and place approximate pins manually on Google Maps. The app does not request or track live GPS.

## Configure Firebase

1. Create a Firebase project at [Firebase Console](https://console.firebase.google.com/) and register a Web app.
2. In **Authentication → Sign-in method**, enable **Anonymous**.
3. Create a **Firestore Database**.
4. In **Firestore → Rules**, publish the contents of [`firestore.rules`](firestore.rules).
5. Copy the Web app's `apiKey`, `authDomain`, `projectId`, and `appId`.

The app uses anonymous authentication and a random 128-bit game code in the invite link. Treat each invite link like a password: anyone with it can view and update that game. Use aliases rather than sensitive personal details.

## Configure Google Maps

1. In the Google Cloud project connected to Firebase, enable **Maps JavaScript API** and set up billing if Google requires it.
2. Create a browser API key. Restrict its website referrer to `https://ethan1034.github.io/*` and restrict API access to **Maps JavaScript API**.

## Configure GitHub Pages

In the public repository, open **Settings → Secrets and variables → Actions** and add these repository secrets using the Firebase Web app values and Google Maps browser key:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_GOOGLE_MAPS_API_KEY`

In **Settings → Pages**, set the source to **GitHub Actions**. The workflow at `.github/workflows/deploy.yml` builds and deploys the site on pushes to `main`.

For local development, copy `.env.example` to `.env`, fill in the same values, and run:

```sh
npm install
npm run dev
```
