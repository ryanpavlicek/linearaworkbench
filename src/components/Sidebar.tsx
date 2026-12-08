import { useState } from "react";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { MODULE_ALIASES, MODULE_GROUPS } from "../modules/registry";
import { useWorkbench } from "../store/workbench";
import { KEYS, loadJson, saveJson } from "../lib/persistence";

export function Sidebar() {
  const active = useWorkbench((s) => s.activeModule);
  const setActive = useWorkbench((s) => s.setActiveModule);
  // A consolidated module is reachable by several ids; highlight its primary
  // sidebar entry regardless of which sub-view id is active.
  const effectiveActive = MODULE_ALIASES[active] ?? active;

  // Collapsed group names persist across sessions.
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(loadJson<string[]>(KEYS.sidebarCollapsed, [])),
  );
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();

  function toggleGroup(group: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      saveJson(KEYS.sidebarCollapsed, [...next]);
      return next;
    });
  }

  return (
    <nav className="sidebar" aria-label="Modules">
      <div className="sidebar-search-wrap">
        <Search size={13} className="sidebar-search-icon" aria-hidden="true" />
        <input
          type="search"
          className="sidebar-search"
          aria-label="Filter modules"
          placeholder="Filter modules…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {filter && (
          <button
            type="button"
            className="sidebar-clear"
            onClick={() => setFilter("")}
            aria-label="Clear module filter"
            title="Clear filter"
          >
            <X size={12} aria-hidden="true" />
          </button>
        )}
      </div>
      {MODULE_GROUPS.map((g) => {
        const items = needle
          ? g.items.filter(
              (m) =>
                m.name.toLowerCase().includes(needle) ||
                (m.keywords && m.keywords.toLowerCase().includes(needle)),
            )
          : g.items;
        if (items.length === 0) return null;
        const showItems = needle ? true : !collapsed.has(g.group);
        return (
          <div className="sidebar-group" key={g.group}>
            <button
              type="button"
              className="sidebar-label"
              onClick={() => toggleGroup(g.group)}
              aria-expanded={showItems}
              title={showItems ? `Collapse ${g.group}` : `Expand ${g.group}`}
            >
              <span className="sidebar-chevron" aria-hidden="true">
                {showItems ? (
                  <ChevronDown size={11} />
                ) : (
                  <ChevronRight size={11} />
                )}
              </span>
              <span>{g.group}</span>
              {!showItems && (
                <span className="sidebar-count">{items.length}</span>
              )}
            </button>
            {showItems &&
              items.map((m) => {
                const isActive = effectiveActive === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`sidebar-item${isActive ? " active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setActive(m.id)}
                  >
                    {m.name}
                  </button>
                );
              })}
          </div>
        );
      })}
    </nav>
  );
}
