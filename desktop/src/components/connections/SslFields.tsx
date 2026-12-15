import { open } from "@tauri-apps/plugin-dialog";
import { Input } from "../ui/Input";
import { SelectDropdown } from "../ui/SelectDropdown";
import { useNotificationStore } from "../../stores/notificationStore";

export interface SslFieldsProps {
  values: Record<string, unknown>;
  onChange: (updates: Record<string, unknown>) => void;
}

const SSL_MODE_OPTIONS = [
  { value: "disable", label: "禁用" },
  { value: "require", label: "需要（不校验证书）" },
  { value: "verify-ca", label: "校验 CA" },
  { value: "verify-full", label: "完全校验" },
];

export function SslFields({ values, onChange }: SslFieldsProps) {
  const notify = useNotificationStore((s) => s.notify);
  const mode = (values.ssl_mode as string) ?? "disable";
  const showCertFields = mode === "verify-ca" || mode === "verify-full";

  const handlePickFile = async (field: string) => {
    try {
      const path = await open({ multiple: false, directory: false });
      if (path) {
        onChange({ [field]: path });
      }
    } catch {
      notify("文件选择器不可用", "error");
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm text-text mb-1.5">SSL 模式</label>
        <SelectDropdown
          value={mode}
          onChange={(value) => onChange({ ssl_mode: value })}
          options={SSL_MODE_OPTIONS}
          aria-label="SSL 模式"
        />
      </div>

      {mode === "require" && (
        <p className="text-sm text-warning bg-warning/10 border border-warning/20 rounded-lg px-3 py-2">
          “需要”模式不校验服务器证书，存在中间人攻击风险。
        </p>
      )}

      {showCertFields && (
        <>
          <div>
            <label className="block text-sm text-text mb-1.5">CA 证书</label>
            <div className="flex gap-2">
              <Input
                value={(values.ssl_ca_path as string) ?? ""}
                onChange={(value) => onChange({ ssl_ca_path: value })}
                placeholder="/path/to/ca-cert.pem"
                aria-label="CA 证书"
              />
              <button
                type="button"
                onClick={() => handlePickFile("ssl_ca_path")}
                className="px-4 py-2 rounded-full bg-surface border border-border text-sm text-text hover:bg-surface-raised transition-colors cursor-pointer"
              >
                浏览
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm text-text mb-1.5">客户端证书</label>
            <div className="flex gap-2">
              <Input
                value={(values.ssl_cert_path as string) ?? ""}
                onChange={(value) => onChange({ ssl_cert_path: value })}
                placeholder="/path/to/client-cert.pem"
                aria-label="客户端证书"
              />
              <button
                type="button"
                onClick={() => handlePickFile("ssl_cert_path")}
                className="px-4 py-2 rounded-full bg-surface border border-border text-sm text-text hover:bg-surface-raised transition-colors cursor-pointer"
              >
                浏览
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm text-text mb-1.5">客户端私钥</label>
            <div className="flex gap-2">
              <Input
                value={(values.ssl_key_path as string) ?? ""}
                onChange={(value) => onChange({ ssl_key_path: value })}
                placeholder="/path/to/client-key.pem"
                aria-label="客户端私钥"
              />
              <button
                type="button"
                onClick={() => handlePickFile("ssl_key_path")}
                className="px-4 py-2 rounded-full bg-surface border border-border text-sm text-text hover:bg-surface-raised transition-colors cursor-pointer"
              >
                浏览
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}