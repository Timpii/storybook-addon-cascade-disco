import React, { useState } from 'react';
import { checkName } from './checks.ts';
import { MAX_VARIABLES } from './settings.ts';
import type { FieldMessage } from './TextField.tsx';
import { TextField } from './TextField.tsx';

/** The field for a new custom variable's name. */
export function AddVariable({
  existing,
  disabled,
  onAdd,
  stored,
}: Readonly<{
  existing: readonly string[];
  disabled: boolean;
  onAdd: (name: string) => void;
  /** How many variables the global holds: the limit is for what a link carries. */
  stored: number;
}>) {
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState<FieldMessage | undefined>();
  const submit = () => {
    if (stored >= MAX_VARIABLES) {
      setMessage({
        error: true,
        text: `There are already the most variables allowed (${MAX_VARIABLES}). Remove one first.`,
      });
      return;
    }
    const check = checkName(draft, existing);
    if (check.error) {
      setMessage({ error: true, text: check.error });
      return;
    }
    onAdd(check.name);
    setDraft('');
    setMessage(
      check.strippedPrefix
        ? { error: false, text: 'The "--" you typed was removed; the addon adds it.' }
        : undefined,
    );
  };
  return (
    <TextField
      aria-label="New variable name, without --"
      buttonText="Add variable"
      data-new-variable=""
      disabled={disabled}
      message={message}
      onButton={submit}
      onChange={(event) => {
        setDraft(event.target.value);
        setMessage(undefined);
      }}
      onEnter={submit}
      placeholder="New variable, e.g. brand-color"
      value={draft}
    />
  );
}
