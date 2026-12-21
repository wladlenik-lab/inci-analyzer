import { ChevronDown, Check, Shield, HelpCircle, Globe } from 'lucide-react';
import * as Select from '@radix-ui/react-select';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => string;

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: Translator;
}

/**
 * "Настройки анализа" group: strict mode, unknown ingredients toggle,
 * analysis language.
 *
 * Strict mode now toggles inline (the previous warning modal was
 * redundant — the help text under the row already explains the
 * behaviour).  Concentration units and the ingredient-conflicts toggle
 * were removed: units are scheduled to move into an Advanced Settings
 * subsection in PR-J, and conflicts will surface contextually inside
 * analysis output rather than as a global toggle.  The "analysis focus"
 * select was removed (15.08.2026): it only nudged the overall score by
 * opaque ±10–20 points and duplicated concerns/sensitivity settings.
 */
export function AnalysisSettingsSection({ profile, updateProfile, t }: Props) {
  const languages = t('profile.languages') as unknown as Record<string, string>;

  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.analysisSettings')}
      </h3>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        {/* Strict mode */}
        <div className="border-border-light flex min-h-16 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-start">
            <Shield size={18} className="text-primary mt-0.5 mr-2.5 shrink-0" />
            <div className="min-w-0">
              <span className="text-text-primary block font-sans text-[15px] leading-snug font-medium">
                {t('profile.strictMode')}
              </span>
              <span className="text-text-tertiary mt-0.5 block font-sans text-[12px] leading-snug">
                {t('profile.strictModeSub')}
              </span>
            </div>
          </div>
          <label className="relative ml-2 inline-flex shrink-0 cursor-pointer items-center">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={!!profile.strictMode}
              onChange={(e) => {
                updateProfile({ strictMode: e.target.checked });
              }}
            />
            <div className="peer peer-checked:bg-primary bg-border-main h-6 w-11 rounded-full peer-focus:outline-none after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
          </label>
        </div>

        {/* Unknown ingredients */}
        <div className="border-border-light flex min-h-16 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-start">
            <HelpCircle size={18} className="text-primary mt-0.5 mr-2.5 shrink-0" />
            <div className="min-w-0">
              <span className="text-text-primary block font-sans text-[15px] leading-snug font-medium">
                {t('profile.unknownIngredients')}
              </span>
              <span className="text-text-tertiary mt-0.5 block font-sans text-[12px] leading-snug">
                {t('profile.unknownIngredientsSub')}
              </span>
            </div>
          </div>
          <label className="relative ml-2 inline-flex shrink-0 cursor-pointer items-center">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={!!profile.showUnknownIngredients}
              onChange={(e) => {
                updateProfile({ showUnknownIngredients: e.target.checked });
              }}
            />
            <div className="peer peer-checked:bg-primary bg-border-main h-6 w-11 rounded-full peer-focus:outline-none after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
          </label>
        </div>

        {/* Analysis language */}
        <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center">
            <Globe size={18} className="text-primary mr-2.5 shrink-0" />
            <span className="text-text-primary font-sans text-[15px] leading-snug font-medium">
              {t('profile.analysisLanguage')}
            </span>
          </div>
          <Select.Root
            value={profile.language}
            onValueChange={(value) => {
              updateProfile({ language: value as UserProfile['language'] });
            }}
          >
            <Select.Trigger className="text-primary focus:ring-primary/20 border-border-main bg-surface hover:bg-surface-secondary inline-flex h-11 items-center justify-between gap-1 rounded-lg border px-3 text-[14px] shadow-sm focus:ring-2 focus:outline-none">
              <Select.Value />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="border-border-main bg-surface z-50 min-w-40 overflow-hidden rounded-xl border shadow-lg">
                <Select.Viewport className="p-1">
                  {Object.entries(languages).map(([key, label]) => (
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
      </div>
    </div>
  );
}
