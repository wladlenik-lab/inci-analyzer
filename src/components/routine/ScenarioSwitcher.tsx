import React, { useState, useRef, useEffect } from 'react';
import { FolderPlus, MoreHorizontal, Pencil, Trash2, X, Check } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { RoutineScenario } from '../../types';
import { translateGoal } from './planUtils';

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
  // Резолвим их через i18n на уровне рендера, не трогая стор.
  const resolveDisplayName = (name: string): string => {
    const COPY_SUFFIX_RU = '(копия)';
    if (name === 'Основная') return String(t('cosmeticBag.defaultCardName'));
    if (name.endsWith(` ${COPY_SUFFIX_RU}`)) {
      const base = name.slice(0, -(COPY_SUFFIX_RU.length + 1));
      return `${resolveDisplayName(base)} ${t('cosmeticBag.copySuffix')}`;
    }
    return name;
  };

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
    const message = String(t('cosmeticBag.scenarios.deleteConfirm')).replace(
      '{{name}}',
      scenario.name,
    );
    if (!window.confirm(message)) return;
    deleteScenario(scenario.id);
    setMenuId(null);
    setMenuPosition(null);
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
                  className="bg-primary rounded-lg p-1.5 text-white"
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
            <div key={scenario.id} className="relative shrink-0">
              <button
                type="button"
                data-testid={`scenario-tab-${scenario.id}`}
                onClick={() => switchScenario(scenario.id)}
                className={`flex flex-col items-start gap-0.5 rounded-2xl border px-3 py-1.5 text-[12px] font-semibold transition-all ${
                  isActive
                    ? 'bg-primary border-primary text-white shadow-sm'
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
                          isActive ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {translateGoal(t, goal)}
                      </span>
                    ))}
                  </span>
                )}
              </button>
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
                  className="bg-surface border-border-main text-text-tertiary hover:text-primary absolute -top-1.5 -right-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full border shadow-sm"
                  aria-label={String(t('cosmeticBag.scenarios.manage'))}
                >
                  <MoreHorizontal size={10} />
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
                        className="text-status-danger flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-red-50"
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
          className="border-border-main text-text-tertiary hover:text-primary hover:border-primary/40 flex shrink-0 items-center gap-1 rounded-full border border-dashed px-2.5 py-1.5 text-[12px] font-medium"
        >
          <FolderPlus size={14} />
          {t('cosmeticBag.scenarios.new')}
        </button>
      </div>
    </div>
  );
}
