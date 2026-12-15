import { useState, useEffect, useCallback, useRef } from "react";
import { FolderOpen, Upload } from "lucide-react";
import { CopyButton } from "../ui/CopyButton";
import { BackupProgress } from "./BackupProgress";
import {
    FormRow,
    FormSectionHeader,
    inputClass,
    controlClass,
} from "./objects/formRow";
import { useBackupStore } from "../../stores/backupStore";
import { useNotificationStore } from "../../stores/notificationStore";
import { useConnectionStore } from "../../stores/connectionStore";
import {
    detectPgTools,
    pgRestore,
    getSchemas,
    mysqlRestore,
    sqliteRestore,
    selectFileForGrant,
} from "../../lib/commands";
import type { PgToolStatus, BackupJob } from "../../lib/types";
import type { FileFilter, FileGrant } from "../../lib/fileGrant";
import {
    FILE_GRANT_STATE,
    fileGrantErrorKind,
    fileGrantErrorMessage,
    type FileGrantErrorKind,
} from "../../lib/fileGrant";
import { isMysqlFamily } from "../../lib/dbCapabilities";
import { nonAtomicRefusalReason } from "../../lib/restoreRisk";
import { withSessionCredential } from "../../lib/sessionCredential";

interface RestorePageProps {
    connectionId: string;
}

const PG_INSTALL_INSTRUCTIONS: Record<string, string> = {
    darwin: "brew install libpq",
    linux: "sudo apt install postgresql-client  # Debian/Ubuntu\nsudo dnf install postgresql  # Fedora\nsudo pacman -S postgresql  # Arch",
    win32: "Download PostgreSQL installer from https://www.postgresql.org/download/windows/ and ensure pg_restore is in your PATH.",
};

const MYSQL_INSTALL_INSTRUCTIONS: Record<string, string> = {
    darwin: "brew install mysql-client",
    linux: "sudo apt install mysql-client  # Debian/Ubuntu\nsudo dnf install mysql  # Fedora\nsudo pacman -S mariadb  # Arch",
    win32: "Download MySQL installer from https://dev.mysql.com/downloads/installer/ and ensure mysql is in your PATH.",
};

function getPlatformInstructions(map: Record<string, string>): string {
    const platform =
        typeof navigator !== "undefined"
            ? navigator.platform.toLowerCase()
            : "";
    if (platform.includes("mac") || platform.includes("darwin"))
        return map.darwin;
    if (platform.includes("linux")) return map.linux;
    if (platform.includes("win")) return map.win32;
    return map.linux;
}

export function RestorePage({ connectionId }: RestorePageProps) {
    const connection = useConnectionStore((s) =>
        s.connections.find((c) => c.id === connectionId),
    );
    const dbType = connection?.db_type ?? "postgresql";
    const database = connection?.database ?? null;
    const isPg = dbType === "postgresql";
    const isMysql = isMysqlFamily(dbType);

    // The restore input is authorized by a backend-issued File Grant: the path
    // below is display metadata, and `grant.id` is what the restore consumes.
    const [grant, setGrant] = useState<FileGrant | null>(null);
    const [selectedPath, setSelectedPath] = useState("");
    const [grantError, setGrantError] = useState<FileGrantErrorKind | null>(null);
    const [format, setFormat] = useState("custom");
    const [clean, setClean] = useState(true);
    const [schema, setSchema] = useState("");
    const [confirmed, setConfirmed] = useState(false);
    // The backend's reason for refusing a transactional restore, once it has
    // identified one. Non-null means the dump can only be restored
    // statement-by-statement, so the user has to accept that risk explicitly.
    const [nonAtomicReason, setNonAtomicReason] = useState<string | null>(null);
    const [acceptNonAtomic, setAcceptNonAtomic] = useState(false);
    const [pgToolStatus, setPgToolStatus] = useState<PgToolStatus | null>(null);
    const [checkingTools, setCheckingTools] = useState(true);
    const [availableSchemas, setAvailableSchemas] = useState<string[]>([]);

    const activeJobId = useBackupStore((s) => s.activeJobId);
    const jobs = useBackupStore((s) => s.jobs);
    const notify = useNotificationStore((s) => s.notify);

    const activeJob = jobs.find((j) => j.id === activeJobId);
    const isRunning = activeJob?.status === "running";
    const pendingJobRef = useRef<string | null>(null);

    useEffect(() => {
        if (!pendingJobRef.current || !activeJob) return;
        if (activeJob.id !== pendingJobRef.current) return;

        if (activeJob.status === "completed") {
            notify("Restore completed successfully", "success");
            pendingJobRef.current = null;
        } else if (activeJob.status === "failed") {
            notify(
                `Restore failed: ${activeJob.error_message || "Unknown error"}`,
                "error",
            );
            pendingJobRef.current = null;
        } else if (activeJob.status === "cancelled") {
            notify("Restore cancelled", "info");
            pendingJobRef.current = null;
        }
    }, [activeJob, notify]);

    useEffect(() => {
        setCheckingTools(true);
        setConfirmed(false);
        setNonAtomicReason(null);
        setAcceptNonAtomic(false);
        setPgToolStatus(null);
        setAvailableSchemas([]);

        if (isPg) {
            detectPgTools()
                .then((status) => setPgToolStatus(status))
                .catch(() =>
                    setPgToolStatus({
                        pg_dump_found: false,
                        pg_restore_found: false,
                        pg_dump_version: null,
                        pg_restore_version: null,
                        pg_dump_source: null,
                        pg_restore_source: null,
                    }),
                )
                .finally(() => setCheckingTools(false));

            getSchemas(connectionId)
                .then((schemas) => setAvailableSchemas(schemas))
                .catch(() => setAvailableSchemas([]));
        } else if (isMysql) {
            // MySQL restore runs in-process over the sqlx driver connection, so
            // there is no client to probe for or wait on here (Backup/Sync
            // still probe via detectMysqlTools for mysqldump).
            setCheckingTools(false);

            getSchemas(connectionId)
                .then((schemas) => setAvailableSchemas(schemas))
                .catch(() => setAvailableSchemas([]));
        } else {
            setCheckingTools(false);
        }
    }, [connectionId, isPg, isMysql]);

    const handlePickFile = useCallback(async () => {
        const extensions = isPg
            ? ["dump", "sql", "tar", "custom", "gz"]
            : isMysql
              ? ["sql"]
              : ["db", "sqlite", "sql"];

        const filters: FileFilter[] = [{ name: "Backup Files", extensions }];
        try {
            const picked = await selectFileForGrant({
                intent: "read",
                title: "Choose a backup file to restore",
                filters,
            });
            if (!picked) return; // cancelled: nothing to authorize
            setGrant(picked);
            setSelectedPath(picked.path);
            setGrantError(null);
        } catch (e) {
            const kind = fileGrantErrorKind(e);
            if (kind) setGrantError(kind);
            notify(fileGrantErrorMessage(e) ?? String(e), "error");
        }
    }, [isPg, isMysql, notify]);

    const runWithProgress = useCallback(
        async (type: BackupJob["type"], action: () => Promise<unknown>) => {
            // `runJob` adopts the job id the backend returns, so the progress
            // events and the cancel command address the real job.
            await useBackupStore.getState().runJob(type, action);
            pendingJobRef.current = useBackupStore.getState().activeJobId;
        },
        [],
    );

    // Cancel a running restore. The backend terminates the tool's whole process
    // tree; the native MySQL engine stops at the next statement boundary.
    const handleCancelRestore = useCallback(async () => {
        const jobId = useBackupStore.getState().activeJobId;
        if (!jobId) return;
        const cancelled = await useBackupStore.getState().cancelJob(jobId);
        if (!cancelled) {
            notify("The restore had already finished", "info");
        }
    }, [notify]);

    const handleStartRestore = useCallback(async () => {
        if (!grant) {
            notify("Please choose a backup file", "error");
            return;
        }
        if (isMysql && !database) {
            notify("MySQL connection has no database selected", "error");
            return;
        }

        // A grant is single-use: this selection is spent by the attempt, so the
        // next job must choose the file again (a replayed id is rejected).
        const grantId = grant.id;
        setGrant(null);

        await runWithProgress("restore", async () => {
            try {
                // A keychain-off connection supplies its session password
                // through a prompt if the backend does not have it yet. The
                // credential is resolved before `grantId` is consumed, so the
                // retry reuses this selection.
                return await withSessionCredential(connectionId, async () => {
                    if (isPg) {
                        return await pgRestore(
                            connectionId,
                            {
                                format,
                                clean,
                                schema: schema || undefined,
                                // Only ever sent after the user accepted the risk the
                                // backend named for this dump.
                                ...(nonAtomicReason ? { acceptNonAtomic: true } : {}),
                            },
                            grantId,
                        );
                    }
                    if (isMysql) {
                        return await mysqlRestore(
                            connectionId,
                            {
                                database: database!,
                                clean,
                            },
                            grantId,
                        );
                    }
                    return await sqliteRestore(connectionId, { clean }, grantId);
                });
            } catch (e) {
                const kind = fileGrantErrorKind(e);
                if (kind) {
                    // Surface the grant state instead of a generic tool failure.
                    setGrantError(kind);
                    throw new Error(fileGrantErrorMessage(e) ?? String(e));
                }
                // A dump the backend cannot restore in one transaction was
                // refused before any job existed. That is a risk decision, not a
                // restore failure: name it and require an explicit acceptance.
                const reason = nonAtomicRefusalReason(e);
                if (reason) {
                    setNonAtomicReason(reason);
                    setAcceptNonAtomic(false);
                    notify(
                        "This dump cannot be restored transactionally — review the risk to continue",
                        "info",
                    );
                }
                throw e;
            }
        });
    }, [
        grant,
        database,
        isPg,
        isMysql,
        format,
        clean,
        schema,
        nonAtomicReason,
        connectionId,
        notify,
        runWithProgress,
    ]);

    // Retry after a failure: without a live grant the retry starts by choosing
    // the file again, because the previous selection is spent.
    const handleRetry = useCallback(() => {
        if (grant) {
            void handleStartRestore();
            return;
        }
        void handlePickFile();
    }, [grant, handleStartRestore, handlePickFile]);

    // pg_restore is still required for PostgreSQL. MySQL restore runs in-process
    // via the sqlx driver, so a missing mariadb/mysql client must not gate it —
    // that client could never authenticate to MySQL 8 anyway (#41 follow-up).
    const toolsMissing = isPg
        ? pgToolStatus && !pgToolStatus.pg_restore_found
        : false;
    const toolsBundled = isPg
        ? pgToolStatus?.pg_restore_source === "bundled"
        : false;
    const canStart =
        Boolean(grant) &&
        confirmed &&
        !isRunning &&
        // A dump that cannot be transactional runs only on a confirmed risk.
        (!nonAtomicReason || acceptNonAtomic);
    const installInstructions = getPlatformInstructions(
        isPg ? PG_INSTALL_INSTRUCTIONS : MYSQL_INSTALL_INSTRUCTIONS,
    );

    const checkingMessage = isPg
        ? "正在检测 pg_restore..."
        : isMysql
          ? "正在检测 mysql..."
          : null;

    const headerDescription = isPg
        ? "从备份文件还原数据库"
        : isMysql
          ? "从 SQL 备份文件还原数据库"
          : "从备份文件还原数据库";

    const cleanDisabled = isPg && format === "plain";
    const restoreToolResolvedName =
        pgToolStatus?.pg_restore_resolved_name ?? "pg_restore";

    return (
        <div className="flex h-full flex-col">
            {/* Toolbar header */}
            <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                    <Upload size={14} className="text-accent" />
                    <span className="text-xs font-medium text-text">还原</span>
                    <span className="text-[11px] text-text-muted">
                        {headerDescription}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    {!checkingTools && !toolsMissing && (
                        <button
                            type="button"
                            onClick={() => void handleStartRestore()}
                            disabled={!canStart}
                            className="inline-flex items-center rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                            <Upload size={14} className="mr-1.5" />
                            {isRunning ? "还原中..." : "开始还原"}
                        </button>
                    )}
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-auto">
                {/* File Grant state: expired, already used, or missing. Each has
                    a recovery action, so the flow never fails only in logs. */}
                {grantError && (
                    <div
                        data-testid={`restore-file-grant-${grantError}`}
                        role="alert"
                        className="flex items-start justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-3"
                    >
                        <div className="min-w-0 space-y-1">
                            <p className="text-sm font-semibold text-amber-300">
                                {FILE_GRANT_STATE[grantError].title}
                            </p>
                            <p className="text-xs leading-relaxed text-amber-200/80">
                                {FILE_GRANT_STATE[grantError].detail}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => void handlePickFile()}
                            className="shrink-0 rounded-lg border border-amber-500/40 px-3 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/10 transition-colors cursor-pointer"
                        >
                            选择文件
                        </button>
                    </div>
                )}
                {/* Tool check */}
                {checkingTools && checkingMessage && (
                    <div className="px-4 py-3 text-sm text-text-muted">
                        {checkingMessage}
                    </div>
                )}

                {toolsMissing && !toolsBundled && (
                    <div className="border-b border-border bg-amber-500/10 px-4 py-3 space-y-2">
                        <p className="text-amber-300 text-sm font-semibold">
                            {isPg ? "未找到 pg_restore" : "未找到 mysql 客户端"}
                        </p>
                        <p className="text-amber-200/80 text-xs leading-relaxed">
                            Gridline 内置了 {isPg ? "PostgreSQL" : "MySQL"} 客户端工具，但当前版本未能找到或运行，请手动安装：
                        </p>
                        {pgToolStatus?.pg_restore_bundled_available && (
                            <p className="text-amber-200/80 text-xs leading-relaxed">
                                检测到内置副本但无法运行，请重新安装 Gridline 或使用下方命令手动安装。
                            </p>
                        )}
                        <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-amber-200/60">
                                    安装命令
                                </span>
                                <CopyButton
                                    text={installInstructions}
                                    className="text-amber-200/70 hover:text-amber-100"
                                />
                            </div>
                            <pre className="text-xs text-amber-100 bg-amber-500/10 p-3 whitespace-pre-wrap font-mono leading-relaxed">
                                {installInstructions}
                            </pre>
                        </div>
                    </div>
                )}

                {!checkingTools && !toolsMissing && (
                    <>
                        {/* Restore tool */}
                        {isPg && pgToolStatus?.pg_restore_found && (
                            <FormRow label="工具">
                                <span className="px-3 font-heading text-xs text-text">
                                    使用
                                    {pgToolStatus.pg_restore_source === "bundled"
                                        ? "内置"
                                        : "系统"}{" "}
                                    {restoreToolResolvedName}
                                </span>
                            </FormRow>
                        )}

                        {isMysql && (
                            <FormRow label="工具">
                                <span className="px-3 font-heading text-xs text-text">
                                    通过驱动连接进程内还原，无需额外安装 MySQL 客户端
                                </span>
                            </FormRow>
                        )}

                        {/* Format (PostgreSQL only) */}
                        {isPg && (
                            <FormRow label="格式">
                                <select
                                    value={format}
                                    onChange={(e) => {
                                        setFormat(e.target.value);
                                        // A different format is a different dump, so
                                        // the previous risk decision no longer applies.
                                        setNonAtomicReason(null);
                                        setAcceptNonAtomic(false);
                                    }}
                                    className={`${controlClass} mr-3`}
                                >
                                    <option value="custom">自定义归档</option>
                                    <option value="plain">纯文本 SQL</option>
                                    <option value="tar">Tar 归档</option>
                                    <option value="directory">目录</option>
                                </select>
                            </FormRow>
                        )}

                        {/* What the restore promises about a failure. */}
                        {isPg && (
                            <div
                                data-testid="restore-atomicity"
                                className="border-b border-border px-4 py-2 text-[11px] leading-relaxed text-text-muted/70"
                            >
                                本次还原将在单个事务中执行：若任意语句失败，所有已应用的变更都会回滚，目标库保持不变。若备份包含无法在单事务内执行的语句（如 VACUUM、CREATE DATABASE、CONCURRENTLY 索引、\connect 或自带 BEGIN/COMMIT），系统会先拦截，仅在你确认风险后继续。
                            </div>
                        )}

                        {/* Backup file. Display only: the read is authorized by
                            the File Grant behind it, so the field is read-only
                            and Start stays disabled until a file is chosen. */}
                        <FormRow label="备份文件">
                            <input
                                type="text"
                                value={selectedPath}
                                readOnly
                                aria-label="备份文件"
                                data-testid="restore-input-path"
                                placeholder="/path/to/backup.dump"
                                title="请点击右侧按钮选择文件"
                                className={inputClass}
                            />
                            <button
                                type="button"
                                onClick={handlePickFile}
                                aria-label="浏览文件"
                                className="mr-2 flex h-6 w-6 shrink-0 items-center justify-center border border-border bg-surface text-text-muted hover:text-text hover:bg-surface-raised hover:border-border-hover transition-colors cursor-pointer"
                            >
                                <FolderOpen size={13} />
                            </button>
                        </FormRow>

                        {/* Schema (optional) */}
                        {(isPg || isMysql) && (
                            <FormRow label="Schema">
                                <select
                                    value={schema}
                                    onChange={(e) => setSchema(e.target.value)}
                                    className={`${controlClass} mr-3`}
                                >
                                    <option value="">全部 Schema</option>
                                    {availableSchemas.map((s) => (
                                        <option key={s} value={s}>
                                            {s}
                                        </option>
                                    ))}
                                </select>
                            </FormRow>
                        )}

                        <FormSectionHeader label="选项" />

                        {/* Clean toggle */}
                        <FormRow label="清理">
                            <label
                                className={`flex w-full items-center gap-2.5 px-3 py-2 cursor-pointer group ${
                                    cleanDisabled
                                        ? "opacity-40 pointer-events-none"
                                        : ""
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={clean}
                                    onChange={(e) => setClean(e.target.checked)}
                                    disabled={cleanDisabled}
                                    className="bg-surface border-border accent-accent w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <code className="text-[11px] text-text-muted/60 bg-surface-raised px-1.5 py-0.5">
                                    {isMysql
                                        ? "仅删除此文件中定义的对象"
                                        : "CREATE 前先 DROP"}
                                </code>
                            </label>
                        </FormRow>

                        {isPg && format === "plain" && (
                            <div className="border-b border-border px-4 py-2 text-[11px] text-text-muted/70">
                                纯文本 SQL 还原通过 psql 执行，不支持 CREATE 前自动 DROP；如需清理后还原，请使用自定义归档格式。
                            </div>
                        )}

                        {/* The backend identified a dump it cannot restore in one
                            transaction. Nothing runs non-atomically without this
                            explicit risk acceptance. */}
                        {isPg && nonAtomicReason && (
                            <div
                                data-testid="restore-non-atomic-risk"
                                role="alert"
                                className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-3 space-y-2"
                            >
                                <p className="text-sm font-semibold text-amber-300">
                                    此备份无法在单个事务中还原
                                </p>
                                <p
                                    data-testid="restore-non-atomic-reason"
                                    className="text-xs leading-relaxed text-amber-200/80"
                                >
                                    {nonAtomicReason}
                                </p>
                                <label className="flex items-start gap-3 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={acceptNonAtomic}
                                        onChange={(e) => setAcceptNonAtomic(e.target.checked)}
                                        data-testid="restore-non-atomic-risk-checkbox"
                                        className="mt-0.5 bg-surface border-border accent-amber-500 w-4 h-4 cursor-pointer"
                                    />
                                    <span className="text-sm text-amber-200/90 leading-relaxed">
                                        我接受若中途失败，目标数据库可能处于部分还原状态，失败前已还原的对象将保留。
                                    </span>
                                </label>
                                {!grant && (
                                    <div className="flex items-start justify-between gap-3">
                                        <p className="text-[11px] text-amber-200/60">
                                            每次执行都会消耗文件授权，请重新选择文件以继续非事务还原。
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => void handlePickFile()}
                                            className="shrink-0 rounded-lg border border-amber-500/40 px-3 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/10 transition-colors cursor-pointer"
                                        >
                                            选择文件
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Destructive confirmation */}
                        <div className="border-b border-border bg-red-500/5 px-4 py-3 space-y-2">
                            <label className="flex items-start gap-3 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={confirmed}
                                    onChange={(e) => setConfirmed(e.target.checked)}
                                    className="mt-0.5 bg-surface border-border accent-red-500 w-4 h-4 cursor-pointer"
                                    data-testid="restore-confirm-checkbox"
                                />
                                <span className="text-sm text-red-300/90 leading-relaxed">
                                    我了解此操作将覆盖目标数据库中的数据，且无法撤销。
                                </span>
                            </label>
                            {isMysql && (
                                <p className="text-[11px] text-red-400/80">
                                    MySQL DDL 语句执行时会自动提交，无法回滚——若还原失败，目标库可能处于部分变更状态。
                                </p>
                            )}
                        </div>

                        {/* Progress */}
                        {activeJob && (
                            <div className="px-4 py-3">
                                <BackupProgress
                                    progress={activeJob.status === "completed" ? 100 : 50}
                                    jobType="restore"
                                    status={activeJob.status}
                                    errorMessage={
                                        // The refusal is shown as the risk panel, not
                                        // as a repeat of the raw coded failure.
                                        nonAtomicReason
                                            ? "Not started: this dump cannot be restored in one transaction."
                                            : activeJob.error_message ?? undefined
                                    }
                                    onCancel={
                                        isRunning ? () => void handleCancelRestore() : undefined
                                    }
                                    onRetry={
                                        !isRunning
                                            ? () => void handleRetry()
                                            : undefined
                                    }
                                />
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
