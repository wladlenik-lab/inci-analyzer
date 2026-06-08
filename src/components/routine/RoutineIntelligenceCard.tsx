import { useState } from "react";
import {
  AlertTriangle,
  Clock,
  Sun,
  Moon,
  Layers,
  CalendarDays,
  ChevronDown,
} from "lucide-react";
import { useAppStore } from "../../store";
import { useTranslation } from "../../i18n";
import type { RoutineIntelligence } from "../../types";

/**
 * Routine-level overlay card for the Cosmetic Bag analysis result.
 *
 * Surfaces four families of insights that the existing pairwise conflict
 * detector misses:
 *   1) Active overlap — same active class in two+ products.
 *   2) Layering order with waiting times for AM and PM sessions.
 *   3) Photostability warnings — PM-only actives placed in AM, missing SPF.
 *   4) Seasonal advice for the chosen season.
 *
 * Designed to be additive: if `intelligence` is missing or empty, the
 * card renders nothing.
 */

interface Props {
  intelligence?: RoutineIntelligence;
}

const SEVERITY_CLASS = {
  high: "bg-status-danger-light text-status-danger border-status-danger-border",
  medium:
    "bg-status-warning-light text-status-warning border-status-warning-border",
  low: "bg-surface-secondary text-text-secondary border-border-light",
} as const;

function formatWait(seconds: number, t: (key: string) => any): string {
  if (seconds <= 0) return t('routineIntelligence.immediately');
  if (seconds < 60) return t('routineIntelligence.waitSeconds').replace('{{n}}', String(seconds));
  const minutes = Math.round(seconds / 60);
  return t('routineIntelligence.waitMinutes').replace('{{n}}', String(minutes));
}

export function RoutineIntelligenceCard({ intelligence }: Props) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [open, setOpen] = useState<"overlap" | "am" | "pm" | "photo" | null>(
    "overlap",
  );

  if (!intelligence) return null;

  const {
    overlaps,
    amLayering,
    pmLayering,
    photostabilityWarnings,
    seasonal,
  } = intelligence;

  const hasContent =
    overlaps.length > 0 ||
    amLayering.length > 0 ||
    pmLayering.length > 0 ||
    photostabilityWarnings.length > 0 ||
    (seasonal && seasonal.notes.length > 0);

  if (!hasContent) return null;

  const Section = ({
    id,
    title,
    icon,
    badge,
    children,
  }: {
    id: typeof open;
    title: string;
    icon: React.ReactNode;
    badge?: string;
    children: React.ReactNode;
  }) => {
    const isOpen = open === id;
    return (
      <div className="border-b border-border-light last:border-0">
        <button
          type="button"
          onClick={() => setOpen(isOpen ? null : id)}
          className="w-full flex items-center gap-2 py-3 text-left active:opacity-60"
        >
          <span className="text-primary">{icon}</span>
          <span className="flex-1 font-sans font-medium text-[14px] text-text-primary">
            {title}
          </span>
          {badge && (
            <span className="text-[11px] font-medium text-text-secondary bg-surface-secondary px-2 py-0.5 rounded-full">
              {badge}
            </span>
          )}
          <ChevronDown
            size={16}
            className={`text-text-tertiary transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
        {isOpen && <div className="pb-3">{children}</div>}
      </div>
    );
  };

  return (
    <section
      className="bg-surface border border-border-main rounded-2xl px-4 shadow-sm mt-4"
      aria-label={t('routineIntelligence.ariaLabel')}
    >
      <header className="pt-3 pb-1">
        <h2 className="font-serif text-[18px] text-text-primary">
          {t('routineIntelligence.title')}
        </h2>
        <p className="text-[12px] text-text-tertiary leading-snug">
          {t('routineIntelligence.subtitle')}
        </p>
      </header>

      {overlaps.length > 0 && (
        <Section
          id="overlap"
          title={t('routineIntelligence.overlapSection')}
          icon={<AlertTriangle size={16} />}
          badge={`${overlaps.length}`}
        >
          <ul className="space-y-2">
            {overlaps.map((o) => (
              <li
                key={o.activeClass}
                className={`text-[13px] border rounded-lg p-2 ${SEVERITY_CLASS[o.severity]}`}
              >
                <div className="font-medium">
                  {o.labelRu} · {t('routineIntelligence.products').replace('{{count}}', String(o.products.length))}
                </div>
                <div className="text-[12px] mt-0.5 opacity-80">
                  {o.products.join(" · ")}
                </div>
                {o.adviceRu && (
                  <div className="text-[12px] mt-1 opacity-90">{o.adviceRu}</div>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {amLayering.length > 0 && (
        <Section
          id="am"
          title={t('routineIntelligence.amSection')}
          icon={<Sun size={16} />}
          badge={t('routineIntelligence.steps').replace('{{count}}', String(amLayering.length))}
        >
          <LayerList steps={amLayering} t={t} />
        </Section>
      )}

      {pmLayering.length > 0 && (
        <Section
          id="pm"
          title={t('routineIntelligence.pmSection')}
          icon={<Moon size={16} />}
          badge={t('routineIntelligence.steps').replace('{{count}}', String(pmLayering.length))}
        >
          <LayerList steps={pmLayering} t={t} />
        </Section>
      )}

      {photostabilityWarnings.length > 0 && (
        <Section
          id="photo"
          title={t('routineIntelligence.photoSection')}
          icon={<Layers size={16} />}
          badge={`${photostabilityWarnings.length}`}
        >
          <ul className="space-y-2">
            {photostabilityWarnings.map((w, i) => (
              <li
                key={`${w.productName}-${i}`}
                className={`text-[13px] border rounded-lg p-2 ${SEVERITY_CLASS[w.severity]}`}
              >
                <div className="font-medium">{w.productName}</div>
                <div className="text-[12px] mt-0.5 opacity-90">{w.issueRu}</div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {seasonal && seasonal.notes.length > 0 && (
        <div className="border-t border-border-light pt-3 pb-3 flex gap-2">
          <CalendarDays size={16} className="text-primary shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-sans font-medium text-[13px] text-text-primary mb-1">
              {t('routineIntelligence.seasonalSection')} ({seasonal.season})
            </div>
            <ul className="text-[12px] text-text-secondary space-y-0.5">
              {seasonal.notes.map((n) => (
                <li key={n}>· {n}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

function LayerList({ steps, t }: { steps: RoutineIntelligence["amLayering"]; t: (key: string) => any }) {
  return (
    <ol className="space-y-2">
      {steps.map((s) => (
        <li
          key={`${s.order}-${s.productName}`}
          className="flex items-start gap-2 text-[13px]"
        >
          <span className="w-5 h-5 rounded-full bg-primary text-white text-[11px] font-medium flex items-center justify-center shrink-0">
            {s.order}
          </span>
          <div className="flex-1">
            <div className="text-text-primary">
              <span className="font-medium">{s.layerLabelRu}</span>
              <span className="text-text-tertiary"> · {s.productName}</span>
            </div>
            {s.noteRu && (
              <div className="text-[11px] text-text-tertiary leading-snug">
                {s.noteRu}
              </div>
            )}
          </div>
          {s.waitSeconds > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] text-text-secondary bg-surface-secondary px-2 py-0.5 rounded-full">
              <Clock size={10} />
              {formatWait(s.waitSeconds, t)}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
