import React, { useId } from 'react';
import { Form } from 'storybook/internal/components';
import type { ResolvedItem } from './settings.ts';

export function ActiveSelect({
  disabled,
  item,
  label,
  onChange,
}: Readonly<{
  disabled: boolean;
  item: ResolvedItem;
  label: (value: string | null) => string;
  onChange: (value: string | null) => void;
}>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>Active value </label>
      <Form.Select
        disabled={disabled || item.values.length === 0}
        id={id}
        onChange={(event) => onChange(item.values[Number(event.target.value)] ?? null)}
        value={Math.max(0, item.values.indexOf(item.active))}
      >
        {item.values.map((value, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: values are unique, but Page value is null
          <option key={index} value={index}>
            {label(value)}
          </option>
        ))}
      </Form.Select>
    </div>
  );
}
