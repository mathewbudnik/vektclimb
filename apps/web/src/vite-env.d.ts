/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  /** "1" in the live deploy: the map-first app starts on (map/mapFirst.ts). */
  readonly VITE_MAPFIRST_DEFAULT?: string;
  readonly VITE_EXTRAS_DEFAULT?: string;
  /** 'ledger' or 'board': which setter climb list a dev build draws (setter/ClimbList.tsx); unset, CLIMB_LIST. */
  readonly VITE_CLIMB_LIST?: string;
  /** Google's iOS OAuth client ID for the native sign-in sheet (com.vektclimb.app). */
  readonly VITE_GOOGLE_IOS_CLIENT_ID?: string;
}
