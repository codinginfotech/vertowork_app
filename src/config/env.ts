

// Local backend mapped via adb reverse over USB (dev builds only).
const DEV_API_BASE_URL = 'http://127.0.0.1:4028';
// Live backend (Railway) — the app talks to it directly (API, Socket.IO, uploads).
export const PRODUCTION_API_BASE_URL = 'https://vertoworkbackend-production.up.railway.app';
// Live website, for pages the app opens in the browser (Terms, Privacy, plans).
export const PRODUCTION_WEB_BASE_URL = 'https://vertoworkfrontend-production.up.railway.app';

export const API_BASE_URL = __DEV__ ? DEV_API_BASE_URL : PRODUCTION_API_BASE_URL;
// Socket.IO shares the API's port (the server attaches to the same HTTP server).
export const SOCKET_URL = API_BASE_URL;


// Local Development fallback (not used by default when targeting website backend)
const LAN_IP = '192.168.0.108';
export const LOCAL_API_BASE_URL = `http://${LAN_IP}:4028`;
export const LOCAL_SOCKET_URL = LOCAL_API_BASE_URL;

if (__DEV__) console.log('API_BASE_URL:', API_BASE_URL);
// Public website pages (Help Center, Terms, Privacy). Served by the same Next.js
// app as the API, so it follows API_BASE_URL / the adb reverse tunnel in dev.
export const WEB_BASE_URL = __DEV__ ? API_BASE_URL : PRODUCTION_WEB_BASE_URL;

/**
 * Google Sign-In (via Firebase): the OAuth *Web* client ID of the Firebase
 * project — in google-services.json it is the oauth_client with client_type 3.
 */
export const GOOGLE_WEB_CLIENT_ID =
  '759914466070-o8lhecv4hkh6k8n9p3ve7d7spb5vimhe.apps.googleusercontent.com';

export const APP_NAME = 'VertoWork';
export const APP_VERSION = '1.0.0';
