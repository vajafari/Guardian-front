import { useMemo, useState } from 'react';
import isEqual from 'lodash/isEqual';

interface History<T> {
  past: readonly T[];
  present: T;
  future: readonly T[];
  /** The step name that the last change was made with. */
  step?: string;
}

/**
 * A state whose changes the user can undo and redo.
 * - `change` makes a step that can be undone. Changes that follow each other with the same step name are undone together, for example the
 *   letters that are typed into one text box.
 * - `adjust` changes the state without making a step.
 * - `forget` keeps the state as it is, but the changes that were made until now can no longer be undone or redone.
 */
export function useUndoableState<T>(initial: () => T) {
  const [{ present }, setHistory] = useState<History<T>>(() => ({ past: [], present: initial(), future: [] }));
  const actions = useMemo(() => ({
    change(transform: (current: T) => T, step?: string) {
      setHistory((history) => {
        const { past, present: current } = history;
        const next = transform(current);
        if (isEqual(next, current)) return history;
        const belongsToLastStep = step !== undefined && step === history.step;
        return { past: belongsToLastStep ? past : [...past, current], present: next, future: [], step };
      });
    },
    adjust(transform: (current: T) => T) {
      setHistory((history) => ({ ...history, present: transform(history.present) }));
    },
    undo() {
      setHistory((history) => {
        const { past, present: current, future } = history;
        return past.length ? { past: past.slice(0, -1), present: past[past.length - 1], future: [current, ...future] } : history;
      });
    },
    redo() {
      setHistory((history) => {
        const { past, present: current, future } = history;
        return future.length ? { past: [...past, current], present: future[0], future: future.slice(1) } : history;
      });
    },
    forget() {
      setHistory(({ present: current }) => ({ past: [], present: current, future: [] }));
    },
  }), []);
  return { state: present, ...actions };
}
