import { describe, expect, it } from 'vitest';
import { MAX_HISTORY, canRedo, canUndo, createHistoryState, historyReducer } from './history';
import { INITIAL_DOCUMENT, type CollageDocument } from './types';

function docWithMargin(marginMm: number): CollageDocument {
  return {
    ...INITIAL_DOCUMENT,
    style: { ...INITIAL_DOCUMENT.style, marginMm },
  };
}

describe('historyReducer', () => {
  it('supports commit, undo, redo, and truncates future branch on new commit', () => {
    let state = createHistoryState(docWithMargin(8));
    expect(canUndo(state)).toBe(false);
    expect(canRedo(state)).toBe(false);

    state = historyReducer(state, { type: 'commit', next: docWithMargin(12) });
    state = historyReducer(state, { type: 'commit', next: docWithMargin(16) });
    expect(state.present.style.marginMm).toBe(16);
    expect(canUndo(state)).toBe(true);

    state = historyReducer(state, { type: 'undo' });
    expect(state.present.style.marginMm).toBe(12);
    expect(canRedo(state)).toBe(true);

    state = historyReducer(state, { type: 'commit', next: docWithMargin(20) });
    expect(state.present.style.marginMm).toBe(20);
    expect(canRedo(state)).toBe(false);

    state = historyReducer(state, { type: 'undo' });
    expect(state.present.style.marginMm).toBe(12);
  });

  it('caps past stack at MAX_HISTORY', () => {
    let state = createHistoryState(docWithMargin(0));
    for (let i = 1; i <= MAX_HISTORY + 15; i++) {
      state = historyReducer(state, { type: 'commit', next: docWithMargin(i) });
    }
    expect(state.past.length).toBe(MAX_HISTORY);
    expect(state.present.style.marginMm).toBe(MAX_HISTORY + 15);
  });
});
