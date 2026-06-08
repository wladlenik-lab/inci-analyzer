import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { createProgressEntry, fetchProgressEntries, compressImage } from '../../services';
import { ProgressEntry } from '../../types';
import { Smile, Frown, Meh, TrendingUp, Calendar, Save, Camera, Download, Link2 } from 'lucide-react';
import { EmptyState } from '../common';

export function ProgressDiary() {
  const { addToast, history, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // New entry form
  const [moodScore, setMoodScore] = useState(5);
  const [symptomLevel, setSymptomLevel] = useState(1);
  const [note, setNote] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string>('');

  useEffect(() => {
    loadEntries();
  }, []);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const data = await fetchProgressEntries();
      setEntries(data);
    } catch (err) {
      addToast(t('progress.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!note.trim()) {
      addToast(t('progress.noteRequired'), 'warning');
      return;
    }
    setSaving(true);
    try {
      await createProgressEntry({ moodScore, symptomLevel, note, photoUrl: photoUrl || undefined, analysisId: selectedAnalysisId || undefined });
      addToast(t('progress.entrySaved'), 'success');
      setNote('');
      setMoodScore(5);
      setSymptomLevel(1);
      setPhotoUrl(null);
      setSelectedAnalysisId('');
      await loadEntries();
    } catch (err) {
      addToast(t('progress.entrySaveError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const base64 = await compressImage(file, 800);
      setPhotoUrl(base64);
    } catch {
      addToast(t('progress.photoError'), 'error');
    }
  };

  const moodIcon = (score: number) => {
    if (score >= 7) return <Smile size={18} className="text-status-good" />;
    if (score >= 4) return <Meh size={18} className="text-amber-500" />;
    return <Frown size={18} className="text-status-bad" />;
  };

  const locale = profile.language === 'en' ? 'en-US' : 'ru-RU';

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  };

  const exportDiary = () => {
    const header = t('cosmeticBag.exportHeaders') + '\n';
    const rows = entries
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .map((e) => {
        const date = new Date(e.createdAt).toLocaleDateString(locale);
        const analysis = e.analysisId
          ? t('cosmeticBag.ingredientDetail.yes')
          : t('cosmeticBag.ingredientDetail.no');
        return `${date},${e.moodScore},${e.symptomLevel},"${(e.note || '').replace(/"/g, '""')}",${analysis}`;
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `diary-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const [hoveredPoint, setHoveredPoint] = useState<{
    x: number;
    moodY: number;
    symptomY: number;
    date: string;
    moodScore: number;
    symptomLevel: number;
  } | null>(null);

  const chartData = useMemo(() => {
    const data = [...entries]
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(-30);

    if (data.length < 2) return null;

    const width = 320;
    const height = 130;
    const paddingLeft = 24;
    const maxIndex = Math.max(1, data.length - 1);

    const points = data.map((entry, index) => {
      const x = paddingLeft + (index / maxIndex) * (width - paddingLeft - 4);
      const moodY = height - 8 - ((entry.moodScore - 1) / 9) * (height - 16);
      const symptomY = height - 8 - ((entry.symptomLevel - 1) / 9) * (height - 16);
      return {
        x,
        moodY,
        symptomY,
        date: formatDate(entry.createdAt),
        moodScore: entry.moodScore,
        symptomLevel: entry.symptomLevel,
      };
    });

    const moodLine = points.map((p) => `${p.x},${p.moodY}`).join(' ');
    const symptomLine = points.map((p) => `${p.x},${p.symptomY}`).join(' ');

    const moodArea = `M${paddingLeft},${height} ${moodLine} L${width-4},${height} Z`;
    const symptomArea = `M${paddingLeft},${height} ${symptomLine} L${width-4},${height} Z`;

    const labels = [data[0], data[Math.floor(data.length / 2)], data[data.length - 1]].map((entry) =>
      formatDate(entry.createdAt),
    );

    return { points, moodLine, symptomLine, moodArea, symptomArea, labels, width, height, paddingLeft };
  }, [entries]);

  return (
    <div className="flex-1 flex flex-col overflow-y-auto px-4 pt-4 pb-24">
      {/* New Entry Form */}
      <div className="bg-surface rounded-2xl p-4 border border-border-light mb-4">
        <h3 className="text-[14px] font-semibold text-text-primary mb-3 flex items-center gap-2">
          <TrendingUp size={16} className="text-primary" />
          {t('progress.newEntry')}
        </h3>

        {/* Mood Slider */}
        <div className="mb-3">
          <label className="text-[12px] text-text-tertiary mb-1 block">{t('progress.moodValue', { score: moodScore })}</label>
          <input
            type="range"
            min={1}
            max={10}
            value={moodScore}
            onChange={(e) => setMoodScore(Number(e.target.value))}
            className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-primary/20 accent-primary"
          />
          <div className="flex justify-between mt-1">
            <Smile size={14} className="text-status-good" />
            <Meh size={14} className="text-text-tertiary" />
            <Frown size={14} className="text-status-bad" />
          </div>
        </div>

        {/* Symptom Slider */}
        <div className="mb-3">
          <label className="text-[12px] text-text-tertiary mb-1 block">{t('progress.symptomValue', { level: symptomLevel })}</label>
          <input
            type="range"
            min={1}
            max={10}
            value={symptomLevel}
            onChange={(e) => setSymptomLevel(Number(e.target.value))}
            className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-status-bad/20 accent-status-bad"
          />
          <div className="flex justify-between mt-1 text-[10px] text-text-tertiary">
            <span>{t('progress.symptomNone')}</span>
            <span>{t('progress.symptomMedium')}</span>
            <span>{t('progress.symptomStrong')}</span>
          </div>
        </div>

        {/* Link analysis */}
        <div className="mb-3">
          <label className="text-[12px] text-text-tertiary mb-1 flex items-center gap-1">
            <Link2 size={12} /> {t('progress.linkAnalysis')}
          </label>
          <select
            value={selectedAnalysisId}
            onChange={(e) => setSelectedAnalysisId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-background border border-border-main text-[13px] text-text-primary focus:outline-none focus:border-primary/50"
          >
            <option value="">{t('progress.noAnalysisSelected')}</option>
            {history.map((a) => (
              <option key={a.id} value={a.id}>
                {a.productTypeRu || a.productType || t('progress.analysisLabel')} ({new Date(a.date).toLocaleDateString(locale, { day: 'numeric', month: 'short' })})
              </option>
            ))}
          </select>
        </div>

        {/* Note */}
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('progress.notePlaceholder')}
          rows={3}
          className="w-full px-3 py-2 rounded-xl bg-background border border-border-main text-[13px] text-text-primary placeholder:text-text-tertiary resize-none focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 mb-3"
        />

        <label className="h-11 mb-3 rounded-xl border border-border-main bg-background flex items-center justify-center gap-2 text-[13px] text-text-secondary cursor-pointer active:opacity-80">
          <Camera size={16} className="text-primary" />
          {photoUrl ? t('progress.photoAdded') : t('progress.addPhoto')}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoPick}
            className="hidden"
          />
        </label>

        {photoUrl ? (
          <div className="mb-3 rounded-xl overflow-hidden border border-border-main">
            <img src={photoUrl} alt={t('progress.photoAlt')} className="w-full h-[140px] object-cover" />
          </div>
        ) : null}

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full h-11 rounded-xl bg-primary text-white font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Save size={16} />
          {saving ? t('progress.loading') + '...' : t('progress.saveEntry')}
        </button>
      </div>

      {/* Entries List */}
      <div className="bg-surface rounded-2xl border border-border-light overflow-hidden">
        <div className="px-4 py-4 border-b border-border-light bg-surface">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[13px] font-semibold text-text-primary">{t('progress.trendTitle')}</span>
            <div className="flex items-center gap-3 text-[11px] text-text-tertiary">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-status-good" />
                {t('progress.moodLegend')}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-status-bad" />
                {t('progress.symptomsLegend')}
              </span>
            </div>
          </div>

          {chartData ? (
            <div className="relative">
              <svg viewBox={`0 0 ${chartData.width} ${chartData.height}`} className="w-full h-[130px]">
                {/* Grid Lines */}
                {[0, 2.5, 5, 7.5, 10].map((val) => {
                  const y = chartData.height - 8 - (val / 10) * (chartData.height - 16);
                  return (
                    <line
                      key={val}
                      x1={chartData.paddingLeft}
                      y1={y}
                      x2={chartData.width - 4}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity="0.05"
                      strokeDasharray="4 4"
                    />
                  );
              })}

              {/* Y-axis labels */}
              <text x={4} y={chartData.height - 8} className="text-[9px] font-bold fill-text-tertiary">0</text>
              <text x={4} y={12} className="text-[9px] font-bold fill-text-tertiary">10</text>

              {/* Mood Area & Line */}
                <path
                  d={chartData.moodArea}
                  fill="url(#moodGradient)"
                  fillOpacity="0.1"
                />
                <polyline
                  points={chartData.moodLine}
                  fill="none"
                  stroke="#4A90E2"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Symptom Area & Line */}
                <path
                  d={chartData.symptomArea}
                  fill="url(#symptomGradient)"
                  fillOpacity="0.1"
                />
                <polyline
                  points={chartData.symptomLine}
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Definitions for Gradients */}
                <defs>
                  <linearGradient id="moodGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4A90E2" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#4A90E2" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="symptomGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Data Points */}
                {chartData.points.map((p, i) => (
                  <g key={i}>
                    <circle
                      cx={p.x}
                      cy={p.moodY}
                      r="3"
                      fill="#4A90E2"
                      stroke="white"
                      strokeWidth="1.5"
                      onMouseEnter={() => setHoveredPoint(p)}
                      onMouseLeave={() => setHoveredPoint(null)}
                    />
                    <circle
                      cx={p.x}
                      cy={p.symptomY}
                      r="3"
                      fill="#F43F5E"
                      stroke="white"
                      strokeWidth="1.5"
                      onMouseEnter={() => setHoveredPoint(p)}
                      onMouseLeave={() => setHoveredPoint(null)}
                    />
                  </g>
                ))}
              </svg>

              {/* Hover tooltip */}
              {hoveredPoint && (
                <div
                  className="absolute pointer-events-none z-10 bg-surface border border-border-main rounded-xl shadow-lg px-3 py-2 text-[11px] text-text-primary"
                  style={{
                    left: `${((hoveredPoint.x / chartData.width) * 100)}%`,
                    top: `${(Math.min(hoveredPoint.moodY, hoveredPoint.symptomY) / chartData.height) * 100}%`,
                    transform: 'translate(-50%, -120%)',
                  }}
                >
                  <div className="font-semibold mb-0.5">{hoveredPoint.date}</div>
                  <div className="flex items-center gap-1 text-status-good">
                    <span className="w-1.5 h-1.5 rounded-full bg-current inline-block" />
                    {t('progress.moodLegend')} {hoveredPoint.moodScore}/10
                  </div>
                  <div className="flex items-center gap-1 text-status-bad">
                    <span className="w-1.5 h-1.5 rounded-full bg-current inline-block" />
                    {t('progress.symptomsLegend')} {hoveredPoint.symptomLevel}/10
                  </div>
                </div>
              )}

              <div className="mt-1 flex items-center justify-between text-[10px] text-text-tertiary">
                <span>{chartData.labels[0]}</span>
                <span>{chartData.labels[1]}</span>
                <span>{chartData.labels[2]}</span>
              </div>
            </div>
          ) : (
            <p className="text-[12px] text-text-tertiary">{t('progress.chartHint')}</p>
          )}
        </div>

        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-primary" />
            <span className="text-[13px] font-semibold text-text-primary">{t('progress.entriesHistory')}</span>
            <span className="text-[11px] text-text-tertiary">({entries.length})</span>
          </div>
          {entries.length > 0 && (
            <button
              onClick={exportDiary}
              className="flex items-center gap-1 text-[11px] text-primary font-medium hover:underline"
            >
              <Download size={12} /> {t('progress.export')}
            </button>
          )}
        </div>

        {loading ? (
          <div className="px-4 py-8 text-center text-[13px] text-text-tertiary animate-pulse">{t('progress.loading')}...</div>
        ) : entries.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title={t('progress.noEntriesTitle')}
            description={t('progress.noEntriesDesc')}
          />
        ) : (
          <div className="divide-y divide-border-light">
            {entries.map((entry) => (
              <div key={entry.id} className="px-4 py-3 hover:bg-surface-secondary/30 transition-colors">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    {moodIcon(entry.moodScore)}
                    <span className="text-[12px] font-medium text-text-primary">{formatDate(entry.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-status-bad/10 text-status-bad">
                      {t('progress.symptomsBadge', { level: entry.symptomLevel })}
                    </span>
                  </div>
                </div>
                {entry.analysisId && (
                  <div className="flex items-center gap-1 mt-1">
                    <Link2 size={10} className="text-primary" />
                    <span className="text-[10px] text-primary">{t('progress.linkedToAnalysis')}</span>
                  </div>
                )}
                {entry.note && (
                  <p className="text-[12px] text-text-secondary leading-relaxed mt-1">{entry.note}</p>
                )}
                {entry.photoUrl ? (
                  <img
                    src={entry.photoUrl}
                    alt={t('progress.photoAlt')}
                    className="mt-2 w-full h-[130px] object-cover rounded-lg border border-border-main"
                  />
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
