import { TestBed } from '@angular/core/testing';
import { DiscussionUiState } from './discussion-ui.state';

describe('DiscussionUiState markers', () => {
  let ui: DiscussionUiState;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [DiscussionUiState] });
    ui = TestBed.inject(DiscussionUiState);
  });

  it('places one marker, replacing the others', () => {
    ui.addMarker(10);
    ui.addMarker(20);
    ui.placeMarker(5);
    expect(ui.markers()).toEqual([5]);
  });

  it('adds markers sorted, once per moment, never before the start', () => {
    ui.addMarker(30);
    ui.addMarker(10);
    ui.addMarker(10.05);
    ui.addMarker(-3);
    expect(ui.markers()).toEqual([0, 10, 30]);
  });

  it('removes a marker and resets cursor and markers', () => {
    ui.addMarker(10);
    ui.addMarker(30);
    ui.removeMarker(10);
    expect(ui.markers()).toEqual([30]);
    ui.cursorTime.set(42);
    ui.resetPosition();
    expect(ui.cursorTime()).toBe(0);
    expect(ui.markers()).toEqual([]);
  });
});
