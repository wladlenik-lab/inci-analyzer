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
  CurlType,
} from '../../../types';

type Translator = (key: string) => string;

const NONE = '__none__';

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: Translator;
  /** Open by default when the current context is hair care. */
  defaultOpen?: boolean;
}

const CURL_TYPE_FALLBACK: Record<CurlType, string> = {
  '2a': '2A',
  '2b': '2B',
  '2c': '2C',
  '3a': '3A',
  '3b': '3B',
  '3c': '3C',
  '4a': '4A',
  '4b': '4B',
  '4c': '4C',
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
export function HairProfileSection({ profile, updateProfile, t, defaultOpen = false }: Props) {
  const [concernsModalOpen, setConcernsModalOpen] = useState(false);
  const curlOptions = curlOptionsForHairType(profile.hairType);
  const showCurlType = curlOptions.length > 0;
  const hasHairData = Boolean(
    profile.hairType ||
    profile.hairThickness ||
    profile.hairDensity ||
    profile.scalpType ||
    profile.curlType ||
    profile.colorTreated ||
    (profile.hairConcerns && profile.hairConcerns.length > 0),
  );
  // Дефолты триггера/стора — не ввод человека: бейдж «Заполнено» на нетронутом
  // профиле врал о действии пользователя (бета-аудит 11.12.2026).
  const isDefaultHair =
    (profile.hairType ?? 'straight') === 'straight' &&
    (profile.hairThickness ?? 'medium') === 'medium' &&
    (profile.scalpType ?? 'normal') === 'normal' &&
    !profile.hairDensity &&
    !profile.curlType &&
    !profile.colorTreated &&
    (profile.hairConcerns ?? []).length === 0;
  const hairBadge = !hasHairData
    ? t('profile.hairProfileOptional')
    : isDefaultHair
      ? t('profile.hairProfileDefault')
      : t('profile.hairProfileFilled');

  const HAIR_TYPE_LABELS = t('profile.hairTypes') as unknown as Record<HairType, string>;
  const HAIR_THICKNESS_LABELS = t('profile.hairThicknessOptions') as unknown as Record<
    HairThickness,
    string
  >;
  const SCALP_TYPE_LABELS = t('profile.scalpTypeOptions') as unknown as Record<ScalpType, string>;
  const HAIR_CONCERN_LABELS = t('profile.hairConcernsList') as unknown as Record<
    HairConcern,
    string
  >;
  const CURL_TYPE_LABELS = t('curlTypes') as unknown as Record<CurlType, string> | string;
  const curlLabel = (key: CurlType) =>
    typeof CURL_TYPE_LABELS === 'object' && CURL_TYPE_LABELS?.[key]
      ? CURL_TYPE_LABELS[key]
      : CURL_TYPE_FALLBACK[key];

  const controlWrap =
    'inline-flex items-center justify-between rounded-xl px-3 text-[13.5px] h-11 w-40 max-w-[42%] shrink-0 ' +
    'bg-surface text-primary shadow-sm hover:bg-surface-secondary focus:outline-none focus:ring-2 focus:ring-primary/20 ' +
    'border border-border-main';

  return (
    <div className="mt-6">
      <details
        id="profile-hair"
        open={hasHairData || defaultOpen}
        data-testid="hair-profile-details"
        className="group mx-4"
      >
        <summary className="bg-surface border-border-main flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl border px-4 py-3 shadow-sm">
          <span className="text-text-primary font-sans text-[15px] font-semibold">
            {t('profile.myHairProfile')}
          </span>
          <span className="text-text-tertiary min-w-0 flex-1 truncate text-right font-sans text-[11px]">
            {hairBadge}
          </span>
          <ChevronDown
            size={16}
            className="text-text-tertiary shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="bg-surface border-border-main mt-2 overflow-hidden rounded-2xl border shadow-sm">
          {/* Hair type */}
          <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Scissors size={18} className="text-primary shrink-0" />
              <span className="text-text-primary font-sans text-[14.5px] leading-snug font-medium">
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
                <Select.Content className="border-border-main bg-surface z-50 w-45 overflow-hidden rounded-xl border shadow-lg">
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
              <span className="text-text-primary font-sans text-[14.5px] leading-snug font-medium">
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
                <Select.Content className="border-border-main bg-surface z-50 w-45 overflow-hidden rounded-xl border shadow-lg">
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

          {/* Пористость волос из профиля убрана полностью: настройка никем не
            понимается, а её значения подставлялись в разбор как «ваши». */}

          {/* Curl type (2A–4C) — for wavy/curly/coily */}
          {showCurlType && (
            <div className="border-border-light flex min-h-13 items-center justify-between gap-3 border-b px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Scissors size={18} className="text-primary shrink-0" />
                <span className="text-text-primary font-sans text-[14.5px] leading-snug font-medium">
                  {t('profile.curlType')}
                </span>
              </div>
              <Select.Root
                value={profile.curlType || undefined}
                onValueChange={(value) => {
                  updateProfile({
                    curlType: value === NONE ? undefined : (value as CurlType),
                  });
                }}
              >
                <Select.Trigger className={controlWrap}>
                  <Select.Value className="truncate" placeholder={t('profile.auto')} />
                  <Select.Icon>
                    <ChevronDown size={14} />
                  </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Content className="border-border-main bg-surface z-50 w-55 overflow-hidden rounded-xl border shadow-lg">
                    <Select.Viewport className="p-1">
                      {/* UI-02: Radix Select.Item не принимает value=undefined
                          (краш при открытии). «Авто» — сентинел NONE, как в
                          селекте толщины волос. */}
                      <Select.Item
                        value={NONE}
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
                          <Select.ItemText>{curlLabel(key)}</Select.ItemText>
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
              <span className="text-text-primary font-sans text-[14.5px] leading-snug font-medium">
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
                <Select.Content className="border-border-main bg-surface z-50 w-45 overflow-hidden rounded-xl border shadow-lg">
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
                <span className="text-text-tertiary block font-sans text-[12px] leading-snug">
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
              <div className="peer peer-checked:bg-primary bg-border-main h-6 w-11 rounded-full peer-focus:outline-none after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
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
                className="border-1.5 border-primary active:bg-primary-light hover:bg-primary-light/50 flex min-h-11 items-center gap-1 rounded-full border-dashed px-3 py-1.5 transition-colors"
              >
                <Plus size={12} className="text-primary" />
                <span className="text-primary font-sans text-[12px] font-medium">
                  {t('common.add')}
                </span>
              </button>
            </div>
          </div>
        </div>
      </details>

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
