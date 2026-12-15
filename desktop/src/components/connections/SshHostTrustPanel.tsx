import { useState } from "react";
import { Button } from "../ui/Button";
import { useSshHostTrustState } from "../../hooks/useSshHostTrustState";

export interface SshHostTrustPanelProps {
  host: string | null | undefined;
  port: number | null | undefined;
}

/**
 * The connection's SSH host-key trust state, with the deliberate re-enrollment
 * action (ADR 0001, ticket 22).
 *
 * Replacing stale trust lives here — in the connection's own SSH settings —
 * and never on the connect path, so a changed key stops a connection instead of
 * offering an override. Completing a re-enrollment makes the new key verify on
 * every later connection.
 */
export function SshHostTrustPanel({ host, port }: SshHostTrustPanelProps) {
  const { state, busy, error, check, enroll, reenroll } =
    useSshHostTrustState();
  const [confirmed, setConfirmed] = useState(false);

  if (!host) return null;
  const endpoint = `${host}:${port ?? 22}`;

  return (
    <div
      className="rounded-lg border border-border bg-surface p-4 space-y-3"
      data-testid="ssh-host-trust-panel"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-text">主机密钥信任</p>
          <p className="text-xs text-text-muted">
            将比对本机 known_hosts 文件以及 Gridline 为 {endpoint} 记录的信任信息。检查过程不会发送任何凭据。
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={() => {
            setConfirmed(false);
            void check(host, port ?? 22);
          }}
          disabled={busy}
        >
          {busy ? "检查中..." : state ? "重新检查密钥" : "检查主机密钥"}
        </Button>
      </div>

      {error && (
        <p className="text-red-300 text-xs" data-testid="ssh-host-trust-error">
          {error}
        </p>
      )}

      {state?.state === "trusted" && (
        <dl className="text-sm space-y-1">
          <div className="flex gap-2">
            <dt className="text-text-muted w-24 shrink-0">状态</dt>
            <dd className="text-text">
              已信任（{state.source === "known_hosts" ? "known_hosts" : "已登记"}）
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-text-muted w-24 shrink-0">指纹</dt>
            <dd
              className="text-text font-mono break-all"
              data-testid="ssh-host-trust-fingerprint"
            >
              {state.key_type} {state.fingerprint}
            </dd>
          </div>
        </dl>
      )}

      {state?.state === "unknown" && (
        <>
          <p className="text-sm text-text-muted">
            <span className="text-text">{endpoint}</span> 尚未受信任。请在信任前与服务器核对以下指纹；确认前不会发送任何凭据。
          </p>
          <dl className="text-sm space-y-1">
            <div className="flex gap-2">
              <dt className="text-text-muted w-24 shrink-0">指纹</dt>
              <dd
                className="text-text font-mono break-all"
                data-testid="ssh-host-trust-fingerprint"
              >
                {state.key_type} {state.fingerprint}
              </dd>
            </div>
          </dl>
          <div className="flex justify-end">
            <Button onClick={() => void enroll()} disabled={busy}>
              {busy ? "确认中..." : "信任此指纹"}
            </Button>
          </div>
        </>
      )}

      {state?.state === "mismatch" && (
        <>
          <p className="text-sm text-text-muted">
            <span className="text-text">{endpoint}</span> 返回的主机密钥与 Gridline 已信任的不一致，已在发送凭据前拒绝连接。
          </p>
          <dl className="text-sm space-y-1">
            <div className="flex gap-2">
              <dt className="text-text-muted w-24 shrink-0">已信任</dt>
              <dd
                className="text-text font-mono break-all"
                data-testid="ssh-host-trust-expected"
              >
                {state.expected_key_type} {state.expected_fingerprint}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-text-muted w-24 shrink-0">实际返回</dt>
              <dd
                className="text-text font-mono break-all"
                data-testid="ssh-host-trust-presented"
              >
                {state.key_type} {state.fingerprint}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-text-muted">
            仅在确认服务器密钥是有意轮换时重新登记。替换后，后续连接都将信任该新密钥；在您线下核对指纹前，变更将被拒绝
            {state.source === "known_hosts"
              ? "——且 Gridline 不会修改 known_hosts 文件，请手动更新该文件。"
              : "。"}
          </p>
          <label className="flex items-start gap-2 text-xs text-text-muted cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 cursor-pointer"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              我已与服务器核对指纹，确认替换 {endpoint} 的受信任密钥。
            </span>
          </label>
          <div className="flex justify-end">
            <Button
              onClick={() => void reenroll()}
              disabled={busy || !confirmed}
            >
              {busy ? "重新登记中..." : "重新登记主机密钥"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
