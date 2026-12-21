import { useState } from 'react';
import {
  ChevronDown,
  Check,
  Droplet,
  Heart,
  AlertCircle,
  Plus,
  X,
  ShieldAlert,
} from 'lucide-react';
import * as Select from '@radix-ui/react-select';
import type { UserProfile } from '../../../types';
import { concernLabel } from '../../../i18n';

type Translator = (key: string) => string;

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: Translator;
  onAddProblems: () => void;
}

/**
 * "Мой профиль кожи" group: skin type, sensitivity, concerns chips,
 * pregnancy/breastfeeding toggle.
 *
 * Layout: each row is a flex row with icon+label on the left and
 * control on the right. Selects have a fixed width so they line up.
 */
export function SkinProfileSection({ profile, updateProfile, t, onAddProblems }: Props) {
  const skinTypes = t('profile.skinTypes') as unknown as Record<string, string>;
  const sensitivityLabels = t('profile.sensitivities') as unknown as Record<string, string>;
  const [allergyDraft, setAllergyDraft] = useState('');
  const allergies = profile.allergies ?? [];

  const addAllergy = () => {
    const value = allergyDraft.trim();
    if (!value) return;
    const exists = allergies.some((a) => a.toLowerCase() === value.toLowerCase());
    if (!exists) updateProfile({ allergies: [...allergies, value] });
    setAllergyDraft('');
  };

  const controlWrap =
    'inline-flex items-center justify-between rounded-xl px-3 text-[13.5px] h-11 w-40 max-w-[48%] shrink-0 ' +
    'bg-surface text-primary shadow-sm hover:bg-surface-secondary focus:outline-none focus:ring-2 focus:ring-primary/20 ' +
    'border border-border-main';

  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.mySkinProfile')}
      </h3>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        {/* Skin type */}
        <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Droplet size={18} className="text-primary shrink-0" />
            <span className="text-text-primary font-sans text-[14.5px] leading-snug font-medium">
              {t('profile.skinType')}
            </span>
          </div>
          <Select.Root
            value={profile.skinType}
            onValueChange={(value) => {
              updateProfile({ skinType: value as UserProfile['skinType'] });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="border-border-main bg-surface z-50 w-45 overflow-hidden rounded-xl border shadow-lg">
                <Select.Viewport className="p-1">
                  {Object.entries(skinTypes).map(([key, label]) => (
                    <Select.Item
                      key={key}
                      value={key}
                      className="text-text-primary hover:bg-surface-secondary focus:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
                    >
                      <Select.ItemText>{label}</Select.ItemText>
                      <Select.ItemIndicator className="absolute right-2 inline-flex items-center justify-center">
                        <Check size={14} className="text-primary" />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
        </div>

        {/* Sensitivity */}
        <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Heart size={18} className="text-primary shrink-0" />
            <span className="text-text-primary font-sans text-[14.5px] leading-snug font-medium">
              {t('profile.sensitivity')}
            </span>
          </div>
          <Select.Root
            value={profile.sensitivity}
            onValueChange={(value) => {
              updateProfile({ sensitivity: value as UserProfile['sensitivity'] });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="border-border-main bg-surface z-50 w-45 overflow-hidden rounded-xl border shadow-lg">
                <Select.Viewport className="p-1">
                  {Object.entries(sensitivityLabels).map(([key, label]) => (
                    <Select.Item
                      key={key}
                      value={key}
                      className="text-text-primary hover:bg-surface-secondary focus:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
                    >
                      <Select.ItemText>{label}</Select.ItemText>
                      <Select.ItemIndicator className="absolute right-2 inline-flex items-center justify-center">
                        <Check size={14} className="text-primary" />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
        </div>

        {/* Concerns chips */}
        <div className="border-border-light border-b px-4 py-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-primary shrink-0" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {t('profile.concerns')}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 pl-6.5">
            {profile.concerns.map((c) => (
              <div
                key={c}
                className="bg-primary-light border-primary/20 flex items-center gap-1.5 rounded-full border px-3 py-1.5"
              >
                <span className="text-primary font-sans text-[12px] font-medium">
                  {concernLabel(t, c)}
                </span>
                <button
                  onClick={() => {
                    updateProfile({ concerns: profile.concerns.filter((x) => x !== c) });
                  }}
                  className="hover:bg-primary/10 rounded-full p-0.5"
                  aria-label={t('common.delete')}
                >
                  <X size={10} className="text-primary" />
                </button>
              </div>
            ))}
            <button
              onClick={onAddProblems}
              className="border-1.5 border-primary active:bg-primary-light hover:bg-primary-light/50 flex min-h-11 items-center gap-1 rounded-full border-dashed px-3 py-1.5 transition-colors"
            >
              <Plus size={12} className="text-primary" />
              <span className="text-primary font-sans text-[12px] font-medium">
                {t('profile.add')}
              </span>
            </button>
          </div>
        </div>

        {/* Allergies — safety-critical, always visible (Stage 5). */}
        <div className="border-border-light border-b px-4 py-3" data-testid="profile-allergies">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={18} className="text-primary shrink-0" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {t('profile.allergies')}
            </span>
          </div>
          <p className="text-text-tertiary mt-0.5 pl-6.5 font-sans text-[12px]">
            {t('profile.allergiesSub')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2 pl-6.5">
            {allergies.length === 0 && (
              <span className="text-text-tertiary font-sans text-[12px]">
                {t('profile.allergiesEmpty')}
              </span>
            )}
            {allergies.map((a) => (
              <div
                key={a}
                className="bg-primary-light border-primary/20 flex items-center gap-1.5 rounded-full border px-3 py-1.5"
              >
                <span className="text-primary font-sans text-[12px] font-medium">{a}</span>
                <button
                  onClick={() => updateProfile({ allergies: allergies.filter((x) => x !== a) })}
                  className="hover:bg-primary/10 rounded-full p-0.5"
                  aria-label={t('common.delete')}
                >
                  <X size={10} className="text-primary" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2 pl-6.5">
            <input
              type="text"
              value={allergyDraft}
              onChange={(e) => setAllergyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addAllergy();
                }
              }}
              placeholder={t('profile.allergiesPlaceholder')}
              aria-label={t('profile.allergiesAdd')}
              className="bg-surface-secondary border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary h-10 min-w-0 flex-1 rounded-xl border px-3 font-sans text-[13px] focus:outline-none"
            />
            <button
              onClick={addAllergy}
              className="border-primary text-primary flex h-10 shrink-0 items-center gap-1 rounded-xl border px-3 font-sans text-[12px] font-semibold"
            >
              <Plus size={12} />
              {t('common.add')}
            </button>
          </div>
        </div>

        {/* Pregnancy / breastfeeding */}
        <div className="flex min-h-13 items-center justify-between gap-3 px-4 py-3 transition-colors">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <Heart size={18} className="text-primary mt-0.5 shrink-0" />
            <div className="min-w-0">
              <span className="text-text-primary block font-sans text-[15px] font-medium">
                {t('profile.pregnancy')}
              </span>
              <span className="text-text-tertiary block font-sans text-[12px] leading-snug">
                {t('profile.pregnancySub')}
              </span>
            </div>
          </div>
          <label className="relative ml-2 inline-flex shrink-0 cursor-pointer items-center">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={!!profile.pregnancy}
              onChange={(e) => {
                updateProfile({ pregnancy: e.target.checked });
              }}
            />
            <div className="peer peer-checked:bg-primary bg-border-main h-6 w-11 rounded-full peer-focus:outline-none after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
          </label>
        </div>
      </div>
    </div>
  );
}
