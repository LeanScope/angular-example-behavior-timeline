import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { LeanScopeAuthService } from './leanscope-auth.service';
import { LeanScopeConnectionService, connectionIdsOf, withConnection } from './leanscope-connection.service';

/**
 * Lets a signed-in user through to a repository and choreo, and sends everyone else to
 * `/login?returnUrl=…` (which asks for the login, then for the repository and choreo).
 *
 * The repository and choreo come from the URL (`?repo=…&choreo=…`), so a shared link opens the
 * same place; a URL without them gets the ones the app is connected to.
 *
 * A URL with `?sessionToken=…` passes without a login: the app then only follows a session
 * someone else created, and that token authorizes every session route.
 */
export const authGuard: CanActivateFn = (route, state) => {
  if (route.queryParamMap.get('sessionToken')?.trim()) return true;
  const router = inject(Router);
  const toLogin = router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  if (!inject(LeanScopeAuthService).signedIn()) return toLogin;
  const connection = inject(LeanScopeConnectionService);

  const url = router.parseUrl(state.url);
  const named = connectionIdsOf(url);
  if (named) {
    connection.adopt(named);
    return true;
  }
  const current = connection.connection();
  return current ? withConnection(url, current) : toLogin;
};
