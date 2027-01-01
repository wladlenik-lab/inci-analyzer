import { clsx } from 'clsx';
import { Droplets, Eye, Languages, Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import type { UserProfile } from '../../../types';
import { Row, RowGroup, Segmented } from '../../../components/ui';

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: (key: string) => string;
}

/** Тема, язык и показ нераспознанного. Меняются сразу, без отдельного экрана. */
export function SettingsSection({ profile, updateProfile, t }: Props) {
  return (
    <RowGroup testId="profile-preferences">
      <div className="space-y-2.5 px-4 py-4">
        <p className="text-text-primary text-[15px] font-medium">{t('profile.theme')}</p>
        <Segmented
          label={t('profile.theme')}
          value={profile.theme || 'system'}
          onChange={(theme) => updateProfile({ theme })}
          options={[
            { id: 'light', label: t('profile.themeLight'), icon: Sun },
            { id: 'dark', label: t('profile.themeDark'), icon: Moon },
            { id: 'system', label: t('profile.auto'), icon: Smartphone },
          ]}
        />
      </div>
      <div className="space-y-2.5 px-4 py-4">
        <p className="text-text-primary flex items-center gap-2 text-[15px] font-medium">
          <Languages size={18} aria-hidden className="text-primary" />
          {t('profile.analysisLanguage')}
        </p>
        <Segmented
          label={t('profile.analysisLanguage')}
          value={profile.language}
          onChange={(language) => updateProfile({ language })}
          options={[
            { id: 'ru', label: t('profile.languages.ru') },
            { id: 'en', label: t('profile.languages.en') },
          ]}
        />
      </div>
      <Row
        icon={Droplets}
        title={t('profile.homeCare')}
        hint={t('profile.homeCareSub')}
        trailing={
          <Switch
            label={t('profile.homeCare')}
            on={profile.homeCare !== false}
            onChange={(homeCare) => updateProfile({ homeCare })}
          />
        }
      />
      <Row
        icon={ShieldCheck}
        title={t('profile.strictMode')}
        hint={t('profile.strictModeSub')}
        trailing={
          <Switch
            label={t('profile.strictMode')}
            on={Boolean(profile.strictMode)}
            onChange={(strictMode) => updateProfile({ strictMode })}
          />
        }
      />
      <Row
        icon={Eye}
        title={t('profile.unknownIngredients')}
        hint={t('profile.unknownIngredientsSub')}
        trailing={
          <Switch
            label={t('profile.unknownIngredients')}
            on={Boolean(profile.showUnknownIngredients)}
            onChange={(showUnknownIngredients) => updateProfile({ showUnknownIngredients })}
          />
        }
      />
    </RowGroup>
  );
}

function Switch({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={clsx(
        'flex h-8 w-13 shrink-0 items-center rounded-full p-1',
        on ? 'bg-primary justify-end' : 'bg-border-main justify-start',
      )}
    >
      <span className="bg-surface h-6 w-6 rounded-full" />
    </button>
  );
}
