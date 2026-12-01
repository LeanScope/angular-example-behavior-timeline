/**
 * Choreos linked through needs.
 *
 * A need (a LeanScope UserStory) arises at a step of one choreo (`originScenarioStepRef`) and is
 * solved by another choreo (`solvedScenarioRef`). That is how a follow-up choreo is authored in
 * the repository: no guid in the app's configuration, just a need between two choreos.
 *
 *   🎒 Datengrundlage ── step "Abschluss" ── need "Ersten Turn erzeugen" ──▶ 🎬 Regie
 */

/** One need that leads from a step of a choreo to the choreo that solves it. */
export interface NeedLink {
  needGuid: string;
  /** What the need says, for people (title, else its userNeed text). */
  label: string;
  /** The choreo the need arises in. */
  originChoreo: string;
  /** The step it arises at, or '' when only the choreo is named. */
  originStep: string;
  /** The origin step is an end of its choreo (no successors): the need is what comes after it. */
  atEnd: boolean;
  /** The choreo that solves the need. */
  solvedChoreo: string;
  listIndex: number;
}

export interface ChoreoInfo {
  guid: string;
  title: string;
}

export interface ChoreoGraph {
  choreos: ChoreoInfo[];
  links: NeedLink[];
}

/** The choreos of a repository and the needs that link them. */
export const CHOREO_LINKS = `query ChoreoLinks($repositoryId: Int!) {
  uxmData(repositoryId: $repositoryId) {
    scenarios(where: { type: { eq: Choreo } }) { _guid title }
    userStories(where: { solvedScenarioRef: { neq: null } }) {
      _guid title userNeed listIndex
      originScenarioRef originScenarioStepRef
      originScenarioStep_ { scenarioRef successorRefs }
      solvedScenarioRef
    }
  }
}`;

export interface ChoreoLinksData {
  uxmData?: {
    scenarios?: { _guid: string; title?: string | null }[] | null;
    userStories?:
      | {
          _guid: string;
          title?: string | null;
          userNeed?: string | null;
          listIndex?: number | null;
          originScenarioRef?: string | null;
          originScenarioStepRef?: string | null;
          originScenarioStep_?: { scenarioRef?: string | null; successorRefs?: string[] | null } | null;
          solvedScenarioRef?: string | null;
        }[]
      | null;
  };
}

/** The graph from the query's data: only needs between two choreos of the repository count. */
export function choreoGraphOf(data: ChoreoLinksData | undefined): ChoreoGraph {
  const choreos = (data?.uxmData?.scenarios ?? []).map((s) => ({
    guid: s._guid,
    title: s.title?.trim() || s._guid,
  }));
  const known = new Set(choreos.map((c) => c.guid));
  const links: NeedLink[] = [];
  for (const us of data?.uxmData?.userStories ?? []) {
    const solvedChoreo = us.solvedScenarioRef?.trim() ?? '';
    const originChoreo = (us.originScenarioStep_?.scenarioRef ?? us.originScenarioRef ?? '').trim();
    if (!known.has(solvedChoreo) || !known.has(originChoreo) || solvedChoreo === originChoreo) continue;
    links.push({
      needGuid: us._guid,
      label: us.title?.trim() || us.userNeed?.trim() || us._guid,
      originChoreo,
      originStep: us.originScenarioStepRef?.trim() ?? '',
      atEnd: !!us.originScenarioStep_ && (us.originScenarioStep_.successorRefs ?? []).length === 0,
      solvedChoreo,
      listIndex: us.listIndex ?? Number.MAX_SAFE_INTEGER,
    });
  }
  return { choreos, links };
}

/**
 * The choreo that follows `choreo` when it reached its end: the one solving a need that arises
 * in it. A need at an end step comes first, then the authored order (listIndex). Null: none.
 */
export function nextChoreo(links: readonly NeedLink[], choreo: string | null): string | null {
  if (!choreo) return null;
  const candidates = links
    .filter((link) => link.originChoreo === choreo)
    .sort((a, b) => Number(b.atEnd) - Number(a.atEnd) || a.listIndex - b.listIndex);
  return candidates[0]?.solvedChoreo ?? null;
}

/** The row of choreos the guide runs: the entry, then each `nextChoreo`, without repeats. */
export function chainFrom(links: readonly NeedLink[], entry: string): string[] {
  const chain: string[] = [];
  for (let choreo: string | null = entry.trim() || null; choreo && !chain.includes(choreo); ) {
    chain.push(choreo);
    choreo = nextChoreo(links, choreo);
  }
  return chain;
}

/** Every choreo reachable from `entry` through needs (the entry first), breadth first. */
export function reachableFrom(links: readonly NeedLink[], entry: string): string[] {
  const seen = entry.trim() ? [entry.trim()] : [];
  for (let i = 0; i < seen.length; i++) {
    for (const link of links) {
      if (link.originChoreo === seen[i] && !seen.includes(link.solvedChoreo)) seen.push(link.solvedChoreo);
    }
  }
  return seen;
}
