'use client';

import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery } from '@tanstack/react-query';
import { formatKobo, nairaToKobo, percentToBps } from '@paysplit/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StepUpPrompt } from '@/components/step-up-prompt';
import { api, ApiError, tokenStorage } from '@/lib/api';
import type { AuthTokens, Destination, PlanRulePayload } from '@/lib/api';

type RuleDraft = {
  key: string;
  destinationId: string;
  kind: 'percent' | 'fixed';
  value: string;
  onShortfall: 'reduce' | 'skip';
};

function toRulePayloads(drafts: RuleDraft[]): PlanRulePayload[] {
  return drafts.map((rule, index) => ({
    destinationId: rule.destinationId,
    kind: rule.kind,
    value:
      rule.kind === 'percent' ? percentToBps(Number(rule.value)) : nairaToKobo(Number(rule.value)),
    priority: index + 1,
    onShortfall: rule.onShortfall,
  }));
}

function newRule(destinationId: string): RuleDraft {
  return {
    key: crypto.randomUUID(),
    destinationId,
    kind: 'fixed',
    value: '',
    onShortfall: 'reduce',
  };
}

export function PlanBuilder() {
  const router = useRouter();
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [rules, setRules] = useState<RuleDraft[]>([]);

  const [paydayDay, setPaydayDay] = useState('25');
  const [windowDays, setWindowDays] = useState('3');
  const [expectedNaira, setExpectedNaira] = useState('600000');
  const [keepMinimumNaira, setKeepMinimumNaira] = useState('0');
  const [cancelWindowMinutes, setCancelWindowMinutes] = useState('30');
  const [sampleNaira, setSampleNaira] = useState('600000');
  const [message, setMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  useEffect(() => {
    const stored = tokenStorage.get();
    if (!stored) {
      router.replace('/login');
      return;
    }
    setTokens(stored);
  }, [router]);

  const accessToken = tokens?.accessToken ?? '';
  const destinations = useQuery({
    queryKey: ['destinations'],
    queryFn: () => api.destinations(accessToken),
    enabled: accessToken !== '',
  });
  const existingPlan = useQuery({
    queryKey: ['plan'],
    queryFn: () => api.plan(accessToken),
    enabled: accessToken !== '',
    retry: false,
  });
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const plan = existingPlan.data?.data;
    if (hydrated || !plan) {
      return;
    }
    setPaydayDay(String(plan.paydayDay));
    setWindowDays(String(plan.windowDays));
    setExpectedNaira(String(plan.expectedKobo / 100));
    setKeepMinimumNaira(String(plan.keepMinimumKobo / 100));
    setCancelWindowMinutes(String(plan.cancelWindowMinutes));
    setRules(
      plan.rules.map((rule) => ({
        key: rule.id,
        destinationId: rule.destinationId,
        kind: rule.kind as 'percent' | 'fixed',
        value: String(rule.value / 100),
        onShortfall: rule.onShortfall as 'reduce' | 'skip',
      })),
    );
    setHydrated(true);
  }, [existingPlan.data, hydrated]);

  const previewInput = useMemo(() => {
    try {
      return {
        incomeKobo: nairaToKobo(Number(sampleNaira || '0')),
        keepMinimumKobo: nairaToKobo(Number(keepMinimumNaira || '0')),
        rules: toRulePayloads(rules).filter((rule) => rule.destinationId !== ''),
      };
    } catch {
      return null;
    }
  }, [sampleNaira, keepMinimumNaira, rules]);

  const preview = useQuery({
    queryKey: ['plan-preview', previewInput],
    queryFn: () => api.preview(accessToken, previewInput!),
    enabled: accessToken !== '' && previewInput !== null && previewInput.rules.length > 0,
    retry: false,
  });

  const savePlan = useMutation({
    mutationFn: () =>
      api.savePlan(accessToken, {
        paydayDay: Number(paydayDay),
        windowDays: Number(windowDays),
        expectedKobo: nairaToKobo(Number(expectedNaira)),
        keepMinimumKobo: nairaToKobo(Number(keepMinimumNaira)),
        cancelWindowMinutes: Number(cancelWindowMinutes),
        rules: toRulePayloads(rules),
      }),
    onSuccess: (response) => setMessage(`Saved plan version ${response.data.version}`),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 403) {
        setMessage(null);
        setPendingAction(() => () => savePlan.mutate());
        return;
      }
      setMessage(error instanceof Error ? error.message : 'Could not save plan');
    },
  });

  const activatePlan = useMutation({
    mutationFn: () => api.activatePlan(accessToken),
    onSuccess: () => setMessage('Plan activated'),
    onError: (error) =>
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not activate plan (verified KYC is required)',
      ),
  });

  const sensors = useSensors(useSensor(PointerSensor));
  const handleDragEnd = (event: DragEndEvent): void => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    setRules((items) =>
      arrayMove(
        items,
        items.findIndex((item) => item.key === active.id),
        items.findIndex((item) => item.key === over.id),
      ),
    );
  };

  const updateRule = (key: string, patch: Partial<RuleDraft>): void => {
    setRules((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const destinationLabel = (destinationId: string): string =>
    destinations.data?.data.find((destination) => destination.id === destinationId)?.label ??
    'Destination';

  const addRule = (): void => {
    if (rules.length >= 10) {
      setMessage('A plan can have at most 10 rules');
      return;
    }
    setRules([...rules, newRule(destinations.data?.data[0]?.id ?? '')]);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <Card className="space-y-3">
          <h2 className="text-lg font-medium">Plan settings</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">
              Payday (day of month)
              <Input value={paydayDay} onChange={(event) => setPaydayDay(event.target.value)} />
            </label>
            <label className="text-sm">
              Window (days)
              <Input value={windowDays} onChange={(event) => setWindowDays(event.target.value)} />
            </label>
            <label className="text-sm">
              Expected salary (NGN)
              <Input
                value={expectedNaira}
                onChange={(event) => setExpectedNaira(event.target.value)}
              />
            </label>
            <label className="text-sm">
              Keep minimum (NGN)
              <Input
                value={keepMinimumNaira}
                onChange={(event) => setKeepMinimumNaira(event.target.value)}
              />
            </label>
            <label className="text-sm">
              Cancel window (minutes)
              <Input
                value={cancelWindowMinutes}
                onChange={(event) => setCancelWindowMinutes(event.target.value)}
              />
            </label>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">Rules</h2>
            <Button variant="secondary" onClick={addRule}>
              Add rule
            </Button>
          </div>
          {rules.length === 0 ? (
            <p className="text-sm text-slate-600">
              Add rules to split your salary. Priority is top to bottom.
            </p>
          ) : null}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={rules.map((rule) => rule.key)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {rules.map((rule, index) => (
                  <SortableRule
                    key={rule.key}
                    rule={rule}
                    index={index}
                    destinations={destinations.data?.data ?? []}
                    onChange={(patch) => updateRule(rule.key, patch)}
                    onRemove={() =>
                      setRules((items) => items.filter((item) => item.key !== rule.key))
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </Card>

        <div className="flex items-center gap-3">
          <Button onClick={() => savePlan.mutate()} disabled={savePlan.isPending}>
            {savePlan.isPending ? 'Saving…' : 'Save plan'}
          </Button>
          <Button
            variant="secondary"
            onClick={() => activatePlan.mutate()}
            disabled={activatePlan.isPending}
          >
            Activate plan
          </Button>
        </div>
        {message ? <p className="text-sm text-slate-700">{message}</p> : null}
        {pendingAction ? (
          <StepUpPrompt
            accessToken={accessToken}
            onVerified={() => {
              const action = pendingAction;
              setPendingAction(null);
              action();
            }}
            onCancel={() => setPendingAction(null)}
          />
        ) : null}
      </div>

      <Card className="space-y-3 self-start">
        <h2 className="text-lg font-medium">Live preview</h2>
        <label className="text-sm">
          Sample salary (NGN)
          <Input value={sampleNaira} onChange={(event) => setSampleNaira(event.target.value)} />
        </label>

        {preview.isError ? (
          <p className="text-sm text-red-600">{(preview.error as Error).message}</p>
        ) : null}

        {preview.data ? (
          <div className="space-y-2 text-sm">
            <ul className="space-y-1">
              {preview.data.data.lines.map((line) => (
                <li key={line.ruleId} className="flex items-center justify-between gap-2">
                  <span>{destinationLabel(line.destinationId)}</span>
                  <span className={line.status === 'skipped' ? 'text-slate-400' : ''}>
                    {formatKobo(line.payoutKobo)}{' '}
                    <span className="text-xs text-slate-500">({line.status})</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="space-y-1 border-t border-slate-200 pt-2">
              <p className="flex justify-between font-medium">
                <span>Total debit</span>
                <span>{formatKobo(preview.data.data.totalDebitKobo)}</span>
              </p>
              <p className="flex justify-between text-slate-600">
                <span>Remainder</span>
                <span>{formatKobo(preview.data.data.remainderKobo)}</span>
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Add at least one rule to see the split.</p>
        )}
      </Card>
    </div>
  );
}

function SortableRule({
  rule,
  index,
  destinations,
  onChange,
  onRemove,
}: {
  rule: RuleDraft;
  index: number;
  destinations: Destination[];
  onChange: (patch: Partial<RuleDraft>) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: rule.key,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div ref={setNodeRef} style={style} className="rounded-md border border-slate-200 p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="cursor-grab px-1 text-slate-400"
          aria-label="Reorder rule"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
        <span className="text-sm font-medium">Priority {index + 1}</span>
        <button
          type="button"
          className="ml-auto text-sm text-red-600"
          onClick={onRemove}
          aria-label="Remove rule"
        >
          Remove
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <select
          className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
          value={rule.destinationId}
          onChange={(event) => onChange({ destinationId: event.target.value })}
          aria-label="Destination"
        >
          <option value="">Select destination</option>
          {destinations.map((destination) => (
            <option key={destination.id} value={destination.id}>
              {destination.label}
            </option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
          value={rule.kind}
          onChange={(event) => onChange({ kind: event.target.value as 'percent' | 'fixed' })}
          aria-label="Rule type"
        >
          <option value="fixed">Fixed amount</option>
          <option value="percent">Percent</option>
        </select>
        <Input
          inputMode="decimal"
          placeholder={rule.kind === 'percent' ? 'Percent (e.g. 10)' : 'Amount (NGN)'}
          value={rule.value}
          onChange={(event) => onChange({ value: event.target.value })}
          aria-label="Rule value"
        />
        <select
          className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
          value={rule.onShortfall}
          onChange={(event) => onChange({ onShortfall: event.target.value as 'reduce' | 'skip' })}
          aria-label="Shortfall policy"
        >
          <option value="reduce">Reduce on shortfall</option>
          <option value="skip">Skip on shortfall</option>
        </select>
      </div>
    </div>
  );
}
