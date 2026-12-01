import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router, type UrlTree } from '@angular/router';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from './leanscope.config';
import { LeanScopeAuthService } from './leanscope-auth.service';

/** Which repository and entry choreo, by id: what the URL carries (`?repo=…&choreo=…`). */
export interface ConnectionIds {
  repositoryId: string;
  /** The `_guid` of the entry choreo. */
  choreoScenarioGuid: string;
}

/** The repository and entry choreo the signed-in user works with, with names for people. */
export interface LeanScopeConnection extends ConnectionIds {
  repositoryName: string;
  choreoTitle: string;
}

/** A repository the user's login reaches. */
export interface RepositoryChoice {
  id: string;
  name: string;
}

/** A choreo the user can start with. */
export interface ChoreoChoice {
  guid: string;
  title: string;
  /** A small preview image, when the scenario has one. */
  imageUrl?: string;
}

/** The query parameters that carry the connection, so a link or bookmark opens the same place. */
export const REPOSITORY_PARAM = 'repo';
export const CHOREO_PARAM = 'choreo';

/** Pages that are not "inside" a repository: the connection is not written into their URL. */
const OUTSIDE = ['/login', '/setup'];

/** Choreos, and which of them a need names as the scenario that solves it (a follow-up). */
export const ROOT_CHOREOS = `query RootChoreos($repositoryId: Int!) {
  uxmData(repositoryId: $repositoryId) {
    scenarios(where: { type: { eq: Choreo } }) { _guid title image_ { customSizePublicUrls { s } } }
    userStories(where: { solvedScenarioRef: { neq: null } }) { solvedScenarioRef }
  }
}`;

const CHOREO_TITLE = `query ChoreoTitle($repositoryId: Int!, $guid: String!) {
  uxmData(repositoryId: $repositoryId) {
    scenarios(where: { _guid: { eq: $guid } }) { title }
  }
}`;

interface RootChoreosData {
  uxmData?: {
    scenarios?: { _guid: string; title?: string | null; image_?: { customSizePublicUrls?: { s?: string | null } | null } | null }[];
    userStories?: { solvedScenarioRef?: string | null }[];
  };
}

/** The connection a URL names, or null when it names none (both parameters are needed). */
export function connectionIdsOf(url: UrlTree): ConnectionIds | null {
  const repositoryId = String(url.queryParams[REPOSITORY_PARAM] ?? '').trim();
  const choreoScenarioGuid = String(url.queryParams[CHOREO_PARAM] ?? '').trim();
  return /^\d+$/.test(repositoryId) && choreoScenarioGuid ? { repositoryId, choreoScenarioGuid } : null;
}

/** `url` with the connection in its query parameters (other parameters stay). */
export function withConnection(url: UrlTree, ids: ConnectionIds): UrlTree {
  url.queryParams = {
    ...url.queryParams,
    [REPOSITORY_PARAM]: ids.repositoryId,
    [CHOREO_PARAM]: ids.choreoScenarioGuid,
  };
  return url;
}

/**
 * Which repository and entry choreo the signed-in user works with.
 *
 * The URL is where it lives (`?repo=<id>&choreo=<guid>`), so a link or a bookmark opens the same
 * repository and choreo for whoever has access to it. The login page writes it there,
 * `authGuard` reads it from there, and while the app runs it is kept in memory and put back into
 * a URL that lost it (an app link without the parameters). Nothing is stored in the browser.
 *
 *   repositories()        → GET /api/v1/repositories (Bearer): the repositories the login reaches
 *   rootChoreos(repo)     → POST /api/v1/queries?repositoryId=… (Bearer): the choreos no need
 *                           follows up on, i.e. where a user starts
 *
 * `LEANSCOPE_REPOSITORY_ID` and `LEANSCOPE_CHOREO_SCENARIO_GUID` in `.env` are only preselected
 * on the login page (`defaults`).
 */
@Injectable({ providedIn: 'root' })
export class LeanScopeConnectionService {
  private readonly config = inject(LEANSCOPE_CONFIG);
  private readonly fetch = inject(LEANSCOPE_FETCH);
  private readonly auth = inject(LeanScopeAuthService);
  private readonly router = inject(Router);

  private readonly ids = signal<ConnectionIds | null>(null);
  private readonly names = signal<{ repositoryName: string; choreoTitle: string } | null>(null);

  /** The connection of the signed-in user, or null (not signed in, or none chosen). */
  readonly connection = computed<LeanScopeConnection | null>(() => {
    const ids = this.ids();
    if (!ids || !this.auth.signedIn()) return null;
    return {
      ...ids,
      repositoryName: this.names()?.repositoryName ?? `#${ids.repositoryId}`,
      choreoTitle: this.names()?.choreoTitle ?? ids.choreoScenarioGuid,
    };
  });
  readonly connected = computed(() => this.connection() !== null);
  /** The connected repository's id, or ''. */
  readonly repositoryId = computed(() => this.connection()?.repositoryId ?? '');
  /** The entry choreo's `_guid`, or ''. */
  readonly choreoScenarioGuid = computed(() => this.connection()?.choreoScenarioGuid ?? '');

  constructor() {
    // An app link without the parameters keeps the connection: they are put back in place.
    const subscription = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.keepInUrl(event.urlAfterRedirects);
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
    // Opened from a link: look up the names to show.
    effect(() => {
      const ids = this.ids();
      if (ids && this.auth.signedIn() && !this.names()) untracked(() => void this.describe(ids));
    });
  }

  /** What the login page preselects (from `.env`, if set). */
  get defaults(): { repositoryId: string; choreoScenarioGuid: string } {
    return {
      repositoryId: this.config.repositoryId?.trim() ?? '',
      choreoScenarioGuid: this.config.choreoScenarioGuid?.trim() ?? '',
    };
  }

  /** The connection the URL names, with names when the caller knows them (the login page). */
  adopt(ids: ConnectionIds, names?: { repositoryName: string; choreoTitle: string }): void {
    const current = this.ids();
    const same =
      current?.repositoryId === ids.repositoryId && current.choreoScenarioGuid === ids.choreoScenarioGuid;
    if (!same) {
      this.ids.set({ ...ids });
      this.names.set(null);
    }
    if (names) this.names.set(names);
  }

  disconnect(): void {
    this.ids.set(null);
    this.names.set(null);
  }

  async repositories(): Promise<RepositoryChoice[]> {
    const res = await this.call('repositories');
    const body = (await res.json()) as { repositories?: { id: number; name: string }[] };
    return (body.repositories ?? []).map((repo) => ({ id: String(repo.id), name: repo.name }));
  }

  async rootChoreos(repositoryId: string): Promise<ChoreoChoice[]> {
    return rootChoreosOf(await this.query<RootChoreosData>(repositoryId, ROOT_CHOREOS));
  }

  private keepInUrl(url: string): void {
    const ids = this.ids();
    const tree = this.router.parseUrl(url);
    const path = url.split(/[?#]/)[0];
    if (!ids || connectionIdsOf(tree) || OUTSIDE.some((p) => path.startsWith(p))) return;
    if (tree.queryParams['sessionToken']) return;
    void this.router.navigateByUrl(withConnection(tree, ids), { replaceUrl: true });
  }

  /** Looks up the repository's name and the choreo's title (for the header). */
  private async describe(ids: ConnectionIds): Promise<void> {
    try {
      const [repos, data] = await Promise.all([
        this.repositories(),
        this.query<{ uxmData?: { scenarios?: { title?: string | null }[] } }>(ids.repositoryId, CHOREO_TITLE, {
          guid: ids.choreoScenarioGuid,
        }),
      ]);
      const current = this.ids();
      if (current?.repositoryId !== ids.repositoryId || current.choreoScenarioGuid !== ids.choreoScenarioGuid) return;
      if (this.names()) return;
      this.names.set({
        repositoryName: repos.find((r) => r.id === ids.repositoryId)?.name ?? `#${ids.repositoryId}`,
        choreoTitle: data?.uxmData?.scenarios?.[0]?.title?.trim() || ids.choreoScenarioGuid,
      });
    } catch {
      // The ids stay what the header shows.
    }
  }

  private async query<T>(repositoryId: string, document: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await this.call(`queries?repositoryId=${encodeURIComponent(repositoryId.trim())}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: document, variables }),
    });
    const body = (await res.json()) as { data?: T; errors?: { message?: string }[] };
    if (body.errors?.length) throw new Error(body.errors.map((e) => e.message ?? 'unknown error').join('; '));
    return body.data as T;
  }

  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    const base = this.config.agentServerUrl.replace(/\/+$/, '');
    const bearer = await this.auth.bearer();
    const res = await this.fetch(`${base}/api/v1/${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${bearer}` },
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`The agent server did not answer (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`);
    }
    return res;
  }
}

/** The choreos no need names as `solvedScenarioRef`, sorted by title. */
export function rootChoreosOf(data: RootChoreosData | undefined): ChoreoChoice[] {
  const followUps = new Set(
    (data?.uxmData?.userStories ?? []).map((us) => us.solvedScenarioRef?.trim()).filter(Boolean),
  );
  return (data?.uxmData?.scenarios ?? [])
    .filter((scenario) => !followUps.has(scenario._guid))
    .map((scenario) => ({
      guid: scenario._guid,
      title: scenario.title?.trim() || scenario._guid,
      ...(scenario.image_?.customSizePublicUrls?.s ? { imageUrl: scenario.image_.customSizePublicUrls.s } : {}),
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}
