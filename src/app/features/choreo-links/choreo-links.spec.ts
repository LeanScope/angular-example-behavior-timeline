import { choreoGraphOf, reachableFrom, type ChoreoLinksData } from './choreo-links';

const ENTRY = 'entry-choreo';
const DIRECTOR = 'director-choreo';
const PLAYER = 'player-choreo';
const NEXT_TURN = 'next-turn-choreo';

/** Shaped like repository 2449: 🎒 → (epic at its end step) → 🎬. */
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
        originScenarioStep_: { scenarioRef: ENTRY },
        solvedScenarioRef: PLAYER,
      },
      {
        _guid: 'need-first-turn',
        title: 'Ersten Turn erzeugen',
        listIndex: 14,
        originScenarioRef: ENTRY,
        originScenarioStepRef: 'step-end',
        originScenarioStep_: { scenarioRef: ENTRY },
        solvedScenarioRef: DIRECTOR,
      },
      {
        _guid: 'need-next-turn',
        originScenarioRef: DIRECTOR,
        originScenarioStepRef: 'director-end',
        originScenarioStep_: { scenarioRef: DIRECTOR },
        solvedScenarioRef: NEXT_TURN,
      },
      // Loops back: must not make the walk endless.
      {
        _guid: 'need-loop',
        originScenarioRef: NEXT_TURN,
        originScenarioStepRef: 'next-turn-end',
        originScenarioStep_: { scenarioRef: NEXT_TURN },
        solvedScenarioRef: DIRECTOR,
      },
      // No origin step: still relates the two choreos.
      { _guid: 'need-related', originScenarioRef: DIRECTOR, solvedScenarioRef: PLAYER },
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
    expect(links.map((l) => l.needGuid)).toEqual([
      'need-player',
      'need-first-turn',
      'need-next-turn',
      'need-loop',
      'need-related',
    ]);
    expect(links.find((l) => l.needGuid === 'need-player')?.label).toBe('Die Aufnahme anhören');
  });

  it('reaches every choreo a need leads to, the entry first', () => {
    expect(reachableFrom(links, ENTRY)).toEqual([ENTRY, PLAYER, DIRECTOR, NEXT_TURN]);
    expect(reachableFrom(links, DIRECTOR)).toEqual([DIRECTOR, NEXT_TURN, PLAYER]);
  });
});
