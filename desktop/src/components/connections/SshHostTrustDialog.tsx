import { AnimatedModal } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import type { SshHostTrustState } from "../../lib/types";

interface SshHostTrustDialogProps {
  /** Untrusted host state to resolve; `null` closes the dialog. */
  state: SshHostTrustState | null;
  busy?: boolean;
  error?: string | null;
  /** Remember the shown fingerprint, then retry the connection. */
  onAccept: () => void;
  onClose: () => void;
}

/**
 * First-use SSH host-key enrollment (ADR 0001).
 *
 * An unknown host shows its key fingerprint and requires an explicit accept
 * before authentication. A conflicting key is a dead end here: replacing trust
 * is a deliberate re-enrollment, never an inline override.
 */
export function SshHostTrustDialog({
  state,
  busy = false,
  error,
  onAccept,
  onClose,
}: SshHostTrustDialogProps) {
  // Only untrusted states need a decision; a trusted host is not a dialog.
  if (!state || state.state === "trusted") return null;
  const endpoint = `${state.host}:${state.port}`;

  return (
    <AnimatedModal open onClose={onClose}>
      <div className="w-[26rem]">
        <h3 className="font-heading text-text text-lg mb-3">SSH 主机密钥</h3>

        {state.state === "unknown" ? (
          <>
            <p className="text-sm text-text-muted mb-3">
              Gridline 尚未连接过 <span className="text-text">{endpoint}</span>。
              请在信任前与服务器核对以下指纹——在您确认前不会发送任何凭据。
            </p>
            <dl className="text-sm mb-4 space-y-1">
              <div className="flex gap-2">
                <dt className="text-text-muted w-24 shrink-0">密钥类型</dt>
                <dd className="text-text font-mono">{state.key_type}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-text-muted w-24 shrink-0">指纹</dt>
                <dd className="text-text font-mono break-all" data-testid="ssh-host-fingerprint">
                  {state.fingerprint}
                </dd>
              </div>
            </dl>
            {error && <p className="text-red-300 text-sm mb-3">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                取消
              </Button>
              <Button onClick={onAccept} disabled={busy}>
                {busy ? "确认中..." : "信任此指纹"}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-text-muted mb-3">
              <span className="text-text">{endpoint}</span> 返回的主机密钥与 Gridline 已信任的密钥不一致，已在发送凭据前中止连接。
            </p>
            <dl className="text-sm mb-4 space-y-1">
              <div className="flex gap-2">
                <dt className="text-text-muted w-32 shrink-0">预期密钥</dt>
                <dd className="text-text font-mono break-all" data-testid="ssh-host-expected">
                  {state.expected_key_type} {state.expected_fingerprint}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-text-muted w-32 shrink-0">实际返回</dt>
                <dd className="text-text font-mono break-all" data-testid="ssh-host-presented">
                  {state.key_type} {state.fingerprint}
                </dd>
              </div>
            </dl>
            <p className="text-sm text-text-muted mb-4">
              连接过程中无法直接覆盖已变更的密钥。若服务器密钥是有意轮换的，请打开该连接的 SSH 设置并重新登记主机密钥。
            </p>
            <div className="flex justify-end">
              <Button variant="ghost" onClick={onClose}>
                关闭
              </Button>
            </div>
          </>
        )}
      </div>
    </AnimatedModal>
  );
}
