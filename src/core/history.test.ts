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

  it('supports functional commit updaters and commitSnapshot without stale overwrites', () => {
    let state = createHistoryState(docWithMargin(8));
    state = historyReducer(state, {
      type: 'commit',
      next: (prev) => ({ ...prev, style: { ...prev.style, marginMm: prev.style.marginMm + 4 } }),
    });
    expect(state.present.style.marginMm).toBe(12);
    expect(state.past).toHaveLength(1);

    // No-op functional update returns identical state
    const same = historyReducer(state, { type: 'commit', next: (prev) => prev });
    expect(same).toBe(state);

    // Live replace followed by commitSnapshot records a single undo entry from pre-drag state
    const beforeDrag = state.present;
    state = historyReducer(state, {
      type: 'replace',
      next: (prev) => ({ ...prev, style: { ...prev.style, gapMm: 10 } }),
    });
    expect(state.past).toHaveLength(1);
    state = historyReducer(state, {
      type: 'commitSnapshot',
      before: beforeDrag,
      after: state.present,
    });
    expect(state.past).toHaveLength(2);
    state = historyReducer(state, { type: 'undo' });
    expect(state.present.style.gapMm).toBe(beforeDrag.style.gapMm);
  });
});
