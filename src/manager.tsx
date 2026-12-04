import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Button, PopoverProvider } from 'storybook/internal/components';
import { STORY_RENDERED } from 'storybook/internal/core-events';
import {
  addons,
  types,
  useAddonState,
  useChannel,
  useGlobals,
  useParameter,
  useStorybookState,
} from 'storybook/manager-api';
import { styled } from 'storybook/theming';
import type { AnimationSettings } from './animation.ts';
import { canAnimate, DEFAULT_ANIMATION } from './animation.ts';
import type { VariablesInfo, VariablesInfoRequest } from './constants.ts';
import {
  ADDON_ID,
  ANIMATION_EVENT,
  GLOBAL_KEY,
  PARAM_KEY,
  REDUCED_MOTION,
  REQUEST_ANIMATION_EVENT,
  REQUEST_VARIABLES_INFO_EVENT,
  VARIABLES_INFO_EVENT,
} from './constants.ts';
import { usePanelHandlers } from './handlers.ts';
import { CascadeDiscoIcon } from './Icon.tsx';
import { afterGlobal, afterWrite, latestFrom, storedForm } from './latest.ts';
import { Panel } from './Panel.tsx';
import type { CascadeDiscoParameters, Sparse } from './settings.ts';
import { encode, isActive, resolve, sanitize } from './settings.ts';
import { inStoryView } from './story-view.ts';
import { themed, toolButtonStyles } from './ui.ts';

const TOOL_ID = `${ADDON_ID}/tool`;

// Storybook's own highlighted look. (The Button `active` prop is deprecated in 10.6.)
const ToolButton = styled(Button)(themed(toolButtonStyles));

/** No hints: before the preview has answered for this story. */
const NO_INFO: VariablesInfo = { elsewhere: [], empty: [] };

// At module level: new functions on every render would make React remove and add the
// listener again each time.
function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const prefersReducedMotion = (): boolean => window.matchMedia(REDUCED_MOTION).matches;

function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion);
}

function Tool() {
  const [globals, updateGlobals] = useGlobals();
  const params = useParameter<CascadeDiscoParameters>(PARAM_KEY, {});
  const { previewInitialized, storyId } = useStorybookState();
  const [open, setOpen] = useState(false);
  // Counts story renders, to ask for the variable info again after each.
  const [renders, setRenders] = useState(0);
  const [info, setInfo] = useState<VariablesInfo>(NO_INFO);
  // Another story's hints would be wrong here until the preview answers: drop them.
  const [infoStory, setInfoStory] = useState(storyId);
  if (infoStory !== storyId) {
    setInfoStory(storyId);
    setInfo(NO_INFO);
  }
  const reducedMotion = useReducedMotion();
  // Kept here, not in the popover, whose content is unmounted when it closes.
  // Never stored in the global, so a shared link can't start flashing.
  const [animation, setAnimation] = useAddonState<AnimationSettings>(
    `${ADDON_ID}/animation`,
    DEFAULT_ANIMATION,
  );
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The newest animation settings: a change is in the addon state only a moment later.
  const animationRef = useRef(animation);
  const seenAnimation = useRef(animation);
  if (seenAnimation.current !== animation) {
    seenAnimation.current = animation;
    animationRef.current = animation;
  }
  const setAnimationNow = (next: AnimationSettings) => {
    animationRef.current = next;
    setAnimation(next);
  };

  const emit = useChannel({
    [VARIABLES_INFO_EVENT]: (payload: VariablesInfo) =>
      setInfo({ elsewhere: payload.elsewhere ?? [], empty: payload.empty ?? [] }),
    // The preview may start (or reload) after the manager: let it ask.
    [REQUEST_ANIMATION_EVENT]: () => emit(ANIMATION_EVENT, animationRef.current),
    [STORY_RENDERED]: () => setRenders((count) => count + 1),
  });

  const defaults = sanitize(params.defaults);
  const sparse = sanitize(globals?.[GLOBAL_KEY], { defaults, source: 'global' });
  const resolved = resolve(defaults, sparse);
  const active = isActive(resolved);

  // Changes build on the newest settings, which can be a write that has not come back
  // from the preview yet (see latest.ts).
  const stored = storedForm(globals?.[GLOBAL_KEY]);
  const latest = useRef(latestFrom(sparse));
  const seen = useRef(stored);
  if (seen.current !== stored) {
    seen.current = stored;
    latest.current = afterGlobal(latest.current, stored, sparse);
  }
  // The global is sparse and updateGlobals only merges at the top level: always
  // write the whole (escaped) object.
  const write = (next: Sparse | undefined) => {
    const encoded = next === undefined ? undefined : encode(next);
    latest.current = afterWrite(latest.current, storedForm(encoded), next ?? {});
    updateGlobals({ [GLOBAL_KEY]: encoded });
  };
  const handlers = usePanelHandlers({
    animation: () => animationRef.current,
    current: () => resolve(defaults, latest.current.value),
    latest: () => latest.current.value,
    setAnimation: setAnimationNow,
    write,
  });

  const onVisibleChange = useCallback((visible: boolean) => {
    setOpen(visible);
    if (visible) {
      return;
    }
    // Bring focus back to the button when closing the popover left it nowhere. That is
    // every way of closing it today: the popover is modal, so a click outside only
    // closes it and never reaches another control. Should that change, focus stays
    // where the user put it.
    setTimeout(() => {
      const focused = document.activeElement;
      if (!focused || focused === document.body || !focused.isConnected) {
        buttonRef.current?.focus();
      }
    }, 0);
  }, []);

  // Where the custom variables have a value in the story, for the popover's hints. Asked
  // only while the popover is open: when it opens, when the list of variables changes,
  // and after a story has rendered. The names are joined, so that the effect sees a
  // change only when they change.
  const variableNames = Object.keys(resolved.variables).join(' ');
  // biome-ignore lint/correctness/useExhaustiveDependencies: renders asks again after a story render
  useEffect(() => {
    if (open) {
      const request: VariablesInfoRequest = {
        names: variableNames ? variableNames.split(' ') : [],
      };
      emit(REQUEST_VARIABLES_INFO_EVENT, request);
    }
  }, [open, variableNames, renders, emit]);

  useEffect(() => {
    emit(ANIMATION_EVENT, animation);
  }, [emit, animation]);

  // Before the preview has loaded, updateGlobals goes nowhere and the preview's first
  // globals would replace the change. Storybook's own toolbar globals wait too.
  if (!previewInitialized || params.disable === true) {
    return null;
  }

  // The preview animates only while the addon is changing the page, and something can
  // change.
  const animating = active && animation.on && canAnimate(resolved);
  let label = 'Cascade disco';
  if (animating) {
    label = 'Cascade disco (active, animating)';
  } else if (active) {
    label = 'Cascade disco (active)';
  }

  return (
    <PopoverProvider
      ariaLabel="Cascade disco"
      onVisibleChange={onVisibleChange}
      placement="bottom"
      popover={
        <Panel
          animation={animation}
          emptyVariables={info.empty}
          {...handlers}
          reducedMotion={reducedMotion}
          resolved={resolved}
          storedVariables={Object.keys(latest.current.value.variables ?? {}).length}
          variablesElsewhere={info.elsewhere}
        />
      }
      visible={open}
    >
      <ToolButton
        ariaLabel={label}
        data-active={active}
        data-animating={animating}
        padding="small"
        ref={buttonRef}
        variant="ghost"
      >
        <CascadeDiscoIcon />
      </ToolButton>
    </PopoverProvider>
  );
}

addons.register(ADDON_ID, () => {
  addons.add(TOOL_ID, {
    match: inStoryView,
    render: () => <Tool />,
    title: 'Cascade disco',
    type: types.TOOL,
  });
});
