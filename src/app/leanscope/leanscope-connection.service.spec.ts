import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from './leanscope.config';
import { LeanScopeAuthService } from './leanscope-auth.service';
import { provideRouter, Router } from '@angular/router';
import {
  LeanScopeConnectionService,
  connectionIdsOf,
  rootChoreosOf,
  withConnection,
} from './leanscope-connection.service';

@Component({ template: '' })
class Blank {}

const SERVER = 'https://agents.example';
const CONNECTION = {
  repositoryId: '2449',
  repositoryName: 'Stadtwerke',
  choreoScenarioGuid: 'entry',
  choreoTitle: '🎒 Datengrundlage',
};

function setup(email = 'a@example.com') {
  const signedIn = signal(true);
  const currentEmail = signal(email);
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === `${SERVER}/api/v1/repositories`) {
      return Response.json({ repositories: [{ id: 2449, name: 'Stadtwerke' }] });
    }
    if (url === `${SERVER}/api/v1/queries?repositoryId=2449`) {
      expect(JSON.parse(String(init?.body)).query).toContain('RootChoreos');
      return Response.json({
        data: {
          uxmData: {
            scenarios: [{ _guid: 'entry', title: '🎒 Datengrundlage' }, { _guid: 'director', title: '🎬 Regie' }],
            userStories: [{ solvedScenarioRef: 'director' }],
          },
        },
      });
    }
    return new Response('nope', { status: 404 });
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', component: Blank }]),
      { provide: LEANSCOPE_CONFIG, useValue: { agentServerUrl: `${SERVER}/`, repositoryId: '2449', choreoScenarioGuid: 'entry' } },
      { provide: LEANSCOPE_FETCH, useValue: fetchFn },
      {
        provide: LeanScopeAuthService,
        useValue: { signedIn, email: currentEmail, bearer: async () => 'login-jwt' },
      },
    ],
  });
  return { service: TestBed.inject(LeanScopeConnectionService), fetchFn, signedIn, currentEmail };
}

describe('LeanScopeConnectionService', () => {
  beforeEach(() => localStorage.clear());

  it('lists the repositories the login reaches, with the login as Bearer', async () => {
    const { service, fetchFn } = setup();
    expect(await service.repositories()).toEqual([{ id: '2449', name: 'Stadtwerke' }]);
    expect((fetchFn.mock.calls[0][1]?.headers as Record<string, string>)['Authorization']).toBe('Bearer login-jwt');
  });

  it('offers only the choreos no need follows up on', async () => {
    const { service } = setup();
    expect(await service.rootChoreos('2449')).toEqual([{ guid: 'entry', title: '🎒 Datengrundlage' }]);
  });

  it('holds the connection for a signed-in user only, and forgets it on disconnect', () => {
    const { service, signedIn } = setup();
    service.adopt({ repositoryId: '2449', choreoScenarioGuid: 'entry' }, { repositoryName: 'Stadtwerke', choreoTitle: '🎒 Datengrundlage' });
    expect(service.connection()).toEqual(CONNECTION);
    signedIn.set(false);
    expect(service.connected()).toBe(false);
    signedIn.set(true);
    service.disconnect();
    expect(service.connection()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('reads and writes the connection as URL parameters, keeping the others', () => {
    setup();
    const router = TestBed.inject(Router);
    expect(connectionIdsOf(router.parseUrl('/?repo=2449&choreo=entry&view=analysis'))).toEqual({
      repositoryId: '2449',
      choreoScenarioGuid: 'entry',
    });
    expect(connectionIdsOf(router.parseUrl('/?repo=abc&choreo=entry'))).toBeNull();
    expect(connectionIdsOf(router.parseUrl('/?repo=2449'))).toBeNull();
    const url = withConnection(router.parseUrl('/?view=analysis'), { repositoryId: '2449', choreoScenarioGuid: 'entry' });
    expect(router.serializeUrl(url)).toBe('/?view=analysis&repo=2449&choreo=entry');
  });

  it('puts the connection back into an app URL that lost it, but not on the login page', async () => {
    const { service } = setup();
    const router = TestBed.inject(Router);
    service.adopt({ repositoryId: '2449', choreoScenarioGuid: 'entry' });
    await router.navigateByUrl('/?view=analysis');
    await vi.waitFor(() => expect(router.url).toBe('/?view=analysis&repo=2449&choreo=entry'));
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/login');
  });

  it('preselects the build settings', () => {
    expect(setup().service.defaults).toEqual({ repositoryId: '2449', choreoScenarioGuid: 'entry' });
  });

  it('sorts root choreos by title and takes a small image', () => {
    expect(
      rootChoreosOf({
        uxmData: {
          scenarios: [
            { _guid: 'b', title: 'Beta', image_: { customSizePublicUrls: { s: 'https://img/b.png' } } },
            { _guid: 'a', title: null },
          ],
          userStories: [{ solvedScenarioRef: null }],
        },
      }),
    ).toEqual([
      { guid: 'a', title: 'a' },
      { guid: 'b', title: 'Beta', imageUrl: 'https://img/b.png' },
    ]);
  });
});
