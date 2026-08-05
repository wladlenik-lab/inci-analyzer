import { ChevronDown, Check, Droplet, Heart, AlertCircle, Plus, X } from 'lucide-react';
import * as Select from '@radix-ui/react-select';
import type { UserProfile } from '../../../types';
import { concernLabel } from '../../../i18n';

type Translator = (key: string) => any;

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
  const skinTypes = t('profile.skinTypes') as Record<string, string>;
  const sensitivityLabels = t('profile.sensitivityLabels') as Record<string, string>;

  const controlWrap =
    "inline-flex items-center justify-between rounded-xl px-3 text-[14px] h-[36px] w-[180px] shrink-0 " +
    "bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 " +
    "border border-border-main";

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.mySkinProfile')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        {/* Skin type */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Droplet size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary truncate">
              {t('profile.skinType')}
            </span>
          </div>
          <Select.Root
            value={profile.skinType}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              updateProfile({ skinType: value as any });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 w-[180px]">
                <Select.Viewport className="p-1">
                  {Object.entries(skinTypes).map(([key, label]) => (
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

        {/* Sensitivity */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Heart size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary truncate">
              {t('profile.sensitivity')}
            </span>
          </div>
          <Select.Root
            value={profile.sensitivity}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              updateProfile({ sensitivity: value as any });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 w-[180px]">
                <Select.Viewport className="p-1">
                  {Object.entries(sensitivityLabels).map(([key, label]) => (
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

        {/* Concerns chips */}
        <div className="px-4 py-3 border-b border-border-light">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary">
              {t('profile.concerns')}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 mt-2 pl-[26px]">
            {profile.concerns.map((c) => (
              <div
                key={c}
                className="bg-primary-light border border-primary/20 rounded-full px-3 py-1.5 flex items-center gap-1.5"
              >
                <span className="font-sans font-medium text-[12px] text-primary">{concernLabel(t, c)}</span>
                <button
                  onClick={() => {
                    if (navigator.vibrate) navigator.vibrate(10);
                    updateProfile({ concerns: profile.concerns.filter((x) => x !== c) });
                  }}
                  className="p-0.5 rounded-full hover:bg-primary/10"
                  aria-label="Удалить"
                >
                  <X size={10} className="text-primary" />
                </button>
              </div>
            ))}
            <button
              onClick={onAddProblems}
              className="border-[1.5px] border-dashed border-primary rounded-full px-3 py-1.5 flex items-center gap-1 active:bg-primary-light transition-colors hover:bg-primary-light/50"
            >
              <Plus size={12} className="text-primary" />
              <span className="font-sans font-medium text-[12px] text-primary">{t('profile.add')}</span>
            </button>
          </div>
        </div>

        {/* Pregnancy / breastfeeding */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <Heart size={18} className="text-primary shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-sans font-medium text-[15px] text-text-primary block">
                {t('profile.pregnancy')}
              </span>
              <span className="font-sans text-[12px] text-text-tertiary block truncate">
                {t('profile.pregnancySub')}
              </span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={!!profile.pregnancy}
              onChange={(e) => {
                if (navigator.vibrate) navigator.vibrate(15);
                updateProfile({ pregnancy: e.target.checked });
              }}
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>
      </div>
    </div>
  );
}
