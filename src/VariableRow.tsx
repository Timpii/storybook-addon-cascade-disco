import React, { useEffect, useId, useRef, useState } from 'react';
import { Button, Form } from 'storybook/internal/components';
import { ActiveSelect } from './ActiveSelect.tsx';
import { checkValue } from './checks.ts';
import { useFocusAfterRemoval } from './focus.ts';
import type { ResolvedItem, ValuesEdit } from './settings.ts';
import { MAX_VALUES } from './settings.ts';
import { TextField } from './TextField.tsx';
import type { Announce, Fold } from './ui.ts';
import {
  Arrow,
  CheckRow,
  Field,
  ItemBody,
  ItemRow,
  PAGE,
  VisuallyHidden,
  WarningText,
} from './ui.ts';

/**
 * A text field that only commits valid text, and only when the user is done with it: on
 * Enter or when focus leaves. Committing rewrites the URL and renders the story again,
 * and half-typed text such as `#f` is often valid CSS. Escape closes the popover without
 * committing.
 */
function ValueInput({
  label,
  value,
  others,
  disabled,
  onCommit,
  onRemove,
}: Readonly<{
  label: string;
  value: string;
  others: readonly string[];
  disabled: boolean;
  onCommit: (value: string) => void;
  onRemove: () => void;
}>) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | undefined>();
  // Follow outside changes (a removal, a link) but not the user's own typing.
  useEffect(() => {
    setDraft((current) => (current.trim() === value ? current : value));
    setError(undefined);
  }, [value]);
  const commit = () => {
    const text = draft.trim();
    if (text !== value && !checkValue(text, others)) {
      onCommit(text);
    }
  };
  return (
    <TextField
      aria-label={label}
      buttonContext={label}
      buttonText="Remove"
      data-value=""
      disabled={disabled}
      message={
        error ? { error: true, text: `${error} Still using ${value}.` } : undefined
      }
      onBlur={commit}
      onButton={onRemove}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        setError(text.trim() === value ? undefined : checkValue(text, others));
      }}
      onEnter={commit}
      value={draft}
    />
  );
}

function AddValue({
  name,
  existing,
  disabled,
  full,
  onAdd,
}: Readonly<{
  name: string;
  existing: readonly string[];
  disabled: boolean;
  /** The variable already has the most values allowed. */
  full: boolean;
  onAdd: (value: string) => void;
}>) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | undefined>();
  const submit = () => {
    const problem = full
      ? `--${name} has the most values allowed (${MAX_VALUES}). Remove one first.`
      : checkValue(draft, existing);
    setError(problem);
    if (problem) {
      return;
    }
    onAdd(draft.trim());
    setDraft('');
  };
  return (
    <TextField
      aria-label={`New value for --${name}`}
      buttonContext={`value to --${name}`}
      buttonText="Add"
      data-new-value=""
      disabled={disabled}
      message={error ? { error: true, text: error } : undefined}
      onButton={submit}
      onChange={(event) => {
        setDraft(event.target.value);
        setError(undefined);
      }}
      onEnter={submit}
      placeholder="New value, e.g. #ff0"
      value={draft}
    />
  );
}

export function VariableRow({
  name,
  item,
  disabled,
  fold: { open: valuesOpen, onToggle: onToggleValues },
  hint,
  announce,
  onToggle,
  onValues,
  onRemove,
}: Readonly<{
  name: string;
  item: ResolvedItem;
  disabled: boolean;
  /** Whether the values are open. */
  fold: Fold;
  /** Where the variable is missing in the story, if it is. */
  hint: 'empty' | 'elsewhere' | undefined;
  announce: Announce;
  onToggle: () => void;
  onValues: (edit: ValuesEdit) => void;
  onRemove: () => void;
}>) {
  const texts = item.values.filter((v): v is string => v !== null);
  const valuesId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const focusAfterRemoval = useFocusAfterRemoval(
    rootRef,
    texts.length,
    '[data-value]',
    '[data-new-value]',
  );
  const labelOf = (value: string | null) => (value === null ? PAGE : value);
  return (
    <Field ref={rootRef}>
      <ItemRow>
        <CheckRow>
          <Form.Checkbox
            checked={item.on}
            data-variable-checkbox=""
            disabled={disabled}
            onChange={onToggle}
          />
          --{name}
        </CheckRow>
        {!item.fromDefaults && (
          <Button ariaLabel={false} disabled={disabled} onClick={onRemove}>
            Remove variable<VisuallyHidden> --{name}</VisuallyHidden>
          </Button>
        )}
      </ItemRow>
      {hint === 'empty' && (
        <WarningText>
          --{name} has no value in this story. It may be misspelled or unused.
        </WarningText>
      )}
      {hint === 'elsewhere' && (
        <WarningText>
          --{name} is set on an element inside the story, not on the body. The values here
          do not reach that element or anything inside it.
        </WarningText>
      )}
      <Button
        aria-controls={valuesOpen ? valuesId : undefined}
        aria-expanded={valuesOpen}
        ariaLabel={false}
        onClick={onToggleValues}
      >
        Values ({item.values.length}, active: {labelOf(item.active)})
        <Arrow aria-hidden="true" data-open={valuesOpen} />
      </Button>
      {valuesOpen && (
        <ItemBody id={valuesId}>
          {texts.map((text, index) => (
            <ValueInput
              disabled={disabled}
              // biome-ignore lint/suspicious/noArrayIndexKey: the draft follows the position
              key={index}
              label={`Value ${index + 1} of --${name}`}
              onCommit={(next) => onValues({ next, type: 'replace', value: text })}
              onRemove={() => {
                focusAfterRemoval(index);
                announce(`Removed value ${text} from --${name}.`);
                onValues({ type: 'remove', value: text });
              }}
              others={texts.filter((_, i) => i !== index)}
              value={text}
            />
          ))}
          <AddValue
            disabled={disabled}
            existing={texts}
            // Neither the Page value nor the defaults' values count.
            full={
              texts.filter((text) => !item.defaultValues.includes(text)).length >=
              MAX_VALUES
            }
            name={name}
            onAdd={(value) => {
              announce(`Added value ${value} to --${name}.`);
              onValues({ type: 'add', value });
            }}
          />
          <CheckRow>
            <Form.Checkbox
              checked={item.values.includes(null)}
              disabled={disabled}
              onChange={() => onValues({ type: 'page' })}
            />
            {PAGE}
          </CheckRow>
          <ActiveSelect
            disabled={disabled}
            item={item}
            label={labelOf}
            onChange={(active) => onValues({ active, type: 'active' })}
          />
        </ItemBody>
      )}
    </Field>
  );
}
