import React, { useId } from 'react';
import { Button, Form } from 'storybook/internal/components';
import { ActiveSelect } from './ActiveSelect.tsx';
import type { BuiltinProperty } from './builtins.ts';
import type { ResolvedItem, ValuesEdit } from './settings.ts';
import type { Fold } from './ui.ts';
import {
  Arrow,
  CheckRow,
  Css,
  ItemBody,
  ItemRow,
  Muted,
  PAGE,
  ValueList,
  ValueOption,
  VisuallyHidden,
} from './ui.ts';

export function PropertyRow({
  builtin,
  item,
  disabled,
  fold: { open, onToggle: onToggleOpen },
  onToggle,
  onValues,
}: Readonly<{
  builtin: BuiltinProperty;
  item: ResolvedItem;
  disabled: boolean;
  /** Whether the values are open. */
  fold: Fold;
  onToggle: () => void;
  onValues: (edit: ValuesEdit) => void;
}>) {
  const labelOf = (key: string | null) =>
    key === null ? PAGE : (builtin.values.find((v) => v.key === key)?.label ?? key);
  const bodyId = useId();
  return (
    <div>
      <ItemRow>
        <CheckRow>
          <Form.Checkbox checked={item.on} disabled={disabled} onChange={onToggle} />
          {builtin.name}
        </CheckRow>
        <Button
          aria-controls={open ? bodyId : undefined}
          aria-expanded={open}
          ariaLabel={false}
          onClick={onToggleOpen}
        >
          <VisuallyHidden>Values for {builtin.name}: </VisuallyHidden>
          {item.values.length} selected · {labelOf(item.active)}
          <Arrow aria-hidden="true" data-open={open} />
        </Button>
      </ItemRow>
      {open && (
        <ItemBody id={bodyId}>
          <fieldset disabled={disabled}>
            <VisuallyHidden as="legend">Values for {builtin.name}</VisuallyHidden>
            <ValueList>
              {builtin.values.map((value) => (
                <ValueOption key={value.key}>
                  <Form.Checkbox
                    checked={item.values.includes(value.key)}
                    onChange={() => onValues({ type: 'toggle', value: value.key })}
                  />
                  <span>
                    {value.label}
                    {value.css !== value.label && (
                      <>
                        {' '}
                        <Css>{value.css}</Css>
                      </>
                    )}
                  </span>
                </ValueOption>
              ))}
              <ValueOption>
                <Form.Checkbox
                  checked={item.values.includes(null)}
                  onChange={() => onValues({ type: 'page' })}
                />
                {PAGE}
              </ValueOption>
            </ValueList>
          </fieldset>
          <ActiveSelect
            disabled={disabled}
            item={item}
            label={labelOf}
            onChange={(active) => onValues({ active, type: 'active' })}
          />
          {builtin.note && <Muted>{builtin.note}</Muted>}
        </ItemBody>
      )}
    </div>
  );
}
