import { TestBed } from '@angular/core/testing';
import { convertToParamMap, provideRouter, Router, UrlTree, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import { authGuard } from './auth.guard';
import { LeanScopeAuthService } from './leanscope-auth.service';
import { LeanScopeConnectionService, type ConnectionIds } from './leanscope-connection.service';

function check(signedIn: boolean, current: ConnectionIds | null, url = '/x') {
  const connection = { connection: () => current, adopt: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: LeanScopeAuthService, useValue: { signedIn: () => signedIn } },
      { provide: LeanScopeConnectionService, useValue: connection },
    ],
  });
  const router = TestBed.inject(Router);
  const route = { queryParamMap: convertToParamMap(router.parseUrl(url).queryParams) } as ActivatedRouteSnapshot;
  const result = TestBed.runInInjectionContext(() => authGuard(route, { url } as RouterStateSnapshot));
  return { result: result instanceof UrlTree ? router.serializeUrl(result) : result, connection };
}

const CURRENT = { repositoryId: '2449', choreoScenarioGuid: 'entry' };

describe('authGuard', () => {
  it('takes the repository and choreo a link names', () => {
    const { result, connection } = check(true, null, '/?repo=145&choreo=other');
    expect(result).toBe(true);
    expect(connection.adopt).toHaveBeenCalledWith({ repositoryId: '145', choreoScenarioGuid: 'other' });
  });

  it('adds the current connection to a URL without one', () => {
    expect(check(true, CURRENT, '/?view=analysis').result).toBe('/?view=analysis&repo=2449&choreo=entry');
  });

  it('sends a signed-in user without a repository to the login page, to choose one', () => {
    expect(check(true, null).result).toBe('/login?returnUrl=%2Fx');
  });

  it('sends someone not signed in to the login page, with the link to come back to', () => {
    expect(check(false, null, '/?repo=145&choreo=other').result).toBe(
      '/login?returnUrl=%2F%3Frepo%3D145%26choreo%3Dother',
    );
  });

  it('lets a session token through without a login', () => {
    expect(check(false, null, '/x?sessionToken=tok').result).toBe(true);
  });
});
