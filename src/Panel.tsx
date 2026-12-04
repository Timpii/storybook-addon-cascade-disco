import React, { useId, useRef, useState } from 'react';
import { Button, Form, ToggleButton } from 'storybook/internal/components';
import { AddVariable } from './AddVariable.tsx';
import type { AnimationSettings } from './animation.ts';
import { canAnimate } from './animation.ts';
import { BUILTIN_PROPERTIES } from './builtins.ts';
import { useFocusAfterRemoval } from './focus.ts';
import { PropertyRow } from './PropertyRow.tsx';
import { SpeedInput } from './SpeedInput.tsx';
import type { ResolvedSettings, ValuesEdit } from './settings.ts';
import { isActive } from './settings.ts';
import type { Announce, Fold } from './ui.ts';
import {
  Announcer,
  Arrow,
  CheckRow,
  Column,
  Heading,
  Legend,
  Muted,
  Section,
  SectionStatus,
  Wrap,
  Wrapper,
} from './ui.ts';
import { VariableRow } from './VariableRow.tsx';

type ItemKind = 'properties' | 'variables';

export interface PanelProps {
  animation: AnimationSettings;
  /** Variables (without `--`) that have no value anywhere in the current story. */
  emptyVariables: readonly string[];
  onAddVariable: (name: string) => void;
  onAnimation: (patch: Partial<AnimationSettings>) => void;
  onRemoveVariable: (name: string) => void;
  onReset: () => void;
  /** Flips the animation checkbox. */
  onToggleAnimation: () => void;
  /** Flips the form controls checkbox. */
  onToggleFormControls: () => void;
  /** Flips one property's or variable's checkbox. */
  onToggleItem: (kind: ItemKind, name: string) => void;
  /** Flips the master switch. */
  onToggleMaster: () => void;
  /** Given while the last reset can still be undone. */
  onUndoReset?: (() => void) | undefined;
  /** Changes one property's or variable's values, as of the newest settings. */
  onValues: (kind: ItemKind, name: string, edit: ValuesEdit) => void;
  /** The system asks for reduced motion: fast animation is not available. */
  reducedMotion?: boolean;
  resolved: ResolvedSettings;
  /** How many variables the global holds (the story's defaults do not count). */
  storedVariables: number;
  /** Variables that are only set on an element inside the story, not on the body. */
  variablesElsewhere?: readonly string[];
}

/** A section that shows only its heading until the heading's button opens it. */
function FoldedSection({
  title,
  status,
  fold: { open, onToggle },
  children,
}: Readonly<{
  title: string;
  status: string;
  fold: Fold;
  children: React.ReactNode;
}>) {
  const bodyId = useId();
  return (
    <Section>
      <Heading as="h3">
        <Button
          aria-controls={open ? bodyId : undefined}
          aria-expanded={open}
          ariaLabel={false}
          onClick={onToggle}
        >
          {title} <SectionStatus>{status}</SectionStatus>
          <Arrow aria-hidden="true" data-open={open} />
        </Button>
      </Heading>
      {open && <Column id={bodyId}>{children}</Column>}
    </Section>
  );
}

function variableHint(
  name: string,
  empty: readonly string[],
  elsewhere: readonly string[],
): 'empty' | 'elsewhere' | undefined {
  if (empty.includes(name)) {
    return 'empty';
  }
  if (elsewhere.includes(name)) {
    return 'elsewhere';
  }
  return undefined;
}

export function Panel({
  resolved,
  storedVariables,
  animation,
  emptyVariables,
  variablesElsewhere = [],
  reducedMotion = false,
  onToggleMaster,
  onToggleAnimation,
  onToggleFormControls,
  onToggleItem,
  onValues,
  onAddVariable,
  onRemoveVariable,
  onAnimation,
  onReset,
  onUndoReset,
}: Readonly<PanelProps>) {
  const masterOff = !resolved.enabled;
  const orderName = useId();
  // Remounting the rows on reset also clears any half-typed, invalid text.
  const [resets, setResets] = useState(0);
  // Which sections and rows are open. Kept here, above the rows that a reset remounts,
  // so that a reset leaves them as they were. Keys are prefixed, so a variable's name
  // never reads something from Object.prototype.
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const fold = (key: string, initial: boolean): Fold => ({
    onToggle: () => setFolds((was) => ({ ...was, [key]: !(was[key] ?? initial) })),
    open: folds[key] ?? initial,
  });
  const resetRef = useRef<HTMLButtonElement>(null);
  const variables = Object.entries(resolved.variables);
  const variableNames = variables.map(([name]) => name);

  // One live region for everything that changes without moving focus. The count makes
  // the same text twice in a row a new text for screen readers.
  const [announcement, setAnnouncement] = useState({ count: 0, text: '' });
  const announce: Announce = (text) =>
    setAnnouncement((last) => ({ count: last.count + 1, text }));

  const wrapperRef = useRef<HTMLDivElement>(null);
  const focusAfterRemoval = useFocusAfterRemoval(
    wrapperRef,
    variableNames.length,
    '[data-variable-checkbox]',
    'input[data-new-variable]',
  );

  return (
    <Wrapper ref={wrapperRef}>
      <Heading>Cascade disco</Heading>
      <Muted>
        Changes inherited CSS properties on the story's body, to show components that rely
        on inheritance instead of setting values themselves.
      </Muted>
      <Announcer role="status">
        {announcement.text}
        {announcement.count % 2 === 1 ? '\u00a0' : ''}
      </Announcer>
      <React.Fragment key={resets}>
        {/* Storybook's ToggleButton is its stock switch (role="switch"). */}
        <ToggleButton
          ariaLabel={false}
          onClick={onToggleMaster}
          pressed={resolved.enabled}
        >
          Apply Cascade disco
        </ToggleButton>
        {resolved.enabled && !isActive(resolved) && (
          <Muted>Tick a property to start.</Muted>
        )}

        <Section>
          <Heading as="h3">Animation</Heading>
          <CheckRow>
            <Form.Checkbox
              checked={animation.on}
              disabled={masterOff}
              onChange={onToggleAnimation}
            />
            Animate values
          </CheckRow>
          {animation.on && !canAnimate(resolved) && (
            <Muted role="status">
              Nothing to animate: no property or variable that is on has more than one
              value.
            </Muted>
          )}
          <SpeedInput
            animation={animation}
            disabled={masterOff}
            onAnimation={onAnimation}
            reducedMotion={reducedMotion}
          />
          <fieldset disabled={masterOff}>
            <Legend>Order</Legend>
            <Column>
              <CheckRow>
                <Form.Radio
                  checked={animation.order === 'sequential'}
                  name={orderName}
                  onChange={() => onAnimation({ order: 'sequential' })}
                />
                Sequential: one property per step
              </CheckRow>
              <CheckRow>
                <Form.Radio
                  checked={animation.order === 'all'}
                  name={orderName}
                  onChange={() => onAnimation({ order: 'all' })}
                />
                All at once: every property each step
              </CheckRow>
            </Column>
          </fieldset>
        </Section>

        <Section>
          <Heading as="h3">Properties</Heading>
          {BUILTIN_PROPERTIES.map((builtin) => {
            const item = resolved.properties[builtin.name];
            if (!item) {
              return null;
            }
            return (
              <PropertyRow
                builtin={builtin}
                disabled={masterOff}
                fold={fold(`property:${builtin.name}`, false)}
                item={item}
                key={builtin.name}
                onToggle={() => onToggleItem('properties', builtin.name)}
                onValues={(edit) => onValues('properties', builtin.name, edit)}
              />
            );
          })}
        </Section>

        <FoldedSection
          fold={fold('section:variables', false)}
          status={
            variableNames.length === 1
              ? '1 variable'
              : `${variableNames.length} variables`
          }
          title="Custom variables"
        >
          {variables.map(([name, item], index) => (
            <VariableRow
              announce={announce}
              disabled={masterOff}
              // The values start open: a new variable needs one first.
              fold={fold(`variable:${name}`, true)}
              hint={variableHint(name, emptyVariables, variablesElsewhere)}
              item={item}
              key={name}
              name={name}
              onRemove={() => {
                focusAfterRemoval(index);
                announce(`Removed --${name}.`);
                // Added again, it starts open like any new variable.
                setFolds(({ [`variable:${name}`]: _, ...rest }) => rest);
                onRemoveVariable(name);
              }}
              onToggle={() => onToggleItem('variables', name)}
              onValues={(edit) => onValues('variables', name, edit)}
            />
          ))}
          <AddVariable
            disabled={masterOff}
            existing={variableNames}
            onAdd={(name) => {
              announce(`Added --${name}.`);
              onAddVariable(name);
            }}
            stored={storedVariables}
          />
        </FoldedSection>

        <FoldedSection
          fold={fold('section:formControls', false)}
          status={resolved.formControls ? 'on' : 'off'}
          title="Form controls"
        >
          <CheckRow>
            <Form.Checkbox
              checked={resolved.formControls}
              disabled={masterOff}
              onChange={onToggleFormControls}
            />
            Form control inheritance
          </CheckRow>
          <Muted>
            Buttons, inputs, selects and textareas ignore most inherited properties by
            default. This makes them inherit <code>font</code> and <code>color</code>, and
            any spacing, alignment or cursor property that is on, as a typical CSS reset
            does.
          </Muted>
        </FoldedSection>
      </React.Fragment>

      <Wrap>
        <Button
          ariaLabel={false}
          onClick={() => {
            setResets((count) => count + 1);
            announce('Settings reset to defaults.');
            onReset();
          }}
          ref={resetRef}
        >
          Reset to defaults
        </Button>
        {onUndoReset && (
          <Button
            ariaLabel={false}
            onClick={() => {
              setResets((count) => count + 1);
              announce('Reset undone.');
              onUndoReset();
              // The undo button goes away: keep focus in the popover.
              setTimeout(() => resetRef.current?.focus(), 0);
            }}
          >
            Undo reset
          </Button>
        )}
      </Wrap>
    </Wrapper>
  );
}
