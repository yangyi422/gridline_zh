import { useState, useEffect, useCallback } from "react";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { BackupProgress } from "./BackupProgress";
import { useBackupStore } from "../../stores/backupStore";
import { useConnectionStore } from "../../stores/connectionStore";
import { useNotificationStore } from "../../stores/notificationStore";
import { detectPgTools, dbSync } from "../../lib/commands";
import type { PgToolStatus } from "../../lib/types";

interface SyncDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SyncDialog({ open, onClose }: SyncDialogProps) {
  const [sourceConnectionId, setSourceConnectionId] = useState("");
  const [targetConnectionId, setTargetConnectionId] = useState("");
  const [schema, setSchema] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [toolStatus, setToolStatus] = useState<PgToolStatus | null>(null);
  const [checkingTools, setCheckingTools] = useState(false);
  const [running, setRunning] = useState(false);

  const connections = useConnectionStore((s) => s.connections);
  const activeJobId = useBackupStore((s) => s.activeJobId);
  const jobs = useBackupStore((s) => s.jobs);
  const startJob = useBackupStore((s) => s.startJob);
  const notify = useNotificationStore((s) => s.notify);

  const activeJob = jobs.find((j) => j.id === activeJobId);

  useEffect(() => {
    if (!open) return;
    setCheckingTools(true);
    setConfirmed(false);
    detectPgTools()
      .then((status) => setToolStatus(status))
      .catch(() => setToolStatus({ pg_dump_found: false, pg_restore_found: false, pg_dump_version: null, pg_restore_version: null, pg_dump_source: null, pg_restore_source: null }))
      .finally(() => setCheckingTools(false));
  }, [open]);

  const handleStartSync = useCallback(async () => {
    if (!sourceConnectionId || !targetConnectionId) {
      notify("请同时选择源连接和目标连接", "error");
      return;
    }
    if (sourceConnectionId === targetConnectionId) {
      notify("源连接和目标连接不能相同", "error");
      return;
    }
    setRunning(true);
    const jobId = `sync-${Date.now()}`;
    startJob(jobId, "sync");
    try {
      await dbSync({
        sourceConnectionId,
        targetConnectionId,
        schema: schema || undefined,
        tables: undefined,
        dbType: "postgresql",
      });
      notify("同步完成", "success");
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notify(`同步失败：${parseError(msg)}`, "error");
    } finally {
      setRunning(false);
    }
  }, [sourceConnectionId, targetConnectionId, schema, startJob, notify, onClose]);

  const toolsMissing = toolStatus && (!toolStatus.pg_dump_found || !toolStatus.pg_restore_found);
  const canStart = sourceConnectionId && targetConnectionId && confirmed && !running;

  const postgresqlConnections = connections.filter((c) => c.db_type === "postgresql");

  return (
    <AnimatedModal open={open} onClose={onClose}>
      <div className="w-full min-w-md max-w-lg max-h-[80vh] overflow-y-auto">
        <h3 className="font-heading text-text text-lg mb-4">同步数据库</h3>

        {checkingTools && (
          <p className="text-sm text-text-muted mb-4">正在检测 pg_dump / pg_restore...</p>
        )}

        {toolsMissing && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-md px-4 py-3 mb-4 space-y-2">
            <p className="text-amber-300 text-sm font-medium">未找到 PostgreSQL 工具</p>
            <p className="text-amber-200/80 text-xs">
              数据库同步需要同时具备 pg_dump 和 pg_restore。
            </p>
            {!toolStatus?.pg_dump_found && (
              <p className="text-amber-200/80 text-xs">缺少 pg_dump。</p>
            )}
            {!toolStatus?.pg_restore_found && (
              <p className="text-amber-200/80 text-xs">缺少 pg_restore。</p>
            )}
          </div>
        )}

        {!checkingTools && !toolsMissing && (
          <div className="space-y-4">
            {/* Source connection */}
            <div className="space-y-1">
              <label className="text-xs text-text-muted">源连接</label>
              <select
                value={sourceConnectionId}
                onChange={(e) => setSourceConnectionId(e.target.value)}
                className="w-full rounded-lg bg-surface border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/50 transition-colors cursor-pointer"
              >
                <option value="">选择源连接...</option>
                {postgresqlConnections.map((c) => (
                  <option key={c.id} value={c.id} disabled={c.id === targetConnectionId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Target connection */}
            <div className="space-y-1">
              <label className="text-xs text-text-muted">目标连接</label>
              <select
                value={targetConnectionId}
                onChange={(e) => setTargetConnectionId(e.target.value)}
                className="w-full rounded-lg bg-surface border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/50 transition-colors cursor-pointer"
              >
                <option value="">选择目标连接...</option>
                {postgresqlConnections.map((c) => (
                  <option key={c.id} value={c.id} disabled={c.id === sourceConnectionId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Schema filter */}
            <div className="space-y-1">
              <label className="text-xs text-text-muted">Schema（可选）</label>
              <input
                type="text"
                value={schema}
                onChange={(e) => setSchema(e.target.value)}
                placeholder="public"
                className="w-full rounded-full bg-surface border border-border px-4 py-2 text-sm text-text placeholder-text-muted/60 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/50 transition-colors"
              />
            </div>

            {/* Destructive confirmation */}
            <div className="bg-red-500/5 border border-red-500/20 rounded-lg px-4 py-3">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 rounded bg-surface border-border accent-red-500"
                  data-testid="sync-confirm-checkbox"
                />
                <span className="text-sm text-red-300">
                  我了解此操作将覆盖目标数据库中的数据，且无法撤销。
                </span>
              </label>
            </div>

            {/* Progress */}
            {activeJob?.status === "running" && (
              <BackupProgress
                progress={50}
                jobType="sync"
                status="running"
              />
            )}

            {/* Actions */}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose} disabled={running}>
                取消
              </Button>
              <Button onClick={handleStartSync} disabled={!canStart}>
                {running ? "同步中..." : "开始同步"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </AnimatedModal>
  );
}

function parseError(msg: string): string {
  if (msg.includes("pg_dump:") || msg.includes("pg_restore:")) {
    const parts = msg.split(/pg_(dump|restore):/);
    return parts[parts.length - 1]?.trim() || msg;
  }
  if (msg.includes("No such file or directory")) {
    return `File not found. Check the output path and try again.`;
  }
  if (msg.includes("Permission denied")) {
    return `Permission denied. Check file permissions.`;
  }
  return msg;
}