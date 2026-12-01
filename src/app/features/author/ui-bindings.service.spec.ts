import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { LeanScopeConnectionService } from '../../leanscope/leanscope-connection.service';
import { UiBindingsService } from './ui-bindings.service';

function setup() {
  const repositoryId = signal('2449');
  TestBed.configureTestingModule({
    providers: [{ provide: LeanScopeConnectionService, useValue: { repositoryId } }],
  });
  return { bindings: TestBed.inject(UiBindingsService), repositoryId };
}

describe('UiBindingsService', () => {
  beforeEach(() => localStorage.clear());

  it('binds an element to a choreo, per repository, and keeps it in this browser', () => {
    const { bindings, repositoryId } = setup();
    expect(bindings.choreo('player.play')).toBe('');
    bindings.bind('player.play', ' player ');
    expect(bindings.choreo('player.play')).toBe('player');
    expect(JSON.parse(localStorage.getItem('leanscope-ui-bindings:2449')!)).toEqual({ 'player.play': 'player' });

    repositoryId.set('145');
    expect(bindings.choreo('player.play')).toBe('');
    repositoryId.set('2449');
    expect(bindings.choreo('player.play')).toBe('player');
  });

  it('unbinds with an empty choreo and ignores what it does not know', () => {
    localStorage.setItem('leanscope-ui-bindings:2449', JSON.stringify({ 'study.tab': 'ingest', bogus: 'x' }));
    const { bindings } = setup();
    expect(bindings.bindings()).toEqual({ 'study.tab': 'ingest' });
    bindings.bind('study.tab', '');
    expect(bindings.bindings()).toEqual({});
  });

  it('reads bindings stored under their former ids', () => {
    localStorage.setItem('leanscope-ui-bindings:2449', JSON.stringify({ 'ingest.drop': 'ingest', 'analysis.ask': 'analysis' }));
    expect(setup().bindings.bindings()).toEqual({ 'study.tab': 'ingest', 'analysis.tab': 'analysis' });
  });

  it('binds a slot to a facet key, and back to the default', () => {
    const { bindings } = setup();
    bindings.bindSlot('interview-guide', ' leitfaden ');
    expect(bindings.slotKey('interview-guide')).toBe('leitfaden');
    expect(JSON.parse(localStorage.getItem('leanscope-slot-keys:2449')!)).toEqual({ 'interview-guide': 'leitfaden' });
    bindings.bindSlot('interview-guide', '');
    expect(bindings.slotKeys()).toEqual({});
  });
});
