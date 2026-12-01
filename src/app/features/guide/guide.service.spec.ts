import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import type {
  EndReason,
  InventoryResetOutcome,
  SessionResponse,
  SseFrame,
} from '../../leanscope/agent-server.types';
import { LeanScopeConnectionService } from '../../leanscope/leanscope-connection.service';
import type { SessionState } from '../../leanscope/leanscope-session.service';
import { SupportWidget } from '../../leanscope/ui/support-widget';
import { GUIDE_SESSION_FACTORY, GuideService } from './guide.service';

function setup(options: { gone?: string; resets?: InventoryResetOutcome[]; attached?: string } = {}) {
  const resets = [...(options.resets ?? [])];
  const state = signal<SessionState>('idle');
  const endReason = signal<EndReason | null>(null);
  // The top of the session's `choreo` stack, as the agent server reports it.
  const runningChoreo = signal<string | null>(null);
  const sessionOf = signal<SessionResponse | null>(null);
  const listeners: ((frame: SseFrame) => void)[] = [];
  let started = 0;
  const session = {
    state,
    endReason,
    runningChoreo,
    session: sessionOf,
    pendingQuestion: signal(null),
    start: vi.fn(async (overrides?: { choreoScenarioGuid?: string; sessionScenarioGuid?: string }) => {
      started += 1;
      if (options.gone && overrides?.sessionScenarioGuid === options.gone) {
        state.set('error');
        sessionOf.set(null);
        return;
      }
      state.set('working');
      endReason.set(null);
      runningChoreo.set(null);
      sessionOf.set({
        sessionId: '',
        sessionScenarioGuid: overrides?.sessionScenarioGuid ?? `scenario-${started}`,
        sessionToken: `tok-${started}`,
        controllerUrl: '',
        uiUrl: 'https://ui.example/?theme=mindline&themeMode=follow',
        markdown: '',
      });
    }),
    attach: vi.fn(async (token: string) => {
      state.set('waiting');
      sessionOf.set({ sessionId: '', sessionScenarioGuid: '', sessionToken: token, controllerUrl: '', uiUrl: '', markdown: '' });
      return true;
    }),
    resetInventory: vi.fn(async (): Promise<InventoryResetOutcome> => resets.shift() ?? { ok: true, cleared: ['offer'] }),
    sessionConfig: vi.fn(async () => ({ choreoScenarioGuid: options.attached ?? 'entry' })),
    begin: vi.fn(async () => undefined),
    stop: vi.fn(() => {
      state.set('idle');
      sessionOf.set(null);
    }),
    onFrame: vi.fn((listener: (frame: SseFrame) => void) => {
      listeners.push(listener);
      return () => undefined;
    }),
  };
  const widget = { available: true, show: vi.fn(), hide: vi.fn(), anchorTo: vi.fn() };
  const connection = { repositoryId: signal('1'), choreoScenarioGuid: signal('entry') };
  TestBed.configureTestingModule({
    providers: [
      { provide: GUIDE_SESSION_FACTORY, useValue: () => session },
      { provide: SupportWidget, useValue: widget },
      { provide: LeanScopeConnectionService, useValue: connection },
    ],
  });
  const guide = TestBed.inject(GuideService);
  const end = (reason: EndReason) => {
    endReason.set(reason);
    state.set('ended');
    TestBed.tick();
  };
  const frame = (event: string, data: unknown) => listeners.forEach((l) => l({ event, data }));
  /** The session went on into `choreo` (an epic), as its `choreo` frame says. */
  const enter = (choreo: string) => {
    runningChoreo.set(choreo);
    TestBed.tick();
  };
  return { guide, session, widget, end, frame, enter };
}

describe('GuideService', () => {
  beforeEach(() => localStorage.clear());

  it('starts with the first choreo and shows its chat in the widget', async () => {
    const { guide, session, widget } = setup();
    await guide.start();
    TestBed.tick();
    expect(session.start).toHaveBeenCalledWith({ choreoScenarioGuid: 'entry' });
    expect(guide.choreo()).toBe('entry');
    expect(widget.show).toHaveBeenLastCalledWith('tok-1', {
      theme: 'mindline',
      themeMode: 'follow',
      hostSlots: ['brief', 'document', 'screener', 'stimuli', 'moderator', 'participants'],
    });
  });

  it('follows the session into the choreo the agent server continues it in', async () => {
    const { guide, session, enter, end } = setup();
    await guide.start();
    expect(guide.pastFirst()).toBe(false);
    enter('cast');
    expect(guide.choreo()).toBe('cast');
    expect(guide.pastFirst()).toBe(true);
    enter('director');
    expect(guide.choreo()).toBe('director');
    // The agent server carries the session on: the guide never starts another one.
    end('terminal');
    expect(session.start).toHaveBeenCalledTimes(1);
  });

  it('keeps what the Inventory remembers across choreos of the session', async () => {
    const { guide, frame, enter } = setup();
    await guide.start();
    frame('inventory', { rows: [{ facetGuid: 'f', label: 'Moderatorin', values: { 'moderator[0]': 'm1' } }] });
    expect(guide.answers()).toEqual({ moderator: ['m1'] });
    enter('cast');
    expect(guide.answers()).toEqual({ moderator: ['m1'] });
  });

  it('follows an attached session of its entry choreo, and no other', async () => {
    const { guide, session, enter } = setup();
    await guide.attach('given');
    expect(session.begin).toHaveBeenCalled();
    expect(guide.choreo()).toBe('entry');
    enter('cast');
    expect(guide.choreo()).toBe('cast');

    TestBed.resetTestingModule();
    const foreign = setup({ attached: 'other' });
    await foreign.guide.attach('given');
    foreign.enter('cast');
    expect(foreign.guide.choreo()).toBeNull();
  });

  it('hides the widget while suppressed and without a session', async () => {
    const { guide, widget } = setup();
    await guide.start();
    TestBed.tick();
    widget.hide.mockClear();
    guide.suppress(true);
    TestBed.tick();
    expect(widget.hide).toHaveBeenCalled();
    guide.suppress(false);
    TestBed.tick();
    expect(widget.show).toHaveBeenLastCalledWith('tok-1', expect.anything());
    guide.stop();
    TestBed.tick();
    expect(guide.choreo()).toBeNull();
    expect(widget.anchorTo).toHaveBeenLastCalledWith(null);
  });

  it('anchors the widget to a place, and sends it home without one', async () => {
    const { guide, widget } = setup();
    const place = document.createElement('div');
    place.className = 'asked-place';
    document.body.appendChild(place);
    guide.anchor('.asked-place');
    expect(widget.anchorTo).toHaveBeenLastCalledWith(place);
    guide.anchor(null);
    expect(widget.anchorTo).toHaveBeenLastCalledWith(null);
    place.remove();
  });

  it('rejoins the session this browser remembers, wherever the agent server resumes it', async () => {
    const first = setup();
    await first.guide.start();
    first.enter('cast');

    TestBed.resetTestingModule();
    const again = setup();
    await again.guide.start();
    expect(again.session.start).toHaveBeenCalledWith({ choreoScenarioGuid: 'entry', sessionScenarioGuid: 'scenario-1' });
    // The resumed session reports where it stands.
    again.enter('cast');
    expect(again.guide.choreo()).toBe('cast');
    expect(again.guide.pastFirst()).toBe(true);
  });

  it('begins anew when the remembered session is gone, and on restart', async () => {
    const first = setup();
    await first.guide.start();

    TestBed.resetTestingModule();
    const gone = setup({ gone: 'scenario-1' });
    await gone.guide.start();
    expect(gone.session.start).toHaveBeenLastCalledWith({ choreoScenarioGuid: 'entry' });
    expect(gone.guide.choreo()).toBe('entry');

    TestBed.resetTestingModule();
    const fresh = setup();
    await fresh.guide.restart();
    expect(fresh.session.start).toHaveBeenCalledTimes(1);
    expect(fresh.session.start).toHaveBeenCalledWith({ choreoScenarioGuid: 'entry' });
  });

  it('resets the data basis on the live session, then begins anew at the entry choreo', async () => {
    const { guide, session, enter, frame } = setup();
    await guide.start();
    frame('inventory', { rows: [{ coordinate: 'participants', values: ['p1'] }] });
    enter('director');

    expect(await guide.resetData()).toEqual({ ok: true, cleared: ['offer'] });
    expect(session.resetInventory).toHaveBeenCalledTimes(1);
    expect(session.start).toHaveBeenLastCalledWith({ choreoScenarioGuid: 'entry' });
    expect(guide.choreo()).toBe('entry');
    expect(guide.answers()).toEqual({});
  });

  it('starts a session to reset with when none is live, and waits while it is busy', async () => {
    const busy: InventoryResetOutcome = { ok: false, status: 409, code: 'busy' };
    const { guide, session } = setup({ resets: [busy, busy] });
    guide.resetWaitMs = 0;

    expect((await guide.resetData()).ok).toBe(true);
    expect(session.resetInventory).toHaveBeenCalledTimes(3);
    // One session to call the reset on, one for the tour that begins anew.
    expect(session.start).toHaveBeenCalledTimes(2);
  });

  it('leaves everything as it is when the reset is refused', async () => {
    const { guide, session } = setup({ resets: [{ ok: false, status: 404, code: 'no-inventory' }] });
    await guide.start();

    expect(await guide.resetData()).toEqual({ ok: false, status: 404, code: 'no-inventory' });
    expect(session.start).toHaveBeenCalledTimes(1);
    expect(guide.choreo()).toBe('entry');
  });
});
