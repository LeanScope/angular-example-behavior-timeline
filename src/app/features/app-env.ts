import { InjectionToken } from '@angular/core';

/**
 * App settings from `.env` that are not part of the generic LeanScope client.
 *
 * No choreo guids: the entry choreo is chosen at login, a follow-up choreo is linked to it
 * through a need in the repository (`features/choreo-links`), and a choreo a UI element opens is
 * bound to it in Author mode (`features/author`).
 */
export interface AppEnv {
  /** Brand pack id under public/brands/ (APP_BRAND). Empty means `default`. */
  brand: string;
  /** `_guid` of the published ❓ query "Studie der Choreo" (APP_STUDY_QUERY_GUID). */
  studyQueryGuid: string;
  /** The demo `npm run demo <name>` was started for (APP_DEMO): shown when no `?demo` is given. */
  demo: string;
}

export const EMPTY_APP_ENV: AppEnv = {
  brand: '',
  studyQueryGuid: '',
  demo: '',
};

export const APP_ENV = new InjectionToken<AppEnv>('APP_ENV', {
  providedIn: 'root',
  factory: () => EMPTY_APP_ENV,
});

/** What the MVP still needs from `.env`, as hints. Empty when ready. */
export function missingAppEnv(env: AppEnv): string[] {
  const missing: string[] = [];
  if (!env.studyQueryGuid.trim()) missing.push('APP_STUDY_QUERY_GUID in .env');
  return missing;
}
