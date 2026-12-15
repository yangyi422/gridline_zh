import { useState, useEffect, useCallback } from "react";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { CopyButton } from "../ui/CopyButton";
import { BackupProgress } from "./BackupProgress";
import { useBackupStore } from "../../stores/backupStore";
import { useNotificationStore } from "../../stores/notificationStore";
import { detectPgTools, pgRestore, selectFileForGrant } from "../../lib/commands";
import type { PgToolStatus } from "../../lib/types";
import type { FileGrant } from "../../lib/fileGrant";
import { fileGrantErrorMessage } from "../../lib/fileGrant";

interface RestoreDialogProps {
  open: boolean;
  connectionId: string;
  onClose: () => void;
}

const PLATFORM_INSTALL_INSTRUCTIONS: Record<string, string> = {
  darwin: "brew install libpq",
  linux: "sudo apt install postgresql-client  # Debian/Ubuntu\nsudo dnf install postgresql  # Fedora\nsudo pacman -S postgresql  # Arch",
  win32: "Download PostgreSQL installer from https://www.postgresql.org/download/windows/ and ensure pg_restore is in your PATH.",
};

function getPlatformInstructions(): string {
  const platform = typeof navigator !== "undefined" ? navigator.platform.toLowerCase() : "";
  if (platform.includes("mac") || platform.includes("darwin")) return PLATFORM_INSTALL_INSTRUCTIONS.darwin;
  if (platform.includes("linux")) return PLATFORM_INSTALL_INSTRUCTIONS.linux;
  if (platform.includes("win")) return PLATFORM_INSTALL_INSTRUCTIONS.win32;
  return PLATFORM_INSTALL_INSTRUCTIONS.linux;
}

export function RestoreDialog({ open, connectionId, onClose }: RestoreDialogProps) {
  // The input file is authorized by a backend-issued read grant; `selectedPath`
  // is display metadata and `grant.id` is what the restore consumes.
  const [grant, setGrant] = useState<FileGrant | null>(null);
  const [selectedPath, setSelectedPath] = useState("");
  const [format, setFormat] = useState("custom");
  const [clean, setClean] = useState(true);
  const [schema, setSchema] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [toolStatus, setToolStatus] = useState<PgToolStatus | null>(null);
  const [checkingTools, setCheckingTools] = useState(false);
  const [running, setRunning] = useState(false);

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

  const handlePickFile = useCallback(async () => {
    try {
      const picked = await selectFileForGrant({
        intent: "read",
        title: "选择要还原的备份文件",
        filters: [
          { name: "备份文件", extensions: ["dump", "sql", "tar", "custom", "gz"] },
        ],
      });
      if (!picked) return; // cancelled: nothing to authorize
      setGrant(picked);
      setSelectedPath(picked.path);
    } catch (e) {
      notify(fileGrantErrorMessage(e) ?? String(e), "error");
    }
  }, [notify]);

  const handleStartRestore = useCallback(async () => {
    if (!grant) {
      notify("请选择备份文件", "error");
      return;
    }
    // A grant is single-use: this selection is spent by the attempt.
    const grantId = grant.id;
    setGrant(null);
    setRunning(true);
    const jobId = `restore-${Date.now()}`;
    startJob(jobId, "restore");
    try {
      await pgRestore(
        connectionId,
        {
          format,
          clean,
          schema: schema || undefined,
        },
        grantId,
      );
      notify("还原完成", "success");
      onClose();
    } catch (e) {
      const msg = fileGrantErrorMessage(e) ?? (e instanceof Error ? e.message : String(e));
      notify(`还原失败：${parseError(msg)}`, "error");
    } finally {
      setRunning(false);
    }
  }, [grant, format, clean, schema, connectionId, startJob, notify, onClose]);

  const toolsMissing = toolStatus && !toolStatus.pg_restore_found;
  const canStart = Boolean(grant) && confirmed && !running;
  const installInstructions = getPlatformInstructions();

  return (
    <AnimatedModal open={open} onClose={onClose}>
      <div className="w-full min-w-md max-w-lg max-h-[80vh] overflow-y-auto">
        <h3 className="font-heading text-text text-lg mb-4">还原数据库</h3>

        {checkingTools && (
          <p className="text-sm text-text-muted mb-4">正在检测 pg_restore...</p>
        )}

        {toolsMissing && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-md px-4 py-3 mb-4 space-y-2">
            <p className="text-amber-300 text-sm font-medium">未找到 pg_restore</p>
            <p className="text-amber-200/80 text-xs">
              备份/还原操作需要安装 PostgreSQL 客户端工具，安装方式如下：
            </p>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-amber-200/60">安装命令</span>
                <CopyButton
                  text={installInstructions}
                  className="text-amber-200/70 hover:text-amber-100"
                />
              </div>
              <pre className="text-xs text-amber-100 bg-amber-500/10 rounded p-2 whitespace-pre-wrap">
                {installInstructions}
              </pre>
            </div>
          </div>
        )}

        {!checkingTools && !toolsMissing && (
          <div className="space-y-4">
            {/* File path */}
            <div className="space-y-1">
              <label className="text-xs text-text-muted">备份文件</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={selectedPath}
                  readOnly
                  aria-label="备份文件"
                  title="请通过“浏览”选择文件"
                  placeholder="/path/to/backup.dump"
                  className="flex-1 rounded-full bg-surface border border-border px-4 py-2 text-sm text-text placeholder-text-muted/60 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/50 transition-colors"
                />
                <Button variant="secondary" onClick={handlePickFile}>
                  浏览
                </Button>
              </div>
            </div>

            {/* Format */}
            <div className="space-y-1">
              <label className="text-xs text-text-muted">格式</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="rounded-lg bg-surface border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/50 transition-colors cursor-pointer"
              >
                <option value="custom">自定义归档</option>
                <option value="plain">纯文本 SQL</option>
                <option value="tar">Tar 归档</option>
                <option value="directory">目录</option>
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

            {/* Clean toggle */}
            <label className="flex items-center gap-2 text-sm text-text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={clean}
                onChange={(e) => setClean(e.target.checked)}
                className="rounded bg-surface border-border accent-accent"
              />
              清理（CREATE 前先 DROP）
            </label>

            {/* Destructive confirmation */}
            <div className="bg-red-500/5 border border-red-500/20 rounded-lg px-4 py-3">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 rounded bg-surface border-border accent-red-500"
                  data-testid="restore-confirm-checkbox"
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
                jobType="restore"
                status="running"
              />
            )}

            {/* Actions */}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose} disabled={running}>
                取消
              </Button>
              <Button onClick={handleStartRestore} disabled={!canStart}>
                {running ? "还原中..." : "开始还原"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </AnimatedModal>
  );
}

function parseError(msg: string): string {
  if (msg.includes("pg_restore:")) {
    const [, ...rest] = msg.split("pg_restore:");
    return rest.join(":").trim() || msg;
  }
  if (msg.includes("No such file or directory")) {
    return `File not found. Check the path and try again.`;
  }
  if (msg.includes("Permission denied")) {
    return `Permission denied. Check file permissions.`;
  }
  return msg;
}