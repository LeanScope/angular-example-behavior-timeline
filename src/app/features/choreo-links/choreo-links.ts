/**
 * Choreos linked through needs.
 *
 * A need (a LeanScope UserStory) arises at a step of one choreo (`originScenarioStepRef`) and is
 * refined by another choreo (`solvedScenarioRef`): an epic. That is how a follow-up choreo is
 * authored in the repository: no guid in the app's configuration, just a need between two choreos.
 *
 *   🎒 Datengrundlage ── step "Abschluss" ── epic "Gruppendiskussion besetzen" ──▶ 👥 Besetzung
 *
 * The agent server follows these links itself (0.180.0, "epic continuation"): the session goes on
 * into the refining choreo, asks "what next" when there are several ways on, and reports the
 * running choreo in its `choreo` frame. The app does not decide where a session goes; it reads
 * the graph only to offer choreos in Author mode and to name them.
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
      originScenarioStep_ { scenarioRef }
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
          originScenarioStep_?: { scenarioRef?: string | null } | null;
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
      solvedChoreo,
      listIndex: us.listIndex ?? Number.MAX_SAFE_INTEGER,
    });
  }
  return { choreos, links };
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
