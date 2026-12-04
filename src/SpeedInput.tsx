import React, { useId, useState } from 'react';
import { Form } from 'storybook/internal/components';
import type { AnimationSettings } from './animation.ts';
import {
  effectiveSpeed,
  MAX_SPEED,
  MIN_SPEED,
  parseSpeed,
  SAFE_SPEED,
} from './animation.ts';
import { CheckNote, CheckRow, ErrorText, SpeedCell, SpeedRow, Stack } from './ui.ts';

export function SpeedInput({
  animation,
  reducedMotion,
  disabled,
  onAnimation,
}: Readonly<{
  animation: AnimationSettings;
  reducedMotion: boolean;
  disabled: boolean;
  onAnimation: (patch: Partial<AnimationSettings>) => void;
}>) {
  const id = useId();
  const { speed } = animation;
  // Only this field changes the speed; a reset or undo remounts it.
  const [draft, setDraft] = useState(String(speed));
  const invalid = parseSpeed(draft) === undefined;
  // Used on Enter or when focus leaves, like the other text fields: typing 2.75 would
  // otherwise send 2, 2.7 and 2.75.
  const commit = () => {
    const next = parseSpeed(draft);
    if (next !== undefined && next !== speed) {
      onAnimation({ speed: next });
    }
  };
  const limited = speed > effectiveSpeed(animation, reducedMotion);
  const limit = limited
    ? `Running at ${SAFE_SPEED} changes per second. ${
        reducedMotion
          ? 'Faster is not available while your system is set to reduce motion.'
          : 'Faster needs the confirmation below.'
      }`
    : undefined;
  return (
    <Stack>
      <div>
        <SpeedRow>
          <label htmlFor={id}>Speed (changes per second)</label>
          <SpeedCell>
            <Form.Input
              // Stock Form.Input replaces aria-describedby with its own (for its suffix).
              aria-description={limit}
              aria-errormessage={invalid ? `${id}-error` : undefined}
              aria-invalid={invalid}
              autoComplete="off"
              disabled={disabled}
              id={id}
              inputMode="decimal"
              onBlur={commit}
              onChange={(event) => setDraft(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commit();
                }
              }}
              type="text"
              value={draft}
              {...(invalid && { valid: 'error' as const })}
            />
          </SpeedCell>
        </SpeedRow>
        {invalid && (
          <ErrorText id={`${id}-error`} role="alert">
            Enter a number from {MIN_SPEED} to {MAX_SPEED}. Still using {speed}.
          </ErrorText>
        )}
      </div>
      {/* Always in the page, so that screen readers announce the text when it appears. */}
      <ErrorText role="status">{limit}</ErrorText>
      <div>
        <CheckRow>
          <Form.Checkbox
            aria-describedby={`${id}-fast`}
            checked={animation.allowFast && !reducedMotion}
            disabled={disabled || reducedMotion}
            onChange={(event) => onAnimation({ allowFast: event.target.checked })}
          />
          Allow more than {SAFE_SPEED} changes per second
        </CheckRow>
        <CheckNote id={`${id}-fast`}>
          Fast colour changes can trigger photosensitive seizures, in you or in someone
          who sees your screen.
          {reducedMotion && ' Not available while your system is set to reduce motion.'}
        </CheckNote>
      </div>
    </Stack>
  );
}
