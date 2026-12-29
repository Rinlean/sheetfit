import type { CollageDocument } from './types';

export const MAX_HISTORY = 50;

export interface HistoryState {
  past: CollageDocument[];
  present: CollageDocument;
  future: CollageDocument[];
}

export type DocUpdater = CollageDocument | ((prev: CollageDocument) => CollageDocument);

export type HistoryAction =
  | { type: 'commit'; next: DocUpdater }
  | { type: 'commitSnapshot'; before: CollageDocument; after: CollageDocument }
  | { type: 'replace'; next: DocUpdater }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; next: CollageDocument };

function resolveNext(prev: CollageDocument, next: DocUpdater): CollageDocument {
  return typeof next === 'function' ? next(prev) : next;
}

export function createHistoryState(initial: CollageDocument): HistoryState {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'commit': {
      const nextPresent = resolveNext(state.present, action.next);
      if (nextPresent === state.present) return state;
      const nextPast = [...state.past, state.present];
      if (nextPast.length > MAX_HISTORY) {
        nextPast.shift();
      }
      return {
        past: nextPast,
        present: nextPresent,
        future: [],
      };
    }
    case 'commitSnapshot': {
      if (action.before === action.after) return state;
      const nextPast = [...state.past, action.before];
      if (nextPast.length > MAX_HISTORY) {
        nextPast.shift();
      }
      return {
        past: nextPast,
        present: action.after,
        future: [],
      };
    }
    case 'replace': {
      const nextPresent = resolveNext(state.present, action.next);
      if (nextPresent === state.present) return state;
      return {
        ...state,
        present: nextPresent,
      };
    }
    case 'undo': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, MAX_HISTORY),
      };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        past: [...state.past, state.present].slice(-MAX_HISTORY),
        present: next,
        future: state.future.slice(1),
      };
    }
    case 'reset':
      return {
        past: [],
        present: action.next,
        future: [],
      };
    default:
      return state;
  }
}

export function canUndo(state: HistoryState): boolean {
  return state.past.length > 0;
}

export function canRedo(state: HistoryState): boolean {
  return state.future.length > 0;
}
