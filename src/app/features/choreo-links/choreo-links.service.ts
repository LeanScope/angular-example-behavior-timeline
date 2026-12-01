import { Injectable, computed, inject, signal } from '@angular/core';
import { LeanScopeConnectionService } from '../../leanscope/leanscope-connection.service';
import { RepositoryResourcesService } from '../../leanscope/repository-resources.service';
import {
  CHOREO_LINKS,
  chainFrom,
  choreoGraphOf,
  nextChoreo,
  reachableFrom,
  type ChoreoGraph,
  type ChoreoInfo,
  type ChoreoLinksData,
} from './choreo-links';

const EMPTY: ChoreoGraph = { choreos: [], links: [] };

/**
 * The choreos of the connected repository and the needs that link them (see `choreo-links.ts`).
 * Loaded once per repository; `load()` may be called as often as needed.
 */
@Injectable({ providedIn: 'root' })
export class ChoreoLinksService {
  private readonly connection = inject(LeanScopeConnectionService);
  private readonly repository = inject(RepositoryResourcesService);

  private readonly graph = signal<ChoreoGraph>(EMPTY);
  private loaded: { repositoryId: string; done: Promise<void> } | null = null;

  /** Every choreo of the repository. */
  readonly choreos = computed(() => this.graph().choreos);
  /** The connected entry choreo, then each one that follows it through a need. */
  readonly chain = computed(() => chainFrom(this.graph().links, this.connection.choreoScenarioGuid()));
  /** Every choreo reachable from the entry through needs, the entry first. */
  readonly reachable = computed(() =>
    reachableFrom(this.graph().links, this.connection.choreoScenarioGuid()),
  );

  /** Loads the graph of the connected repository (once). A failed load leaves it empty. */
  load(): Promise<void> {
    const repositoryId = this.connection.repositoryId();
    if (this.loaded?.repositoryId === repositoryId) return this.loaded.done;
    this.graph.set(EMPTY);
    const done = repositoryId && this.repository.available
      ? this.repository
          .query<ChoreoLinksData>(CHOREO_LINKS)
          .then((data) => {
            if (this.connection.repositoryId() === repositoryId) this.graph.set(choreoGraphOf(data));
          })
          .catch((err: unknown) => {
            console.warn('[choreo-links] could not load the needs between choreos', err);
            this.loaded = null;
          })
      : Promise.resolve();
    this.loaded = { repositoryId, done };
    return done;
  }

  /** The choreo that follows `choreo` through a need, or null. */
  next(choreo: string | null): string | null {
    return nextChoreo(this.graph().links, choreo);
  }

  /** A choreo's title, or its guid. */
  title(guid: string): string {
    return this.graph().choreos.find((c: ChoreoInfo) => c.guid === guid)?.title ?? guid;
  }
}
