import { useSettingsStore } from "../../stores/settingsStore";
import { useConnectionStore } from "../../stores/connectionStore";
import { useNotificationStore } from "../../stores/notificationStore";
import { Select } from "../ui/Select";
import { ThemePicker } from "../ui/ThemePicker";
import { AccentPicker } from "../ui/AccentPicker";
import { SettingsRow } from "../ui/SettingsRow";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import * as cmd from "../../lib/commands";
import { validateSettingsExport } from "../../lib/settingsImport";
import type { FontSize } from "../../lib/types";
import { useState } from "react";

const FONT_SIZE_OPTIONS: { value: FontSize; label: string }[] = [
  { value: "small", label: "小" },
  { value: "medium", label: "中" },
  { value: "large", label: "大" },
];

const REFRESH_RATE_OPTIONS = [
  { value: "0", label: "关闭" },
  { value: "5000", label: "5 秒" },
  { value: "10000", label: "10 秒" },
  { value: "30000", label: "30 秒" },
  { value: "60000", label: "1 分钟" },
  { value: "300000", label: "5 分钟" },
];

const PAGE_SIZE_OPTIONS = [
  { value: "50", label: "50 行" },
  { value: "100", label: "100 行" },
  { value: "200", label: "200 行" },
  { value: "500", label: "500 行" },
];

export function GeneralSettingsTab() {
  const { settings, updateSetting, load } = useSettingsStore();
  const folders = useConnectionStore((s) => s.folders);
  const loadAll = useConnectionStore((s) => s.loadAll);
  const notify = useNotificationStore((s) => s.notify);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  // The store's refusal (or the local "not a settings file" failure), kept visible
  // with every offending key named for as long as the user needs it.
  const [importError, setImportError] = useState<string | null>(null);

  if (!settings) return null;

  const folderOptions = [
    { value: "", label: "无" },
    ...folders.map((f) => ({ value: f.id, label: f.name })),
  ];

  const handleReAddDemo = async () => {
    try {
      const msg = await cmd.recreateDemoDb();
      await load();
      await loadAll();
      notify(msg, "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const handleRegenerateDemo = async () => {
    setConfirmRegenerate(false);
    setRegenerating(true);
    try {
      const msg = await cmd.regenerateDemoDb();
      await loadAll();
      notify(msg, "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setRegenerating(false);
    }
  };

  // Both directions are authorized by a Rust-brokered File Grant: the renderer
  // never names a path, and the grant (intent-scoped, single-use, expiring) is
  // consumed by the command that touches the file.
  const handleExport = async () => {
    try {
      const picked = await cmd.selectFileForGrant({
        intent: "write",
        title: "导出设置到",
        defaultName: "gridline-settings.json",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!picked) return; // cancelled: nothing was authorized
      await cmd.exportSettingsToFile(picked.id);
      notify("设置已导出", "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const handleImport = async () => {
    setImportError(null);
    try {
      const picked = await cmd.selectFileForGrant({
        intent: "read",
        title: "从文件导入设置",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!picked) return; // cancelled: nothing was authorized
      const text = await cmd.readSettingsFile(picked.id);
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("无效的设置文件：不是有效的 JSON");
      }
      const r = validateSettingsExport(parsed);
      if (!r.ok) {
        throw new Error(
          `无效的设置：${r.errors.map((e) => `${e.field} (${e.message})`).join("、")}`,
        );
      }
      // The store judges every entry against its one rule table (ADR 0003) and
      // refuses the whole file, naming each offending key. It receives the document
      // exactly as written: nothing is clamped, rewritten, or filtered here, so a
      // key or a value this build cannot accept reaches the store that can say so.
      await cmd.importSettings(JSON.stringify(r.document));
      await load();
      notify("设置已导入", "success");
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setImportError(message);
      // The toast carries the headline; the panel below keeps the per-key detail
      // visible. There is no "import the valid entries" path: a refused file
      // applies nothing, and the only way forward is a corrected file.
      notify(message.split("\n")[0], "error");
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-sm font-medium text-text mb-3">外观</h2>
        <div className="flex flex-col gap-4">
          <SettingsRow title="主题" description="选择偏好的界面外观。">
            <ThemePicker
              value={settings.theme}
              onChange={(theme) => updateSetting("theme", theme)}
            />
          </SettingsRow>
          <SettingsRow title="字号" description="调整应用界面字号大小。">
            <Select
              value={settings.font_size}
              onChange={(value) => updateSetting("font_size", value)}
              options={FONT_SIZE_OPTIONS}
              label="字号"
            />
          </SettingsRow>
          <SettingsRow
            title="强调色"
            description="用于按钮、激活状态和高亮显示。"
          >
            <AccentPicker
              value={settings.accent_color}
              onChange={(color) => updateSetting("accent_color", color)}
            />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-text mb-3">工作区</h2>
        <div className="flex flex-col gap-4">
          <SettingsRow
            title="默认文件夹"
            description="选择启动时默认展示的文件夹。"
          >
            <Select
              value={settings.default_folder_id ?? ""}
              onChange={(value) => updateSetting("default_folder_id", value)}
              options={folderOptions}
              label="默认文件夹"
            />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-text mb-3">表格默认项</h2>
        <div className="flex flex-col gap-4">
          <SettingsRow
            title="自动刷新频率"
            description="数据表默认的自动刷新间隔。"
          >
            <Select
              value={String(settings.table_refresh_rate ?? 0)}
              onChange={(value) => updateSetting("table_refresh_rate", value)}
              options={REFRESH_RATE_OPTIONS}
              label="自动刷新频率"
            />
          </SettingsRow>
          <SettingsRow
            title="每页行数"
            description="数据表每页默认显示的行数。"
          >
            <Select
              value={String(settings.table_page_size ?? 50)}
              onChange={(value) => updateSetting("table_page_size", value)}
              options={PAGE_SIZE_OPTIONS}
              label="每页行数"
            />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-text mb-3">数据</h2>
        <div className="flex flex-col gap-4">
          <SettingsRow
            title="导出设置"
            description="将当前设置保存为 JSON 文件。"
          >
            <button
              type="button"
              onClick={handleExport}
              className="rounded-lg border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-raised transition-colors"
            >
              导出设置
            </button>
          </SettingsRow>
          <SettingsRow
            title="导入设置"
            description="从之前导出的 JSON 文件恢复设置。"
          >
            <button
              type="button"
              onClick={handleImport}
              className="rounded-lg border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-raised transition-colors"
            >
              导入设置
            </button>
          </SettingsRow>
          {importError && (
            <div
              role="alert"
              className="whitespace-pre-line rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
            >
              {importError}
            </div>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-text mb-3">示例数据库</h2>
        <div className="flex flex-col gap-4">
          <SettingsRow
            title="重新添加示例库"
            description="如果示例 SQLite 连接被删除，可重新创建。"
          >
            <button
              type="button"
              onClick={handleReAddDemo}
              className="rounded-lg border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-raised transition-colors"
            >
              重新添加
            </button>
          </SettingsRow>
          <SettingsRow
            title="重置示例数据库"
            description="将示例数据库恢复为初始状态，你在示例库中所做的修改都将丢失。"
          >
            <button
              type="button"
              onClick={() => setConfirmRegenerate(true)}
              disabled={regenerating}
              className="rounded-lg border border-red-500/30 px-3 py-1.5 text-sm text-red-300 hover:bg-red-500/10 hover:text-red-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {regenerating ? "重置中…" : "重置示例库"}
            </button>
          </SettingsRow>
        </div>
        <ConfirmDialog
          open={confirmRegenerate}
          title="确定重置示例数据库？"
          message="此操作将删除当前示例库文件并重新生成初始数据，你在示例库中的修改将全部丢失。"
          confirmLabel="重置"
          onConfirm={handleRegenerateDemo}
          onCancel={() => setConfirmRegenerate(false)}
        />
      </section>
    </div>
  );
}