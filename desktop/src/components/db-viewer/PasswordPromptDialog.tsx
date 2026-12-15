import { useState } from "react";
import { AnimatedModal } from "../ui/AnimatedModal";

interface Props {
  open: boolean;
  connectionName: string;
  onConnect: (password: string) => void;
  onCancel: () => void;
}

export function PasswordPromptDialog({
  open,
  connectionName,
  onConnect,
  onCancel,
}: Props) {
  const [pw, setPw] = useState("");
  if (!open) return null;
  return (
    <AnimatedModal open={open} onClose={onCancel}>
      <div className="p-5 w-80">
        <h2 className="text-sm font-medium text-text mb-1">输入密码</h2>
        <p className="text-xs text-text-muted mb-3">
          “{connectionName}”未启用系统钥匙串。请输入本次会话密码（不会被保存）。
        </p>
        <input
          type="password"
          autoFocus
          aria-label="密码"
          placeholder="密码"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && pw) onConnect(pw);
          }}
          className="w-full rounded-lg border-border bg-surface px-3 py-2 text-sm text-text mb-3"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="text-xs px-3 py-1.5 rounded-lg text-text-muted hover:bg-surface"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => pw && onConnect(pw)}
            className="text-xs px-3 py-1.5 rounded-lg bg-accent text-white"
          >
            连接
          </button>
        </div>
      </div>
    </AnimatedModal>
  );
}