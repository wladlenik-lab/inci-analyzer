import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookPlus,
  Database,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { supabase } from '../../lib/supabase';
import { loadCosingData } from '../../services/cosingLoader';
import { resolveIngredientsByNamesSync } from '../../services/ingredientDbService';
import { getIngredientFamilyDossier } from '../../services/ingredientFamilyDossiers';
import { pickCuratedQueueNames } from '../../services/queueRecheck';
import { openLink } from '../../services/telegram';
import { SourceBanner } from './AdminSharedUi';
import type { AdminTranslate, Sources, UnknownIngredient } from './adminTypes';

/** Очередь верификации: INCI-имена, которых не хватает базе знаний. */
export function AdminQueueTab({
  items,
  onItemsChange,
  coveredNames,
  pending,
  showSkipped,
  onShowSkippedChange,
  onPublish,
  sources,
  addToast,
  t,
}: {
  items: UnknownIngredient[];
  onItemsChange: React.Dispatch<React.SetStateAction<UnknownIngredient[]>>;
  /** Имена, по которым в базе уже есть экспертная запись. */
  coveredNames: Set<string>;
  /** Объём работы — то же число, что на вкладке. */
  pending: number;
  showSkipped: boolean;
  onShowSkippedChange: React.Dispatch<React.SetStateAction<boolean>>;
  onPublish: (list: UnknownIngredient[]) => void;
  sources: Sources;
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  t: AdminTranslate;
}) {
  const [queueSearch, setQueueSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rechecking, setRechecking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const setShowSkipped = onShowSkippedChange;

  /** Живая подсказка из семейного досье (вычисляется при рендере, без снимков). */
  const familyHint = (name: string): string | null => {
    const d = getIngredientFamilyDossier(name);
    if (!d) return null;
    const p = d.overlay.pregnancySafe;
    const preg =
      p === true
        ? t('admin.hintPregnancySafe')
        : p === false
          ? t('admin.hintPregnancyUnsafe')
          : t('admin.hintPregnancyUnknown');
    const com =
      d.overlay.comedogenic !== undefined
        ? ` · ${t('admin.hintComedogenic')}: ${d.overlay.comedogenic}`
        : '';
    return `${d.displayNameRu} · ${preg}${com}`;
  };

  const toggleSelect = (name: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  /** Поиск по очереди: при 44–100 записях без него админ листает список глазами. */
  const visibleQueue = useMemo(() => {
    const base = showSkipped ? items : items.filter((i) => i.status !== 'skipped');
    const q = queueSearch.trim().toLowerCase();
    return q ? base.filter((i) => i.name.toLowerCase().includes(q)) : base;
  }, [items, showSkipped, queueSearch]);

  /** «Верифицировать следующее»: отмеченные, иначе все pending; по 1–2 за проход. */
  const startVerification = () => {
    const pool =
      selected.size > 0
        ? visibleQueue.filter((i) => selected.has(i.name))
        : visibleQueue.filter((i) => i.status !== 'skipped');
    if (pool.length === 0) {
      addToast(t('admin.queueDone'), 'info');
      return;
    }
    onPublish(pool);
  };

  /**
   * «Перепроверить очередь»: строка, которая уже даёт expert-запись, — это не
   * работа, а мусор. Без такой сверки очередь копила устаревшие записи (45 строк
   * при нуле реальных задач, 23.10.2026). Проверка идёт на клиенте: знания
   * (оверлей + COSING) живут в бандле, в БД их нет — поэтому RPC получает
   * готовый список имён и удаляет только его.
   */
  const recheckQueue = async () => {
    if (rechecking || items.length === 0) return;
    setRechecking(true);
    try {
      await loadCosingData();
      const curated = pickCuratedQueueNames(
        items.map((i) => i.name),
        resolveIngredientsByNamesSync,
      );
      if (curated.length === 0) {
        addToast(t('admin.queueRecheckEmpty'), 'info');
        return;
      }
      const { data, error } = await supabase.rpc('admin_purge_verification_entries', {
        p_names: curated,
      });
      if (error) {
        addToast(t('admin.removeFailed'), 'error');
        return;
      }
      const gone = new Set(curated);
      onItemsChange((prev) => prev.filter((i) => !gone.has(i.name)));
      setSelected((prev) => new Set([...prev].filter((name) => !gone.has(name))));
      addToast(t('admin.queueRecheckDone', { count: Number(data ?? curated.length) }), 'success');
    } catch {
      // Без catch отказ загрузки реестра (offline / битый чанк) улетал
      // unhandled rejection'ом, а админ видел только «ничего не произошло».
      addToast(t('admin.removeFailed'), 'error');
    } finally {
      setRechecking(false);
    }
  };

  /**
   * Экспорт = ТО, ЧТО ВИДНО. Прежняя кнопка «Скопировать список» забирала все
   * строки включая скрытых «пропущенных», и список на экране расходился с
   * тем, что уезжало в буфер.
   */
  const copyVisibleQueue = () => {
    // На пустом списке буфер остаётся старым, а тост кричал «Список
    // скопирован». Кнопка блокируется ниже, но и здесь гвард — вызов из
    // теста/клавиатуры не должен рождать ложное подтверждение.
    if (visibleQueue.length === 0) return;
    const list = visibleQueue.map((i) => `${i.name} (${i.count})`).join('\n');
    navigator.clipboard
      .writeText(list)
      .then(() => addToast(t('admin.queueCopied'), 'success'))
      .catch(() => addToast(t('admin.queueCopyFailed'), 'error'));
  };

  /** Одним запросом на пачку: сервер либо применил всё, либо ничего. */
  const skipSelected = async () => {
    const names = [...selected];
    const { error } = await supabase.rpc('admin_set_queue_status_many', {
      p_names: names,
      p_status: 'skipped',
    });
    if (error) {
      addToast(t('admin.queueActionFailed', { count: names.length }), 'error');
      return;
    }
    onItemsChange((prev) =>
      prev.map((i) => (selected.has(i.name) ? { ...i, status: 'skipped' } : i)),
    );
    setSelected(new Set());
  };

  const removeEntries = async (names: string[]) => {
    const { error } = await supabase.rpc('admin_purge_verification_entries', { p_names: names });
    if (error) {
      addToast(t('admin.queueActionFailed', { count: names.length }), 'error');
      return;
    }
    const gone = new Set(names);
    onItemsChange((prev) => prev.filter((i) => !gone.has(i.name)));
    setSelected((prev) => new Set([...prev].filter((name) => !gone.has(name))));
  };

  return (
    <div className="space-y-4">
      <SourceBanner source="queue" rpc="admin_list_verification_queue" sources={sources} t={t} />
      <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
        <AlertCircle size={20} className="text-primary shrink-0" />
        <p className="text-text-secondary text-[13px] leading-relaxed">
          {t('admin.verificationHint')}
        </p>
      </div>

      <div className="relative">
        <Search size={16} className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2" />
        <input
          type="text"
          value={queueSearch}
          onChange={(e) => setQueueSearch(e.target.value)}
          placeholder={t('admin.queueSearch')}
          className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary/50 w-full rounded-xl border py-2.5 pr-4 pl-9 text-[13px] focus:outline-none"
        />
      </div>

      <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
        <div className="border-border-light bg-surface-secondary/50 flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <Database size={16} className="text-primary" />
          <span className="text-text-primary text-[13px] font-bold">
            {t('admin.priorityQueue')}
          </span>
          <span className="text-text-tertiary text-[11px]">
            ({visibleQueue.length}
            {queueSearch.trim() && pending !== visibleQueue.length ? ` / ${pending}` : ''})
          </span>
          <div className="flex w-full flex-wrap gap-2">
            <button
              onClick={recheckQueue}
              disabled={rechecking || items.length === 0}
              className="border-border-main text-text-secondary hover:bg-surface-secondary flex min-h-9 items-center gap-1 rounded-xl border px-3 text-[13px] font-semibold transition-colors disabled:opacity-40"
            >
              <RefreshCw size={12} className={rechecking ? 'animate-spin' : undefined} />
              {rechecking ? t('admin.queueRechecking') : t('admin.queueRecheck')}
            </button>
            <button
              onClick={() => setShowSkipped((v) => !v)}
              aria-pressed={showSkipped}
              className={`min-h-9 rounded-xl border px-3 text-[13px] font-semibold transition-colors ${
                showSkipped
                  ? 'bg-primary border-primary text-text-on-primary'
                  : 'bg-surface border-border-main text-text-tertiary'
              }`}
            >
              {t('admin.queueShowSkipped')}
            </button>
            <button
              onClick={startVerification}
              className="bg-primary text-text-on-primary min-h-9 rounded-xl px-3 text-[13px] font-semibold transition-transform active:scale-95"
            >
              {t('admin.queueVerifyNext')}
            </button>
          </div>
        </div>
        {selected.size > 0 && (
          <div className="border-border-light bg-primary/5 flex items-center gap-2 border-b px-4 py-2">
            <span className="text-primary text-[11px] font-bold">{selected.size}</span>
            <button
              onClick={skipSelected}
              className="border-border-main text-text-secondary hover:bg-surface-secondary rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors"
            >
              {t('admin.queueSkipSelected')}
            </button>
            <button
              onClick={() => setConfirmDelete(true)}
              className="border-status-danger/30 text-status-danger hover:bg-status-danger/10 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors"
            >
              {t('admin.queueDeleteSelected')}
            </button>
          </div>
        )}
        {items.length > 0 && pending === 0 && (
          <div className="border-border-light bg-primary/5 text-text-secondary border-b px-4 py-2 text-[11px]">
            {t('admin.queueAllCovered')}
          </div>
        )}
        <div className="divide-border-light divide-y">
          {visibleQueue.length === 0 ? (
            <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
              {queueSearch ? t('admin.queueNoMatches') : t('admin.verificationEmpty')}
            </div>
          ) : (
            visibleQueue.map((ing) => {
              const hint = familyHint(ing.name);
              return (
                <div
                  key={ing.name}
                  className="hover:bg-surface-secondary/30 flex items-start justify-between p-4 transition-colors"
                >
                  <div className="flex min-w-0 items-start gap-2.5 pr-2">
                    <input
                      type="checkbox"
                      checked={selected.has(ing.name)}
                      onChange={() => toggleSelect(ing.name)}
                      aria-label={ing.name}
                      className="accent-primary mt-1 h-4 w-4 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-text-primary min-w-0 truncate text-[14px] font-medium">
                          {ing.name}
                        </span>
                        {coveredNames.has(ing.name) && (
                          <span className="bg-primary/10 text-primary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                            {t('admin.queueCoveredBadge')}
                          </span>
                        )}
                        {ing.status === 'skipped' && (
                          <span className="bg-surface-secondary text-text-tertiary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                            {t('admin.queueSkippedBadge')}
                          </span>
                        )}
                        {/* Причина постановки: чинить «нет в реестре» и
                                  «нет экспертных данных» — две разные работы. */}
                        {ing.reason === 'thin' && (
                          <span className="bg-primary-soft text-primary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                            {t('admin.reasonThin')}
                          </span>
                        )}
                        {ing.reason === 'unknown' && (
                          <span className="bg-surface-secondary text-text-tertiary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                            {t('admin.reasonUnknown')}
                          </span>
                        )}
                      </div>
                      <div className="text-text-tertiary mt-0.5 text-[11px]">
                        {t('admin.occurrences')}:{' '}
                        <span className="text-primary font-bold">{ing.count}</span>
                      </div>
                      {hint && (
                        <div className="text-text-secondary mt-0.5 truncate text-[11px]">
                          {hint}
                        </div>
                      )}
                      {ing.example && (
                        <div className="text-text-tertiary mt-0.5 truncate text-[10px]">
                          INCI: {ing.example}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button
                      onClick={() => onPublish([ing])}
                      aria-label={t('admin.publishToBase')}
                      title={t('admin.publishToBase')}
                      className="text-text-tertiary hover:text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                    >
                      <BookPlus size={16} />
                    </button>
                    <button
                      onClick={() => void removeEntries([ing.name])}
                      aria-label={t('admin.queueRemove')}
                      title={t('admin.queueRemove')}
                      className="text-text-tertiary hover:text-status-danger hover:bg-status-danger/10 rounded-lg p-2 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                    <button
                      onClick={() =>
                        openLink(
                          `https://www.google.com/search?q=${encodeURIComponent(ing.name + ' INCI cosmetic ingredient')}`,
                        )
                      }
                      aria-label={t('admin.searchWeb')}
                      title={t('admin.searchWeb')}
                      className="text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                    >
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <button
        onClick={copyVisibleQueue}
        disabled={visibleQueue.length === 0}
        className="bg-primary disabled:bg-surface-secondary disabled:text-text-tertiary text-text-on-primary w-full rounded-2xl py-4 text-[15px] font-bold shadow-sm transition-transform active:scale-[0.98] disabled:shadow-none"
      >
        {t('admin.exportQueue')}
      </button>
      <ConfirmModal
        isOpen={confirmDelete}
        isDestructive
        title={t('admin.queueDeleteTitle', { count: selected.size })}
        message={t('admin.queueDeleteText')}
        confirmText={t('admin.queueDeleteSelected')}
        cancelText={t('common.cancel')}
        onConfirm={() => {
          setConfirmDelete(false);
          void removeEntries([...selected]);
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
