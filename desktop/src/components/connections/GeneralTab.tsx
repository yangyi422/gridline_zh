import { Input } from "../ui/Input";
import { PasswordInput } from "./PasswordInput";
import { SqlitePathInput } from "./SqlitePathInput";
import { INPUT_ROUNDING } from "../../lib/uiConstants";
import type { ConnectionFormData } from "./connectionFormData";

export interface GeneralTabProps {
  form: ConnectionFormData;
  onChange: (updates: Partial<ConnectionFormData>) => void;
  managedPreset?: "supabase" | "neon" | "planetscale" | null;
}

const AUTH_OPTIONS = ["用户名与密码"];

export function GeneralTab({ form, onChange, managedPreset }: GeneralTabProps) {
  const isSqlite = form.db_type === "sqlite";
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm text-text mb-1.5">{isSqlite ? "文件路径" : "连接 URI"}</label>
        {isSqlite ? (
          <SqlitePathInput value={form.host} onChange={(value) => onChange({ host: value })} />
        ) : (
          <textarea
            value={form.connection_string}
            onChange={(e) => onChange({ connection_string: e.target.value })}
            placeholder="postgresql://user:password@host:5432/database"
            aria-label="连接 URI"
            rows={1}
            className={`w-full ${INPUT_ROUNDING} bg-surface border border-border px-4 py-2 text-sm text-text font-mono placeholder-text-muted/60 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/50 transition-colors resize-none overflow-x-auto whitespace-nowrap`}
          />
        )}
        {managedPreset && (
          <p className="text-xs text-accent-muted mt-1.5">
            {managedPreset === "supabase" ? "Supabase" : managedPreset === "planetscale" ? "PlanetScale" : "NeonDB"} 需要启用 SSL — 请在 SSH / SSL 中配置。
          </p>
        )}
      </div>

      {!isSqlite && (
        <>
          <div className="flex items-center gap-3 my-1" data-testid="or-divider">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-text-muted">或</span>
            <div className="flex-1 h-px bg-border" />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm text-text mb-1.5">主机</label>
              <Input value={form.host} onChange={(value) => onChange({ host: value })} placeholder="localhost" aria-label="主机" />
            </div>
            <div className="w-28">
              <label className="block text-sm text-text mb-1.5">端口</label>
              <Input type="number" value={form.port?.toString() ?? ""} onChange={(value) => onChange({ port: value === "" ? null : Number(value) })} placeholder="5432" aria-label="端口" className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none [-moz-appearance:textfield]" />
            </div>
          </div>
          <div>
            <label className="block text-sm text-text mb-1.5">认证方式</label>
            <select
              value={AUTH_OPTIONS[0]}
              disabled
              aria-label="认证方式"
              className={`w-full ${INPUT_ROUNDING} bg-surface border border-border px-4 py-2 text-sm text-text opacity-70 cursor-not-allowed`}
            >
              {AUTH_OPTIONS.map((opt) => <option key={opt}>{opt}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm text-text mb-1.5">用户名</label>
            <Input value={form.username ?? ""} onChange={(value) => onChange({ username: value || null })} placeholder="postgres" aria-label="用户名" />
          </div>
          <div>
            <label className="block text-sm text-text mb-1.5">密码</label>
            <PasswordInput value={form.password ?? ""} onChange={(value) => onChange({ password: value || null })} placeholder="••••••••" aria-label="密码" />
          </div>
          <div>
            <label className="block text-sm text-text mb-1.5">数据库（可选）</label>
            <Input value={form.database ?? ""} onChange={(value) => onChange({ database: value || null })} placeholder="database" aria-label="数据库" />
          </div>
        </>
      )}

      <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
        <input type="checkbox" checked={form.use_keychain} onChange={(e) => onChange({ use_keychain: e.target.checked })} aria-label="启用系统钥匙串" className="rounded border-border bg-surface text-accent focus:ring-accent" />
        启用系统钥匙串
      </label>
      <p className="text-xs text-text-muted -mt-1 mb-2">
        将数据库密码保存至系统钥匙串（仅限数据库密码；SSH 密钥始终使用钥匙串）。取消勾选则不持久化密码，每次会话需重新输入。
      </p>
    </div>
  );
}