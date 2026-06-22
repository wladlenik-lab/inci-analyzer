import React, { useState, useRef, useEffect } from "react";
import { FolderPlus, MoreHorizontal, Pencil, Trash2, X, Check } from "lucide-react";
import { useAppStore } from "../../store";
import { useTranslation } from "../../i18n";
import type { RoutineScenario } from "../../types";

interface ScenarioSwitcherProps {
  language: "ru" | "en";
}

export function ScenarioSwitcher({ language }: ScenarioSwitcherProps) {
  const {
    scenarios,
    activeScenarioId,
    switchScenario,
    createScenario,
    deleteScenario,
    updateScenario,
    ensureDefaultScenario,
  } = useAppStore();
  const { t } = useTranslation(language);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const menuButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  React.useEffect(() => {
    ensureDefaultScenario();
  }, [ensureDefaultScenario]);

  const startCreate = () => {
    setCreating(true);
    setNewName("");
    setMenuId(null);
  };

  const submitCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    createScenario(trimmed);
    setCreating(false);
    setNewName("");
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
    setRenameValue("");
  };

  const handleDelete = (scenario: RoutineScenario) => {
    const message = String(t("cosmeticBag.scenarios.deleteConfirm")).replace("{{name}}", scenario.name);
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
      if (menuId && !(e.target as HTMLElement).closest('[data-scenario-menu-button]') && !(e.target as HTMLElement).closest('[data-scenario-menu]')) {
        setMenuId(null);
        setMenuPosition(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuId]);

  return (
    <div className="px-4 pb-2" data-testid="scenario-switcher">
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {scenarios.map((scenario) => {
          const isActive = scenario.id === activeScenarioId;
          const isRenaming = renamingId === scenario.id;

          if (isRenaming) {
            return (
              <div key={scenario.id} className="flex items-center gap-1 shrink-0">
                <input
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitRename();
                    if (e.key === "Escape") setRenamingId(null);
                  }}
                  className="w-28 px-2 py-1.5 rounded-lg border border-primary/30 text-[12px] outline-none"
                  autoFocus
                />
                <button type="button" onClick={submitRename} className="p-1.5 rounded-lg bg-primary text-white" aria-label={String(t("profile.save"))}>
                  <Check size={14} />
                </button>
                <button type="button" onClick={() => setRenamingId(null)} className="p-1.5 rounded-lg text-text-tertiary hover:bg-surface-secondary" aria-label={String(t("profile.cancel"))}>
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
                className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-all ${
                  isActive ? "bg-primary text-white border-primary shadow-sm" : "bg-surface border-border-main text-text-secondary hover:border-primary/30"
                }`}
              >
                {scenario.name}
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
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-surface border border-border-main flex items-center justify-center text-text-tertiary hover:text-primary z-20 shadow-sm"
                  aria-label={String(t("cosmeticBag.scenarios.manage"))}
                >
                  <MoreHorizontal size={10} />
                </button>
              )}
              {menuId === scenario.id && menuPosition && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => { setMenuId(null); setMenuPosition(null); }} />
                  <div 
                    data-scenario-menu
                    className="fixed z-50 bg-surface border border-border-main rounded-xl shadow-xl py-1 min-w-[160px]"
                    style={{
                      top: `${menuPosition.top}px`,
                      left: `${menuPosition.left}px`,
                    }}
                  >
                    <button type="button" onClick={() => startRename(scenario)} className="w-full text-left px-3 py-2 text-[13px] hover:bg-surface-secondary flex items-center gap-2 text-text-primary">
                      <Pencil size={13} /> {t("cosmeticBag.scenarios.rename")}
                    </button>
                    {scenarios.length > 1 && (
                      <button type="button" onClick={() => handleDelete(scenario)} className="w-full text-left px-3 py-2 text-[13px] text-status-danger hover:bg-red-50 flex items-center gap-2">
                        <Trash2 size={13} /> {t("cosmeticBag.scenarios.delete")}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}

        {creating ? (
          <div className="flex items-center gap-1 shrink-0">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={String(t("cosmeticBag.scenarios.createPlaceholder"))}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitCreate();
                if (e.key === "Escape") setCreating(false);
              }}
              className="w-32 px-2 py-1.5 rounded-lg border border-primary/30 text-[12px] outline-none"
              autoFocus
            />
            <button type="button" onClick={submitCreate} className="p-1.5 rounded-lg bg-primary text-white" aria-label={String(t("profile.add"))}>
              <Check size={14} />
            </button>
            <button type="button" onClick={() => setCreating(false)} className="p-1.5 rounded-lg text-text-tertiary hover:bg-surface-secondary" aria-label={String(t("profile.cancel"))}>
              <X size={14} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid="scenario-create"
            onClick={startCreate}
            className="shrink-0 px-2.5 py-1.5 rounded-full border border-dashed border-border-main text-text-tertiary hover:text-primary hover:border-primary/40 flex items-center gap-1 text-[12px] font-medium"
          >
            <FolderPlus size={14} />
            {t("cosmeticBag.scenarios.new")}
          </button>
        )}
      </div>
    </div>
  );
}
