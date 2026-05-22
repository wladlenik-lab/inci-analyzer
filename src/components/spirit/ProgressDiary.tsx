import React, { useEffect, useState } from 'react';
import { useAppStore } from '../../store';
import { createProgressEntry, fetchProgressEntries } from '../../services';
import { ProgressEntry } from '../../types';
import { Smile, Frown, Meh, TrendingUp, Calendar, Save, Trash2 } from 'lucide-react';

export function ProgressDiary() {
  const { addToast } = useAppStore();
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // New entry form
  const [moodScore, setMoodScore] = useState(5);
  const [symptomLevel, setSymptomLevel] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    loadEntries();
  }, []);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const data = await fetchProgressEntries();
      setEntries(data);
    } catch (err) {
      addToast('Не удалось загрузить дневник', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!note.trim()) {
      addToast('Добавьте заметку', 'warning');
      return;
    }
    setSaving(true);
    try {
      await createProgressEntry({ moodScore, symptomLevel, note });
      addToast('Запись сохранена', 'success');
      setNote('');
      setMoodScore(5);
      setSymptomLevel(1);
      await loadEntries();
    } catch (err) {
      addToast('Ошибка сохранения', 'error');
    } finally {
      setSaving(false);
    }
  };

  const moodIcon = (score: number) => {
    if (score >= 7) return <Smile size={18} className="text-status-good" />;
    if (score >= 4) return <Meh size={18} className="text-amber-500" />;
    return <Frown size={18} className="text-status-bad" />;
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto px-4 pt-4 pb-24">
      {/* New Entry Form */}
      <div className="bg-surface rounded-2xl p-4 border border-border-light mb-4">
        <h3 className="text-[14px] font-semibold text-text-primary mb-3 flex items-center gap-2">
          <TrendingUp size={16} className="text-primary" />
          Новая запись
        </h3>

        {/* Mood Slider */}
        <div className="mb-3">
          <label className="text-[12px] text-text-tertiary mb-1 block">Настроение: {moodScore}/10</label>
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
          <label className="text-[12px] text-text-tertiary mb-1 block">Симптомы: {symptomLevel}/10</label>
          <input
            type="range"
            min={1}
            max={10}
            value={symptomLevel}
            onChange={(e) => setSymptomLevel(Number(e.target.value))}
            className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-status-bad/20 accent-status-bad"
          />
          <div className="flex justify-between mt-1 text-[10px] text-text-tertiary">
            <span>Нет</span>
            <span>Средне</span>
            <span>Сильно</span>
          </div>
        </div>

        {/* Note */}
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Что нового с кожей? Новые продукты, реакции, изменения..."
          rows={3}
          className="w-full px-3 py-2 rounded-xl bg-background border border-border-main text-[13px] text-text-primary placeholder:text-text-tertiary resize-none focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 mb-3"
        />

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full h-11 rounded-xl bg-primary text-white font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Save size={16} />
          {saving ? 'Сохранение...' : 'Сохранить запись'}
        </button>
      </div>

      {/* Entries List */}
      <div className="bg-surface rounded-2xl border border-border-light overflow-hidden">
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50 flex items-center gap-2">
          <Calendar size={14} className="text-primary" />
          <span className="text-[13px] font-semibold text-text-primary">История записей</span>
          <span className="text-[11px] text-text-tertiary">({entries.length})</span>
        </div>

        {loading ? (
          <div className="px-4 py-8 text-center text-[13px] text-text-tertiary animate-pulse">Загрузка...</div>
        ) : entries.length === 0 ? (
          <div className="px-4 py-8 text-center text-[13px] text-text-tertiary">
            Пока нет записей. Создай первую — это поможет отслеживать динамику.
          </div>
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
                      Симптомы: {entry.symptomLevel}/10
                    </span>
                  </div>
                </div>
                {entry.note && (
                  <p className="text-[12px] text-text-secondary leading-relaxed mt-1">{entry.note}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
