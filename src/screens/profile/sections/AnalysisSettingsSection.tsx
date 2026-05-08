import { ChevronDown, Check, Shield, HelpCircle, Beaker, AlertTriangle, Globe } from 'lucide-react';
import * as Select from '@radix-ui/react-select';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: Translator;
  onEnableStrictMode: () => void;
}

/**
 * "Настройки анализа" group: strict mode, unknown ingredients toggle,
 * concentration unit, conflicts toggle, analysis language.
 */
export function AnalysisSettingsSection({ profile, updateProfile, t, onEnableStrictMode }: Props) {
  const concentrationUnits = t('profile.concentrationUnits') as Record<string, string>;
  const languages = t('profile.languages') as Record<string, string>;

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.analysisSettings')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        {/* Strict mode */}
        <div className="h-[64px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
          <div className="flex-1 flex items-start">
            <Shield size={18} className="text-primary mr-2.5 mt-0.5" />
            <div>
              <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.strictMode')}</span>
              <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.strictModeSub')}</span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer ml-4">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={!!profile.strictMode}
              onChange={(e) => {
                if (e.target.checked) {
                  onEnableStrictMode();
                } else {
                  if (navigator.vibrate) navigator.vibrate(15);
                  updateProfile({ strictMode: false });
                }
              }}
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>

        {/* Unknown ingredients */}
        <div className="h-[64px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
          <div className="flex-1 flex items-start">
            <HelpCircle size={18} className="text-primary mr-2.5 mt-0.5" />
            <div>
              <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.unknownIngredients')}</span>
              <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.unknownIngredientsSub')}</span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer ml-4">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={!!profile.showUnknownIngredients}
              onChange={(e) => {
                if (navigator.vibrate && e.target.checked) navigator.vibrate(15);
                updateProfile({ showUnknownIngredients: e.target.checked });
              }}
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>

        {/* Concentration units */}
        <div className="h-[54px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
          <div className="flex items-center">
            <Beaker size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.concentrationUnitsLabel')}</span>
          </div>
          <Select.Root
            value={profile.concentrationUnit}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              updateProfile({ concentrationUnit: value as any });
            }}
          >
            <Select.Trigger className="inline-flex items-center justify-between rounded-lg px-3 text-[14px] h-[32px] gap-1 bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 border border-border-main">
              <Select.Value />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 min-w-[160px]">
                <Select.Viewport className="p-1">
                  {Object.entries(concentrationUnits).map(([key, label]) => (
                    <Select.Item
                      key={key}
                      value={key}
                      className="text-[14px] text-text-primary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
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

        {/* Ingredient conflicts */}
        <div className="h-[64px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
          <div className="flex-1 flex items-start">
            <AlertTriangle size={18} className="text-primary mr-2.5 mt-0.5" />
            <div>
              <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.ingredientConflicts')}</span>
              <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.ingredientConflictsSub')}</span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer ml-4">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={!!profile.showConflicts}
              onChange={(e) => {
                if (navigator.vibrate && e.target.checked) navigator.vibrate(15);
                updateProfile({ showConflicts: e.target.checked });
              }}
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>

        {/* Analysis language */}
        <div className="h-[54px] px-4 flex justify-between items-center">
          <div className="flex items-center">
            <Globe size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.analysisLanguage')}</span>
          </div>
          <Select.Root
            value={profile.language}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              updateProfile({ language: value as any });
            }}
          >
            <Select.Trigger className="inline-flex items-center justify-between rounded-lg px-3 text-[14px] h-[32px] gap-1 bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 border border-border-main">
              <Select.Value />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 min-w-[160px]">
                <Select.Viewport className="p-1">
                  {Object.entries(languages).map(([key, label]) => (
                    <Select.Item
                      key={key}
                      value={key}
                      className="text-[14px] text-text-primary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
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
