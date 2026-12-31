import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { CosmeticGoal, UserProfile } from '../types';
import * as local from '../services/localAnalysisService';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { toMatchProfileContext } from '../services/match/profileContext';
import {
  buildRoutineDraft,
  emptySelection,
  resolveSteps,
  toggleExcluded,
  type ResolvedStep,
  type RoutineSelection,
} from '../services/match/routineProducts';
import { useSuitableSteps } from './useSuitableSteps';

/** Первая проверка ждёт загрузку базы ингредиентов. */
const LOADING = { timeout: 15000 };
const person = {
  language: 'ru',
  personalized: true,
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: true,
} as unknown as UserProfile;
const opts = { includeOptional: false };

let db: MatchDb;
beforeAll(async () => {
  db = await loadProductDb();
});

const draft = (goal: CosmeticGoal, sel: RoutineSelection, profile = person): ResolvedStep[] => {
  const context = toMatchProfileContext(profile);
  const build = buildRoutineDraft(db, [goal], context, opts);
  return resolveSteps(build, sel, db, [goal], context, opts);
};

const mount = (profile: UserProfile, raw: ResolvedStep[]) =>
  renderHook(
    (props: { raw: ResolvedStep[]; sel: RoutineSelection }) =>
      useSuitableSteps(props.raw, props.sel, db, profile),
    { initialProps: { raw, sel: emptySelection() } },
  );

describe('шаги ухода после проверки', () => {
  it('до ответа шагов нет, а галочка снимается сразу, не дожидаясь проверки', async () => {
    const { result, rerender } = mount(person, draft('hydration', emptySelection()));
    expect(result.current).toMatchObject({ steps: [], state: 'checking' });
    await waitFor(() => expect(result.current.state).toBe('ready'), LOADING);

    const first = result.current.steps.find(({ product }) => product)!;
    expect(first.included).toBe(true);
    const sel = toggleExcluded(emptySelection(), first.product!.i);
    rerender({ raw: draft('hydration', sel), sel });
    expect(result.current.state).toBe('ready');
    expect(result.current.steps.find(({ key }) => key === first.key)!.included).toBe(false);
  });

  it('подбор закрыли и открыли с другой целью: старые шаги не мелькают', async () => {
    const { result, rerender } = mount(person, draft('hydration', emptySelection()));
    await waitFor(() => expect(result.current.state).toBe('ready'), LOADING);
    rerender({ raw: [], sel: emptySelection() });
    expect(result.current).toMatchObject({ steps: [], state: 'ready' });
    rerender({ raw: draft('acne', emptySelection()), sel: emptySelection() });
    expect(result.current).toMatchObject({ steps: [], state: 'checking' });
    await waitFor(() => expect(result.current.state).toBe('ready'), LOADING);
  });

  it('сбой проверки виден как сбой, и следующая попытка возможна', async () => {
    const profile = { ...person, allergies: ['Ланолин'] };
    const broken = vi.spyOn(local, 'analyzeProductLocally').mockRejectedValue(new Error('сеть'));
    const { result } = mount(profile, draft('hydration', emptySelection(), profile));
    await waitFor(
      () => expect(result.current).toMatchObject({ steps: [], state: 'failed' }),
      LOADING,
    );
    broken.mockRestore();
    act(() => result.current.retry());
    expect(result.current.state).toBe('checking');
    await waitFor(() => expect(result.current.state).toBe('ready'), LOADING);
  });

  it('проверять не по чему: шаги те же, без ожидания', async () => {
    const raw = draft('hydration', emptySelection());
    const { result } = mount({ ...person, personalized: false, pregnancy: false }, raw);
    expect(result.current.state).toBe('ready');
    expect(result.current.steps).toBe(raw);
    await act(async () => {});
  });
});
