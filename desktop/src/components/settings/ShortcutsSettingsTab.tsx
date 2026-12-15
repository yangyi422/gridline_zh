import { useState, useEffect, useRef } from "react";
import { Pencil } from "lucide-react";
import { useSettingsStore } from "../../stores/settingsStore";

type ShortcutDef = {
  id: string;
  description: string;
  defaultKeys: string;
  defaultWin: string;
};

const SHORTCUTS: ShortcutDef[] = [
  {
    id: "command_palette",
    description: "打开命令面板 / 搜索",
    defaultKeys: "⌘K",
    defaultWin: "Ctrl+K",
  },
  {
    id: "close_tab",
    description: "关闭当前标签页（无标签页时返回首页）",
    defaultKeys: "⌘W",
    defaultWin: "Ctrl+W",
  },
];

const STATIC_SHORTCUTS = [
  { description: "关闭弹窗、下拉菜单或浮层", keys: ["Esc"] },
  { description: "在对话框中提交 / 确认", keys: ["↵ Enter"] },
  { description: "跳转到当前聚焦单元格的外键关联", keys: ["↵ Enter", "Space"] },
  { description: "切换行选择", keys: ["单击"] },
  { description: "全选 / 取消全选当前可见行", keys: ["表头 ☐"] },
];

function displayCombo(combo: string): string {
  return combo
    .replace(/meta/gi, "⌘")
    .replace(/ctrl/gi, "⌃")
    .replace(/shift/gi, "⇧")
    .replace(/alt/gi, "⌥")
    .replace(/\+/g, "")
    .replace(/\b(\w)\b/g, (_, c) => c.toUpperCase());
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex items-center rounded border border-border bg-surface-raised px-1.5 py-0.5 text-[11px] font-medium text-text-muted font-heading">
      {children}
    </kbd>
  );
}

export function ShortcutsSettingsTab() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSetting = useSettingsStore((s) => s.updateSetting);
  const customShortcuts = settings?.shortcuts ?? {};
  const [recording, setRecording] = useState<string | null>(null);
  const recordingRef = useRef<string | null>(null);

  // Listen for keypress when recording
  useEffect(() => {
    if (!recording) return;
    recordingRef.current = recording;

    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const parts: string[] = [];
      if (e.metaKey) parts.push("Meta");
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");
      // Ignore modifier-only presses
      if (["Meta", "Control", "Alt", "Shift"].includes(e.key)) return;
      parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
      const combo = parts.join("+");

      const action = recordingRef.current;
      if (!action) return;
      const next = { ...customShortcuts, [action]: combo };
      const existing = { ...(settings?.shortcuts ?? {}) };
      updateSetting("shortcuts", JSON.stringify({ ...existing, ...next }));
      setRecording(null);
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [recording, customShortcuts, settings?.shortcuts, updateSetting]);

  const handleStartRecord = (action: string) => {
    setRecording(action);
  };

  const handleReset = (action: string) => {
    const next = { ...customShortcuts };
    delete next[action];
    const existing = { ...(settings?.shortcuts ?? {}) };
    updateSetting("shortcuts", JSON.stringify({ ...existing, ...next, [action]: undefined as any }));
  };

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-sm font-medium text-text mb-3">
          自定义快捷键
        </h2>
        <p className="text-xs text-text-muted mb-3">
          点击铅笔图标录制新的快捷键组合，点击已自定义的快捷键可恢复默认。
        </p>
        <div className="flex flex-col gap-1">
          {SHORTCUTS.map((s) => {
            const custom = customShortcuts[s.id];
            const isRecording = recording === s.id;
            return (
              <div
                key={s.id}
                className="flex items-center justify-between py-1.5 px-2 rounded hover:bg-surface-raised/50 group"
              >
                <span className="text-sm text-text">{s.description}</span>
                <div className="flex items-center gap-2 shrink-0 ml-4">
                  {isRecording ? (
                    <Kbd>请按键…</Kbd>
                  ) : custom ? (
                    <button
                      type="button"
                      onClick={() => handleReset(s.id)}
                      className="text-xs text-accent hover:underline"
                      title="恢复默认"
                    >
                      {displayCombo(custom)}
                    </button>
                  ) : (
                    <Kbd>{s.defaultKeys}</Kbd>
                  )}
                  <button
                    type="button"
                    onClick={() => handleStartRecord(s.id)}
                    className={`p-0.5 rounded transition-colors ${
                      isRecording
                        ? "text-accent bg-accent/10"
                        : "text-text-muted hover:text-text opacity-0 group-hover:opacity-100"
                    }`}
                    aria-label={`录制“${s.description}”的快捷键`}
                    title="录制新快捷键"
                  >
                    <Pencil size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-text mb-3">系统快捷键</h2>
        <p className="text-xs text-text-muted mb-3">
          以下为通用标准快捷键，不可修改。
        </p>
        <div className="flex flex-col gap-2">
          {STATIC_SHORTCUTS.map((s) => (
            <div key={s.description} className="flex items-center justify-between py-1">
              <span className="text-sm text-text">{s.description}</span>
              <div className="flex items-center gap-1 shrink-0 ml-4">
                {s.keys.map((key, i) => (
                  <Kbd key={i}>{key}</Kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}