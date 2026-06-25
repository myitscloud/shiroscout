// ─── Template Library Hook ─────────────────────────────────
// Persistent template storage via localStorage.
// Templates contain a name and a body template string.

import { useCallback, useEffect, useState } from "react";

export interface SavedTemplate {
  body: string;
  id: string;
  name: string;
  updatedAt: string;
}

const STORAGE_KEY = "shiroscout-template-library";

function loadTemplates(): SavedTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    return JSON.parse(raw) as SavedTemplate[];
  } catch {
    return [];
  }
}

function saveTemplates(templates: SavedTemplate[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

export function useTemplateLibrary() {
  const [templates, setTemplates] = useState<SavedTemplate[]>(loadTemplates);

  useEffect(() => {
    saveTemplates(templates);
  }, [templates]);

  const addTemplate = useCallback(
    (name: string, body: string): SavedTemplate => {
      const tpl: SavedTemplate = {
        id: crypto.randomUUID?.() ?? `tpl-${Date.now()}`,
        name,
        body,
        updatedAt: new Date().toISOString(),
      };
      setTemplates((prev) => [tpl, ...prev]);
      return tpl;
    },
    []
  );

  const updateTemplate = useCallback((id: string, body: string): void => {
    setTemplates((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, body, updatedAt: new Date().toISOString() } : t
      )
    );
  }, []);

  const deleteTemplate = useCallback((id: string): void => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const renameTemplate = useCallback((id: string, name: string): void => {
    setTemplates((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, name, updatedAt: new Date().toISOString() } : t
      )
    );
  }, []);

  const getTemplate = useCallback(
    (id: string): SavedTemplate | undefined => {
      return templates.find((t) => t.id === id);
    },
    [templates]
  );

  return {
    templates,
    addTemplate,
    updateTemplate,
    deleteTemplate,
    renameTemplate,
    getTemplate,
  };
}
