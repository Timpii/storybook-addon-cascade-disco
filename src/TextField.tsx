import type { ChangeEvent, FocusEvent } from 'react';
import React, { useId } from 'react';
import { Button, Form } from 'storybook/internal/components';
import { ErrorText, Field, Grow, InputRow, Muted, VisuallyHidden } from './ui.ts';

export interface FieldMessage {
  /** An error is announced at once and marks the field invalid; a note is not. */
  error: boolean;
  text: string;
}

/**
 * A one-line text field with a button after it and a message under it. Enter runs
 * `onEnter`. The other props go to the input.
 */
export function TextField({
  buttonContext,
  buttonText,
  disabled,
  message,
  onButton,
  onEnter,
  ...input
}: Readonly<{
  'aria-label': string;
  /** Marks the input for focus handling (see focus.ts). */
  'data-new-value'?: '';
  'data-new-variable'?: '';
  'data-value'?: '';
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  value: string;
  /** Added to the button's text for screen readers, when the text alone is not enough. */
  buttonContext?: string;
  buttonText: string;
  disabled: boolean;
  message: FieldMessage | undefined;
  onButton: () => void;
  onEnter: () => void;
}>) {
  const errorId = `${useId()}-error`;
  return (
    <Field>
      <InputRow>
        <Grow>
          <Form.Input
            {...input}
            // Stock Form.Input replaces aria-describedby with its own (for its suffix), so
            // a note is the field's aria-description.
            aria-description={message && !message.error ? message.text : undefined}
            aria-errormessage={message?.error ? errorId : undefined}
            aria-invalid={message?.error === true}
            autoComplete="off"
            disabled={disabled}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onEnter();
              }
            }}
            spellCheck={false}
            type="text"
            {...(message?.error && { valid: 'error' as const })}
          />
        </Grow>
        <Button ariaLabel={false} disabled={disabled} onClick={onButton}>
          {buttonText}
          {buttonContext && <VisuallyHidden> {buttonContext}</VisuallyHidden>}
        </Button>
      </InputRow>
      {message?.error && (
        <ErrorText id={errorId} role="alert">
          {message.text}
        </ErrorText>
      )}
      {message && !message.error && <Muted role="status">{message.text}</Muted>}
    </Field>
  );
}
