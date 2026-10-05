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

type Translator = (key: string) => string;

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

  const HAIR_TYPE_LABELS = t('profile.hairTypes') as unknown as Record<HairType, string>;
  const HAIR_THICKNESS_LABELS = t('profile.hairThicknessOptions') as unknown as Record<
    HairThickness,
    string
  >;
  const SCALP_TYPE_LABELS = t('profile.scalpTypeOptions') as unknown as Record<ScalpType, string>;
  const HAIR_POROSITY_LABELS = t('profile.hairPorosityOptions') as unknown as Record<
    HairPorosity,
    string
  >;
  const HAIR_CONCERN_LABELS = t('profile.hairConcernsList') as unknown as Record<
    HairConcern,
    string
  >;

  const controlWrap =
    'inline-flex items-center justify-between rounded-xl px-3 text-[14px] h-9 w-45 shrink-0 ' +
    'bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 ' +
    'border border-border-main';

  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.myHairProfile')}
      </h3>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        {/* Hair type */}
        <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Scissors size={18} className="text-primary shrink-0" />
            <span className="text-text-primary truncate font-sans text-[15px] font-medium">
              {t('profile.hairType')}
            </span>
          </div>
          <Select.Root
            value={profile.hairType || undefined}
            onValueChange={(value) => {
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
              <Select.Content className="border-border-main z-50 w-45 overflow-hidden rounded-xl border bg-white shadow-lg">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-text-tertiary hover:bg-surface-secondary focus:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(HAIR_TYPE_LABELS).map(([key, label]) => (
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

        {/* Hair thickness */}
        <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Heart size={18} className="text-primary shrink-0" />
            <span className="text-text-primary truncate font-sans text-[15px] font-medium">
              {t('profile.hairThickness')}
            </span>
          </div>
          <Select.Root
            value={profile.hairThickness || undefined}
            onValueChange={(value) => {
              updateProfile({
                hairThickness: value === NONE ? undefined : (value as HairThickness),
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
              <Select.Content className="border-border-main z-50 w-45 overflow-hidden rounded-xl border bg-white shadow-lg">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-text-tertiary hover:bg-surface-secondary focus:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(HAIR_THICKNESS_LABELS).map(([key, label]) => (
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

        {/* Hair porosity */}
        <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Heart size={18} className="text-primary shrink-0" />
            <span className="text-text-primary truncate font-sans text-[15px] font-medium">
              {t('profile.hairPorosity')}
            </span>
          </div>
          <Select.Root
            value={profile.hairPorosity || undefined}
            onValueChange={(value) => {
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
              <Select.Content className="border-border-main z-50 w-45 overflow-hidden rounded-xl border bg-white shadow-lg">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-text-tertiary hover:bg-surface-secondary focus:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(HAIR_POROSITY_LABELS).map(([key, label]) => (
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

        {/* Curl type (2A–4C) — for wavy/curly/coily */}
        {showCurlType && (
          <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Scissors size={18} className="text-primary shrink-0" />
              <span className="text-text-primary truncate font-sans text-[15px] font-medium">
                {t('profile.curlType')}
              </span>
            </div>
            <Select.Root
              value={profile.curlType || undefined}
              onValueChange={(value) => {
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
                <Select.Content className="border-border-main z-50 w-55 overflow-hidden rounded-xl border bg-white shadow-lg">
                  <Select.Viewport className="p-1">
                    <Select.Item
                      value={undefined as unknown as string}
                      className="text-text-tertiary hover:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
                    >
                      <Select.ItemText>{t('profile.autoCurl')}</Select.ItemText>
                    </Select.Item>
                    {curlOptions.map((key) => (
                      <Select.Item
                        key={key}
                        value={key}
                        className="text-text-primary hover:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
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
        <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <AlertCircle size={18} className="text-primary shrink-0" />
            <span className="text-text-primary truncate font-sans text-[15px] font-medium">
              {t('profile.scalpType')}
            </span>
          </div>
          <Select.Root
            value={profile.scalpType || undefined}
            onValueChange={(value) => {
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
              <Select.Content className="border-border-main z-50 w-45 overflow-hidden rounded-xl border bg-white shadow-lg">
                <Select.Viewport className="p-1">
                  <Select.Item
                    value={NONE}
                    className="text-text-tertiary hover:bg-surface-secondary focus:bg-surface-secondary relative flex h-9 cursor-pointer items-center rounded-lg px-3 text-[14px] select-none focus:outline-none"
                  >
                    <Select.ItemText>{t('profile.notSelected')}</Select.ItemText>
                  </Select.Item>
                  {Object.entries(SCALP_TYPE_LABELS).map(([key, label]) => (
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

        {/* Color treated toggle */}
        <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <Heart size={18} className="text-primary mt-0.5 shrink-0" />
            <div className="min-w-0">
              <span className="text-text-primary block font-sans text-[15px] font-medium">
                {t('profile.colorTreated')}
              </span>
              <span className="text-text-tertiary block truncate font-sans text-[12px]">
                {t('profile.colorTreatedSub')}
              </span>
            </div>
          </div>
          <label className="relative ml-2 inline-flex shrink-0 cursor-pointer items-center">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={!!profile.colorTreated}
              onChange={(e) => {
                updateProfile({ colorTreated: e.target.checked });
              }}
            />
            <div className="peer peer-checked:bg-primary h-6 w-11 rounded-full bg-gray-200 peer-focus:outline-none after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
          </label>
        </div>

        {/* Hair concerns chips */}
        <div className="px-4 py-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-primary shrink-0" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {t('profile.hairConcerns')}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 pl-6.5">
            {(profile.hairConcerns || []).map((concern) => (
              <div
                key={concern}
                className="bg-primary-light border-primary/20 flex items-center gap-1.5 rounded-full border px-3 py-1.5"
              >
                <span className="text-primary font-sans text-[12px] font-medium">
                  {HAIR_CONCERN_LABELS[concern] || concern}
                </span>
                <button
                  onClick={() => {
                    updateProfile({
                      hairConcerns: (profile.hairConcerns || []).filter((c) => c !== concern),
                    });
                  }}
                  className="hover:bg-primary/10 rounded-full p-0.5"
                  aria-label={t('common.delete')}
                >
                  <X size={10} className="text-primary" />
                </button>
              </div>
            ))}
            <button
              onClick={() => {
                setConcernsModalOpen(true);
              }}
              className="border-1.5 border-primary active:bg-primary-light hover:bg-primary-light/50 flex items-center gap-1 rounded-full border-dashed px-3 py-1.5 transition-colors"
            >
              <Plus size={12} className="text-primary" />
              <span className="text-primary font-sans text-[12px] font-medium">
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
