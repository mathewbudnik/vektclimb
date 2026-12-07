/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  /** Google's iOS OAuth client ID for the native sign-in sheet (com.vektclimb.app). */
  readonly VITE_GOOGLE_IOS_CLIENT_ID?: string;
}
