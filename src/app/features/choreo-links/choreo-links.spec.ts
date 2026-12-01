import { chainFrom, choreoGraphOf, nextChoreo, reachableFrom, type ChoreoLinksData } from './choreo-links';

const ENTRY = 'entry-choreo';
const DIRECTOR = 'director-choreo';
const PLAYER = 'player-choreo';
const NEXT_TURN = 'next-turn-choreo';

/** Shaped like repository 2449: 🎒 → (need at its end step) → 🎬. */
const DATA: ChoreoLinksData = {
  uxmData: {
    scenarios: [
      { _guid: ENTRY, title: '🎒 Datengrundlage' },
      { _guid: DIRECTOR, title: '🎬 Regie' },
      { _guid: PLAYER, title: '▶️ Player' },
      { _guid: NEXT_TURN, title: '🎬 Nächster Turn' },
    ],
    userStories: [
      {
        _guid: 'need-player',
        userNeed: 'Die Aufnahme anhören',
        listIndex: 1,
        originScenarioStepRef: 'step-middle',
        originScenarioStep_: { scenarioRef: ENTRY, successorRefs: ['step-end'] },
        solvedScenarioRef: PLAYER,
      },
      {
        _guid: 'need-first-turn',
        title: 'Ersten Turn erzeugen',
        listIndex: 14,
        originScenarioRef: ENTRY,
        originScenarioStepRef: 'step-end',
        originScenarioStep_: { scenarioRef: ENTRY, successorRefs: [] },
        solvedScenarioRef: DIRECTOR,
      },
      {
        _guid: 'need-next-turn',
        originScenarioRef: DIRECTOR,
        solvedScenarioRef: NEXT_TURN,
      },
      // Loops back: must not make the chain endless.
      { _guid: 'need-loop', originScenarioRef: NEXT_TURN, solvedScenarioRef: DIRECTOR },
      // Not a link: solved by something that is no choreo of the repository.
      { _guid: 'need-elsewhere', originScenarioRef: ENTRY, solvedScenarioRef: 'unknown' },
      // Not a link: no origin.
      { _guid: 'need-floating', solvedScenarioRef: PLAYER },
    ],
  },
};

describe('choreos linked through needs', () => {
  const { choreos, links } = choreoGraphOf(DATA);

  it('keeps only needs between two choreos of the repository', () => {
    expect(choreos.map((c) => c.guid)).toEqual([ENTRY, DIRECTOR, PLAYER, NEXT_TURN]);
    expect(links.map((l) => l.needGuid)).toEqual(['need-player', 'need-first-turn', 'need-next-turn', 'need-loop']);
    expect(links.find((l) => l.needGuid === 'need-player')?.label).toBe('Die Aufnahme anhören');
  });

  it('follows the need at an end step before an earlier one', () => {
    expect(nextChoreo(links, ENTRY)).toBe(DIRECTOR);
    expect(nextChoreo(links, DIRECTOR)).toBe(NEXT_TURN);
    expect(nextChoreo(links, PLAYER)).toBeNull();
    expect(nextChoreo(links, null)).toBeNull();
  });

  it('chains from the entry without repeating a choreo', () => {
    expect(chainFrom(links, ` ${ENTRY} `)).toEqual([ENTRY, DIRECTOR, NEXT_TURN]);
    expect(chainFrom(links, '')).toEqual([]);
    expect(chainFrom([], ENTRY)).toEqual([ENTRY]);
  });

  it('reaches every choreo a need leads to, the entry first', () => {
    expect(reachableFrom(links, ENTRY)).toEqual([ENTRY, PLAYER, DIRECTOR, NEXT_TURN]);
  });
});
