import { useSettingsStore } from "../../stores/settingsStore";
import { Input } from "../ui/Input";
import { Toggle } from "../ui/Toggle";
import { SettingsRow } from "../ui/SettingsRow";
import type { DbType } from "../../lib/types";

const DB_TYPES: { id: DbType; label: string }[] = [
  { id: "postgresql", label: "PostgreSQL" },
  { id: "mysql", label: "MySQL" },
  { id: "sqlite", label: "SQLite" },
  { id: "redis", label: "Redis" },
];

export function AdvancedSettingsTab() {
  const { settings, updateSetting } = useSettingsStore();

  if (!settings) return null;

  const defaultPorts = settings.default_ports ?? {
    postgresql: 5432,
    mysql: 3306,
    sqlite: null,
    redis: 6379,
  };

  const updatePort = (key: string, value: string) => {
    const port = value === "" ? null : Number(value);
    const next = { ...defaultPorts, [key]: port };
    updateSetting("default_ports", JSON.stringify(next));
  };

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-sm font-medium text-text mb-3">安全</h2>
        <div className="flex flex-col gap-4">
          <SettingsRow
            title="删除前确认"
            description="删除连接或文件夹前显示确认对话框。"
          >
            <Toggle
              checked={settings.confirm_before_delete}
              onChange={(checked) =>
                updateSetting("confirm_before_delete", checked ? "true" : "false")
              }
              label="删除前确认"
            />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-text mb-3">默认端口</h2>
        <div className="flex flex-col gap-4">
          {DB_TYPES.map((db) => (
            <SettingsRow
              key={db.id}
              title={db.label}
              description={`新建 ${db.label} 连接时的默认端口。`}
            >
              <Input
                type="number"
                value={defaultPorts[db.id]?.toString() ?? ""}
                onChange={(value) => updatePort(db.id, value)}
                className="w-24"
                aria-label={`${db.label} 默认端口`}
              />
            </SettingsRow>
          ))}
        </div>
      </section>
    </div>
  );
}