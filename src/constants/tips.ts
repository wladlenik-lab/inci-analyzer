import { useTranslation } from "../i18n";
import type { Language } from "../i18n";

export function getTips(language: Language): string[] {
  const { t } = useTranslation(language);
  const tips = t("home.tips" as any);
  return Array.isArray(tips) ? tips as string[] : [];
}
