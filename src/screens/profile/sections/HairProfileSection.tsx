import { useState } from 'react';
import { ChevronDown, Check, Scissors, Heart, AlertCircle, Plus, X } from 'lucide-react';
import * as Select from '@radix-ui/react-select';
import { HairConcernsModal } from '../modals/HairConcernsModal';
import type {
  UserProfile,
  HairType,
  HairThickness,
  ScalpType,
  HairConcern,
  HairPorosity,
  CurlType,
} from '../../../types';

type Translator = (key: string) => any;

const NONE = '__none__';

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: Translator;
}

const CURL_TYPE_LABELS: Record<CurlType, string> = {
  '2a': '2A — лёгкие волны',
  '2b': '2B — волны',
  '2c': '2C — выраженные волны',
  '3a': '3A — крупные локоны',
  '3b': '3B — пружинки',
  '3c': '3C — плотные локоны',
  '4a': '4A — мелкие спирали',
  '4b': '4B — зигзаги',
  '4c': '4C — очень плотные',
};

function curlOptionsForHairType(hairType?: HairType): CurlType[] {
  switch (hairType) {
    case 'wavy':
      return ['2a', '2b', '2c'];
    case 'curly':
      return ['3a', '3b', '3c'];
    case 'coily':
      return ['4a', '4b', '4c'];
    default:
      return [];
  }
}

/**
 * "Мой профиль волос" group: hair type, thickness, scalp type,
 * color treated toggle, hair concerns chips.
 */
export function HairProfileSection({ profile, updateProfile, t }: Props) {
  const [concernsModalOpen, setConcernsModalOpen] = useState(false);
  const curlOptions = curlOptionsForHairType(profile.hairType);
  const showCurlType = curlOptions.length > 0;

  const HAIR_TYPE_LABELS: Record<HairType, string> = t('profile.hairTypes');
  const HAIR_THICKNESS_LABELS: Record<HairThickness, string> = t('profile.hairThicknessOptions');
  const SCALP_TYPE_LABELS: Record<ScalpType, string> = t('profile.scalpTypeOptions');
  const HAIR_POROSITY_LABELS: Record<HairPorosity, string> = t('profile.hairPorosityOptions');
  const HAIR_CONCERN_LABELS: Record<HairConcern, string> = t('profile.hairConcernsList');

  const controlWrap =
    "inline-flex items-center justify-between rounded-xl px-3 text-[14px] h-[36px] w-[180px] shrink-0 " +
    "bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 " +
    "border border-border-main";

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.myHairProfile')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        
        {/* Hair type */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Scissors size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary truncate">
              {t('profile.hairType')}
            </span>
          </div>
          <Select.Root
            value={profile.hairType || undefined}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              const hairType = value === NONE ? undefined : (value as HairType);
              const nextCurl = curlOptionsForHairType(hairType);
              updateProfile({
                hairType,
                curlType:
                  profile.curlType && nextCurl.includes(profile.curlType)
                    ? profile.curlType
                    : undefined,
              });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" placeholder={t('profile.notSelected')} />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 w-[180px]">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-[14px] text-text-tertiary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(HAIR_TYPE_LABELS).map(([key, label]) => (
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

        {/* Hair thickness */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Heart size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary truncate">
              {t('profile.hairThickness')}
            </span>
          </div>
          <Select.Root
            value={profile.hairThickness || undefined}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              updateProfile({ hairThickness: value === NONE ? undefined : (value as HairThickness) });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" placeholder={t('profile.notSelected')} />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 w-[180px]">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-[14px] text-text-tertiary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(HAIR_THICKNESS_LABELS).map(([key, label]) => (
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

        {/* Hair porosity */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Heart size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary truncate">
              {t('profile.hairPorosity')}
            </span>
          </div>
          <Select.Root
            value={profile.hairPorosity || undefined}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              updateProfile({ hairPorosity: value === NONE ? undefined : (value as HairPorosity) });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" placeholder={t('profile.notSelected')} />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 w-[180px]">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-[14px] text-text-tertiary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(HAIR_POROSITY_LABELS).map(([key, label]) => (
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

        {/* Curl type (2A–4C) — for wavy/curly/coily */}
        {showCurlType && (
          <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <Scissors size={18} className="text-primary shrink-0" />
              <span className="font-sans font-medium text-[15px] text-text-primary truncate">
                {t('profile.curlType')}
              </span>
            </div>
            <Select.Root
              value={profile.curlType || undefined}
              onValueChange={(value) => {
                if (navigator.vibrate) navigator.vibrate(10);
                updateProfile({ curlType: value as CurlType });
              }}
            >
              <Select.Trigger className={controlWrap}>
                <Select.Value className="truncate" placeholder={t('profile.auto')} />
                <Select.Icon>
                  <ChevronDown size={14} />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 w-[220px]">
                  <Select.Viewport className="p-1">
                    <Select.Item
                      value={undefined as any}
                      className="text-[14px] text-text-tertiary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:outline-none cursor-pointer"
                    >
                      <Select.ItemText>{t('profile.autoCurl')}</Select.ItemText>
                    </Select.Item>
                    {curlOptions.map((key) => (
                      <Select.Item
                        key={key}
                        value={key}
                        className="text-[14px] text-text-primary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:outline-none cursor-pointer"
                      >
                        <Select.ItemText>{CURL_TYPE_LABELS[key]}</Select.ItemText>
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
        )}

        {/* Scalp type */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <AlertCircle size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary truncate">
              {t('profile.scalpType')}
            </span>
          </div>
          <Select.Root
            value={profile.scalpType || undefined}
            onValueChange={(value) => {
              if (navigator.vibrate) navigator.vibrate(10);
              updateProfile({ scalpType: value === NONE ? undefined : (value as ScalpType) });
            }}
          >
            <Select.Trigger className={controlWrap}>
              <Select.Value className="truncate" placeholder={t('profile.notSelected')} />
              <Select.Icon>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 w-[180px]">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-[14px] text-text-tertiary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(SCALP_TYPE_LABELS).map(([key, label]) => (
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

        {/* Color treated toggle */}
        <div className="px-4 min-h-[52px] py-3 flex items-center justify-between gap-3 border-b border-border-light">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <Heart size={18} className="text-primary shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-sans font-medium text-[15px] text-text-primary block">
                {t('profile.colorTreated')}
              </span>
              <span className="font-sans text-[12px] text-text-tertiary block truncate">
                {t('profile.colorTreatedSub')}
              </span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={!!profile.colorTreated}
              onChange={(e) => {
                if (navigator.vibrate) navigator.vibrate(15);
                updateProfile({ colorTreated: e.target.checked });
              }}
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>

        {/* Hair concerns chips */}
        <div className="px-4 py-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-primary shrink-0" />
            <span className="font-sans font-medium text-[15px] text-text-primary">
              {t('profile.hairConcerns')}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 mt-2 pl-[26px]">
            {(profile.hairConcerns || []).map((concern) => (
              <div
                key={concern}
                className="bg-primary-light border border-primary/20 rounded-full px-3 py-1.5 flex items-center gap-1.5"
              >
                <span className="font-sans font-medium text-[12px] text-primary">
                  {HAIR_CONCERN_LABELS[concern] || concern}
                </span>
                <button
                  onClick={() => {
                    if (navigator.vibrate) navigator.vibrate(10);
                    updateProfile({ 
                      hairConcerns: (profile.hairConcerns || []).filter((c) => c !== concern) 
                    });
                  }}
                  className="p-0.5 rounded-full hover:bg-primary/10"
                  aria-label={t('common.delete')}
                >
                  <X size={10} className="text-primary" />
                </button>
              </div>
            ))}
            <button
              onClick={() => {
                if (navigator.vibrate) navigator.vibrate(10);
                setConcernsModalOpen(true);
              }}
              className="border-[1.5px] border-dashed border-primary rounded-full px-3 py-1.5 flex items-center gap-1 active:bg-primary-light transition-colors hover:bg-primary-light/50"
            >
              <Plus size={12} className="text-primary" />
              <span className="font-sans font-medium text-[12px] text-primary">
                {t('common.add')}
              </span>
            </button>
          </div>
        </div>

      </div>

      <HairConcernsModal
        open={concernsModalOpen}
        onClose={() => setConcernsModalOpen(false)}
        initialConcerns={profile.hairConcerns || []}
        onSave={(hairConcerns) => {
          updateProfile({ hairConcerns });
          setConcernsModalOpen(false);
        }}
        t={t}
      />
    </div>
  );
}
