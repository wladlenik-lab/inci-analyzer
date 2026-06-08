import React, { useState } from "react";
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
  };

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
                  onClick={() => setMenuId(menuId === scenario.id ? null : scenario.id)}
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-surface border border-border-main flex items-center justify-center text-text-tertiary"
                  aria-label={String(t("cosmeticBag.scenarios.manage"))}
                >
                  <MoreHorizontal size={10} />
                </button>
              )}
              {menuId === scenario.id && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuId(null)} />
                  <div className="absolute top-full left-0 mt-1 z-50 bg-surface border border-border-main rounded-xl shadow-lg py-1 min-w-[140px]">
                    <button type="button" onClick={() => startRename(scenario)} className="w-full text-left px-3 py-2 text-[12px] hover:bg-surface-secondary flex items-center gap-2">
                      <Pencil size={12} /> {t("cosmeticBag.scenarios.rename")}
                    </button>
                    {scenarios.length > 1 && (
                      <button type="button" onClick={() => handleDelete(scenario)} className="w-full text-left px-3 py-2 text-[12px] text-status-danger hover:bg-red-50 flex items-center gap-2">
                        <Trash2 size={12} /> {t("cosmeticBag.scenarios.delete")}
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
