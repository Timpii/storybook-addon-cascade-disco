import { useState } from 'react';
import type { AnimationSettings } from './animation.ts';
import { DEFAULT_ANIMATION } from './animation.ts';
import { BUILTIN_BY_NAME } from './builtins.ts';
import type { PanelProps } from './Panel.tsx';
import type { ResolvedSettings, Sparse } from './settings.ts';
import {
  editValues,
  withEnabled,
  withFormControls,
  withItem,
  withoutVariable,
} from './settings.ts';

export interface Store {
  /** The newest animation settings, including a change that has not come back yet. */
  animation: () => AnimationSettings;
  /** The newest settings resolved over the defaults, as the checkboxes should show them. */
  current: () => ResolvedSettings;
  /** The newest settings, including writes that have not come back yet. */
  latest: () => Sparse;
  setAnimation: (next: AnimationSettings) => void;
  /** Stores the settings; undefined goes back to the defaults. */
  write: (next: Sparse | undefined) => void;
}

type Handlers = Pick<
  PanelProps,
  | 'onAddVariable'
  | 'onAnimation'
  | 'onRemoveVariable'
  | 'onReset'
  | 'onToggleAnimation'
  | 'onToggleFormControls'
  | 'onToggleItem'
  | 'onToggleMaster'
  | 'onUndoReset'
  | 'onValues'
>;

/**
 * The popover's handlers, for the toolbar and for the stories alike. A reset can be
 * undone until the next change.
 */
export function usePanelHandlers({
  animation,
  current,
  latest,
  setAnimation,
  write,
}: Readonly<Store>): Handlers {
  const [undo, setUndo] = useState<{ animation: AnimationSettings; sparse: Sparse }>();
  const change = (next: Sparse) => {
    setUndo(undefined);
    write(next);
  };
  return {
    onAddVariable: (name) =>
      change(
        withItem(latest(), 'variables', name, { active: null, on: true, values: [] }),
      ),
    onAnimation: (patch) => {
      setUndo(undefined);
      setAnimation({ ...animation(), ...patch });
    },
    onRemoveVariable: (name) => change(withoutVariable(latest(), name)),
    onReset: () => {
      setUndo({ animation: animation(), sparse: latest() });
      setAnimation(DEFAULT_ANIMATION);
      write(undefined);
    },
    // Switches flip the newest state, not the rendered one: two quick clicks come before
    // the first change is back, and the second must undo the first.
    onToggleAnimation: () => {
      setUndo(undefined);
      setAnimation({ ...animation(), on: !animation().on });
    },
    onToggleFormControls: () =>
      change(withFormControls(latest(), !current().formControls)),
    onToggleItem: (kind, name) =>
      change(withItem(latest(), kind, name, { on: !current()[kind][name]?.on })),
    onToggleMaster: () => change(withEnabled(latest(), !current().enabled)),
    onUndoReset:
      undo &&
      (() => {
        // Everything comes back except a running animation: starting it again stays the
        // user's own step.
        setAnimation({ ...undo.animation, on: false });
        write(undo.sparse);
        setUndo(undefined);
      }),
    // Like the checkboxes, value edits apply to the newest state: a second edit made
    // before the first is back must keep it.
    onValues: (kind, name, edit) => {
      const item = current()[kind][name];
      if (!item) {
        // A variable removed in the meantime.
        return;
      }
      const order =
        kind === 'properties'
          ? BUILTIN_BY_NAME.get(name)?.values.map((value) => value.key)
          : undefined;
      change(withItem(latest(), kind, name, editValues(item, edit, order)));
    },
  };
}
