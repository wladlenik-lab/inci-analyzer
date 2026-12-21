import React, { useState, useRef, useEffect } from 'react';
import { FolderPlus, MoreHorizontal, Pencil, Trash2, X, Check } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { RoutineScenario } from '../../types';
import { translateGoal, resolveCardDisplayName } from './planUtils';
import { ConfirmModal } from '../common/ConfirmModal';

interface ScenarioSwitcherProps {
  language: 'ru' | 'en';
}

export function ScenarioSwitcher({ language }: ScenarioSwitcherProps) {
  const {
    scenarios,
    activeScenarioId,
    switchScenario,
    deleteScenario,
    updateScenario,
    ensureDefaultScenario,
    createScenario,
  } = useAppStore(
    useShallow((s) => ({
      scenarios: s.scenarios,
      activeScenarioId: s.activeScenarioId,
      switchScenario: s.switchScenario,
      deleteScenario: s.deleteScenario,
      updateScenario: s.updateScenario,
      ensureDefaultScenario: s.ensureDefaultScenario,
      createScenario: s.createScenario,
    })),
  );
  const { t } = useTranslation(language);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [deletingScenario, setDeletingScenario] = useState<RoutineScenario | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const menuButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  React.useEffect(() => {
    ensureDefaultScenario();
  }, [ensureDefaultScenario]);

  const startCreate = () => {
    setMenuId(null);
    /* Кнопка «Новая» создаёт пустую карточку-папку мгновенно — без модального
       мастера. Пользователь может переименовать её через контекстное меню
       либо нажать «Подобрать рутину», чтобы открыть мастер. */
    const name = String(t('cosmeticBag.scenarios.untitledCard'));
    createScenario(name);
  };

  // Дефолтное имя карточки и суффикс копии захардкожены в appStore (RU).
  // Резолвим их через i18n на уровне рендера (общий со шторкой «Куда добавить»).
  const resolveDisplayName = (name: string): string => resolveCardDisplayName(t, name);

  const startRename = (scenario: RoutineScenario) => {
    setRenamingId(scenario.id);
    setRenameValue(scenario.name);
    setMenuId(null);
  };

  const submitRename = () => {
    if (!renamingId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    updateScenario(renamingId, { name: trimmed });
    setRenamingId(null);
    setRenameValue('');
  };

  const handleDelete = (scenario: RoutineScenario) => {
    setMenuId(null);
    setMenuPosition(null);
    setDeletingScenario(scenario);
  };

  const toggleMenu = (scenarioId: string, buttonElement: HTMLButtonElement) => {
    if (menuId === scenarioId) {
      setMenuId(null);
      setMenuPosition(null);
    } else {
      const rect = buttonElement.getBoundingClientRect();
      setMenuPosition({
        top: rect.bottom + 8,
        left: rect.left,
      });
      setMenuId(scenarioId);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuId &&
        !(e.target as HTMLElement).closest('[data-scenario-menu-button]') &&
        !(e.target as HTMLElement).closest('[data-scenario-menu]')
      ) {
        setMenuId(null);
        setMenuPosition(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuId]);

  return (
    <div className="px-4 pb-2" data-testid="scenario-switcher">
      <div className="scrollbar-hide flex items-center gap-2 overflow-x-auto pb-1">
        {scenarios.map((scenario) => {
          const isActive = scenario.id === activeScenarioId;
          const isRenaming = renamingId === scenario.id;

          if (isRenaming) {
            return (
              <div key={scenario.id} className="flex shrink-0 items-center gap-1">
                <input
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitRename();
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  className="border-primary/30 w-28 rounded-lg border px-2 py-1.5 text-[12px] outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={submitRename}
                  className="bg-primary text-text-on-primary rounded-lg p-1.5"
                  aria-label={String(t('profile.save'))}
                >
                  <Check size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingId(null)}
                  className="text-text-tertiary hover:bg-surface-secondary rounded-lg p-1.5"
                  aria-label={String(t('profile.cancel'))}
                >
                  <X size={14} />
                </button>
              </div>
            );
          }

          return (
            <div key={scenario.id} className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-testid={`scenario-tab-${scenario.id}`}
                onClick={() => switchScenario(scenario.id)}
                className={`flex min-h-11 flex-col items-start justify-center gap-0.5 rounded-2xl border px-3 py-1.5 text-[12px] font-semibold transition-all ${
                  isActive
                    ? 'bg-primary border-primary text-text-on-primary shadow-sm'
                    : 'bg-surface border-border-main text-text-secondary hover:border-primary/30'
                }`}
              >
                <span>{resolveDisplayName(scenario.name)}</span>
                {(scenario.goals?.length ?? 0) > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {scenario.goals!.map((goal) => (
                      <span
                        key={goal}
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                          isActive
                            ? 'bg-text-on-primary/15 text-text-on-primary'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {translateGoal(t, goal)}
                      </span>
                    ))}
                  </span>
                )}
              </button>
              {/* Кнопка меню — сосед по строке, а не абсолютный бейдж над
                  табом. Прежний `-top-1.5 -right-1.5 z-20` кружок (20×20)
                  залезал на кнопку «Проверить косметичку» (20×6 px) и на
                  название активной карточки (14×14 px), а `after:-inset-3`
                  съедал ещё 12 px вокруг — то есть перехватывал чужие тапы.
                  Теперь это обычная мишень `h-9 w-9` рядом с табом. */}
              {isActive && (
                <button
                  type="button"
                  data-testid={`scenario-menu-${scenario.id}`}
                  data-scenario-menu-button
                  ref={(el) => {
                    if (el) menuButtonRefs.current.set(scenario.id, el);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleMenu(scenario.id, e.currentTarget);
                  }}
                  className="bg-surface border-border-main text-text-tertiary hover:text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-full border"
                  aria-label={String(t('cosmeticBag.scenarios.manage'))}
                >
                  <MoreHorizontal size={14} />
                </button>
              )}
              {menuId === scenario.id && menuPosition && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => {
                      setMenuId(null);
                      setMenuPosition(null);
                    }}
                  />
                  <div
                    data-scenario-menu
                    className="bg-surface border-border-main fixed z-50 min-w-40 rounded-xl border py-1 shadow-xl"
                    style={{
                      top: `${menuPosition.top}px`,
                      left: `${menuPosition.left}px`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => startRename(scenario)}
                      className="hover:bg-surface-secondary text-text-primary flex w-full items-center gap-2 px-3 py-2 text-left text-[13px]"
                    >
                      <Pencil size={13} /> {t('cosmeticBag.scenarios.rename')}
                    </button>
                    {scenarios.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDelete(scenario)}
                        className="text-status-danger hover:bg-status-danger-light flex w-full items-center gap-2 px-3 py-2 text-left text-[13px]"
                      >
                        <Trash2 size={13} /> {t('cosmeticBag.scenarios.delete')}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}

        <button
          type="button"
          data-testid="scenario-create"
          onClick={startCreate}
          className="border-border-main text-text-tertiary hover:text-primary hover:border-primary/40 flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-dashed px-2.5 py-1.5 text-[12px] font-medium"
        >
          <FolderPlus size={14} />
          {t('cosmeticBag.scenarios.new')}
        </button>
      </div>

      <ConfirmModal
        isOpen={!!deletingScenario}
        title={String(t('cosmeticBag.scenarios.delete'))}
        message={
          deletingScenario
            ? String(t('cosmeticBag.scenarios.deleteConfirm')).replace(
                '{{name}}',
                deletingScenario.name,
              )
            : ''
        }
        confirmText={String(t('common.delete'))}
        cancelText={String(t('common.cancel'))}
        isDestructive
        onCancel={() => setDeletingScenario(null)}
        onConfirm={() => {
          if (deletingScenario) deleteScenario(deletingScenario.id);
          setDeletingScenario(null);
        }}
      />
    </div>
  );
}
