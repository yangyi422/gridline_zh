import { useState, useEffect, useCallback, useRef } from "react";
import { ArrowLeftRight } from "lucide-react";
import { BackupProgress } from "./BackupProgress";
import {
    FormRow,
    FormSectionHeader,
    controlClass,
} from "./objects/formRow";
import { useBackupStore } from "../../stores/backupStore";
import { useConnectionStore } from "../../stores/connectionStore";
import { useNotificationStore } from "../../stores/notificationStore";
import {
    detectPgTools,
    dbSync,
    getSchemas,
    detectMysqlTools,
    mysqlSync,
    sqliteSync,
} from "../../lib/commands";
import type { PgToolStatus, MySqlToolStatus, BackupJob, DbType } from "../../lib/types";
import { isMysqlFamily } from "../../lib/dbCapabilities";
import { withSessionCredential } from "../../lib/sessionCredential";

export function SyncPage() {
    const [sourceConnectionId, setSourceConnectionId] = useState("");
    const [targetConnectionId, setTargetConnectionId] = useState("");
    const [schema, setSchema] = useState("");
    const [confirmed, setConfirmed] = useState(false);
    const [pgToolStatus, setPgToolStatus] = useState<PgToolStatus | null>(null);
    const [mysqlToolStatus, setMysqlToolStatus] = useState<MySqlToolStatus | null>(null);
    const [checkingTools, setCheckingTools] = useState(false);
    const [availableSchemas, setAvailableSchemas] = useState<string[]>([]);

    const connections = useConnectionStore((s) => s.connections);
    const activeJobId = useBackupStore((s) => s.activeJobId);
    const jobs = useBackupStore((s) => s.jobs);
    const notify = useNotificationStore((s) => s.notify);

    const activeJob = jobs.find((j) => j.id === activeJobId);
    const isRunning = activeJob?.status === "running";
    const pendingJobRef = useRef<string | null>(null);

    const sourceConnection = connections.find(
        (c) => c.id === sourceConnectionId,
    );
    const dbType: DbType | null = sourceConnection?.db_type ?? null;
    const isPg = dbType === "postgresql";
    const isMysql = isMysqlFamily(dbType);

    useEffect(() => {
        if (!pendingJobRef.current || !activeJob) return;
        if (activeJob.id !== pendingJobRef.current) return;

        if (activeJob.status === "completed") {
            notify("同步完成", "success");
            pendingJobRef.current = null;
        } else if (activeJob.status === "cancelled") {
            notify("同步已取消", "info");
            pendingJobRef.current = null;
        } else if (activeJob.status === "failed") {
            notify(
                `同步失败：${activeJob.error_message || "未知错误"}`,
                "error",
            );
            pendingJobRef.current = null;
        }
    }, [activeJob, notify]);

    // Tool detection: depends on the selected source connection's DB type
    const checkTools = useCallback(
        async (force: boolean) => {
            setPgToolStatus(null);
            setMysqlToolStatus(null);
            if (isPg) {
                setCheckingTools(true);
                try {
                    setPgToolStatus(await detectPgTools(force));
                } catch {
                    setPgToolStatus({
                        pg_dump_found: false,
                        pg_restore_found: false,
                        pg_dump_version: null,
                        pg_restore_version: null,
                        pg_dump_source: null,
                        pg_restore_source: null,
                    });
                } finally {
                    setCheckingTools(false);
                }
            } else if (isMysql) {
                setCheckingTools(true);
                try {
                    setMysqlToolStatus(await detectMysqlTools(force));
                } catch {
                    setMysqlToolStatus({
                        mysqldumpFound: false,
                        mysqlFound: false,
                        mysqldumpVersion: null,
                        mysqlVersion: null,
                        mysqldumpSource: null,
                        mysqlSource: null,
                    });
                } finally {
                    setCheckingTools(false);
                }
            }
        },
        [isPg, isMysql],
    );

    useEffect(() => {
        setConfirmed(false);
        void checkTools(false);
    }, [checkTools]);

    // Fetch schemas from the source connection when it changes
    useEffect(() => {
        if (!sourceConnectionId) {
            setAvailableSchemas([]);
            setSchema("");
            return;
        }
        if (!isPg && !isMysql) {
            setAvailableSchemas([]);
            setSchema("");
            return;
        }
        getSchemas(sourceConnectionId)
            .then((schemas) => setAvailableSchemas(schemas))
            .catch(() => setAvailableSchemas([]));
    }, [sourceConnectionId, isPg, isMysql]);

    const runWithProgress = useCallback(
        async (type: BackupJob["type"], action: () => Promise<unknown>) => {
            // `runJob` adopts the job id the backend returns, so the progress
            // events and the cancel command address the real job.
            await useBackupStore.getState().runJob(type, action);
            pendingJobRef.current = useBackupStore.getState().activeJobId;
        },
        [],
    );

    // Cancel a running sync. Both ends of the dump → restore pipe belong to the
    // job, so cancelling terminates both process trees.
    const handleCancelSync = useCallback(async () => {
        const jobId = useBackupStore.getState().activeJobId;
        if (!jobId) return;
        const cancelled = await useBackupStore.getState().cancelJob(jobId);
        if (!cancelled) {
            notify("同步任务已结束", "info");
        }
    }, [notify]);

    const handleStartSync = useCallback(async () => {
        if (!sourceConnectionId || !targetConnectionId) {
            notify("请同时选择源连接和目标连接", "error");
            return;
        }
        if (sourceConnectionId === targetConnectionId) {
            notify("源连接和目标连接不能相同", "error");
            return;
        }
        if (!dbType) {
            notify("无法确定同步所需的数据库类型", "error");
            return;
        }

        const options = {
            sourceConnectionId,
            targetConnectionId,
            schema: schema || undefined,
            tables: undefined,
            dbType,
        };

        // A sync resolves one credential per side. With keychain persistence off
        // the backend asks for whichever side is missing; the prompt names it.
        await runWithProgress("sync", () =>
            withSessionCredential(sourceConnectionId, () => {
                if (isPg) return dbSync(options);
                if (isMysql) return mysqlSync(options);
                return sqliteSync(options);
            }),
        );
    }, [
        sourceConnectionId,
        targetConnectionId,
        dbType,
        isPg,
        isMysql,
        schema,
        notify,
        runWithProgress,
    ]);

    const toolsMissing = isPg
        ? pgToolStatus &&
          (!pgToolStatus.pg_dump_found || !pgToolStatus.pg_restore_found)
        : isMysql
          ? mysqlToolStatus &&
            (!mysqlToolStatus.mysqldumpFound || !mysqlToolStatus.mysqlFound)
          : false;
    const toolsBundled = isPg
        ? pgToolStatus?.pg_dump_source === "bundled" &&
          pgToolStatus?.pg_restore_source === "bundled"
        : isMysql
          ? mysqlToolStatus?.mysqldumpSource === "bundled" &&
            mysqlToolStatus?.mysqlSource === "bundled"
          : false;
    const canStart =
        sourceConnectionId && targetConnectionId && confirmed && !isRunning;

    const checkingMessage = isPg
        ? "正在检测 pg_dump / pg_restore..."
        : isMysql
          ? "正在检测 mysqldump / mysql..."
          : null;

    const targetConnections = dbType
        ? connections.filter((c) => c.db_type === dbType)
        : [];

    const sourceName =
        connections.find((c) => c.id === sourceConnectionId)?.name ??
        sourceConnectionId;
    const targetName =
        connections.find((c) => c.id === targetConnectionId)?.name ??
        targetConnectionId;

    return (
        <div className="flex h-full flex-col">
            {/* Toolbar header */}
            <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                    <ArrowLeftRight size={14} className="text-accent" />
                    <span className="text-xs font-medium text-text">数据库同步</span>
                    <span className="text-[11px] text-text-muted">
                        通过管道在两个数据库间直接传输数据
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    {(isPg || isMysql) && (
                        <button
                            type="button"
                            onClick={() => void checkTools(true)}
                            className="text-[11px] text-text-muted hover:text-text transition-colors cursor-pointer"
                        >
                            重新检测
                        </button>
                    )}
                    {!checkingTools && !toolsMissing && (
                        <button
                            type="button"
                            onClick={() => void handleStartSync()}
                            disabled={!canStart}
                            className="inline-flex items-center rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                            <ArrowLeftRight size={14} className="mr-1.5" />
                            {isRunning ? "同步中..." : "开始同步"}
                        </button>
                    )}
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-auto">
                {/* Tool check */}
                {checkingTools && checkingMessage && (
                    <div className="px-4 py-3 text-sm text-text-muted">
                        {checkingMessage}
                    </div>
                )}

                {toolsMissing && !toolsBundled && (
                    <div className="border-b border-border bg-amber-500/10 px-4 py-3 space-y-2">
                        <p className="text-amber-300 text-sm font-semibold">
                            {isPg
                                ? "未找到 PostgreSQL 工具"
                                : "未找到 MySQL 工具"}
                        </p>
                        <p className="text-amber-200/80 text-xs leading-relaxed">
                            数据库同步需要同时具备 {isPg ? "pg_dump 和 pg_restore" : "mysqldump 和 mysql"}。
                        </p>
                        <ul className="list-disc list-inside text-xs text-amber-200/70 space-y-0.5">
                            {isPg && !pgToolStatus?.pg_dump_found && (
                                <li>缺少 pg_dump。</li>
                            )}
                            {isPg && !pgToolStatus?.pg_restore_found && (
                                <li>缺少 pg_restore。</li>
                            )}
                            {isMysql && !mysqlToolStatus?.mysqldumpFound && (
                                <li>缺少 mysqldump。</li>
                            )}
                            {isMysql && !mysqlToolStatus?.mysqlFound && (
                                <li>缺少 mysql。</li>
                            )}
                            {isMysql && mysqlToolStatus?.mysqlResolvedName && (
                                <li className="text-amber-200/50">
                                    已识别的 MySQL 客户端：{mysqlToolStatus.mysqlResolvedName}
                                </li>
                            )}
                        </ul>
                    </div>
                )}

                {!checkingTools && !toolsMissing && (
                    <>
                        <FormSectionHeader label="连接" />

                        {/* Source connection */}
                        <FormRow label="源连接">
                            <select
                                value={sourceConnectionId}
                                onChange={(e) => {
                                    setSourceConnectionId(e.target.value);
                                    setTargetConnectionId("");
                                }}
                                className={`${controlClass} mr-3`}
                            >
                                <option value="">选择源连接...</option>
                                {connections.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </FormRow>

                        {/* Target connection — filtered to the source's db type */}
                        <FormRow label="目标连接">
                            <select
                                value={targetConnectionId}
                                onChange={(e) => setTargetConnectionId(e.target.value)}
                                disabled={!sourceConnectionId}
                                className={`${controlClass} mr-3 disabled:opacity-40 disabled:cursor-not-allowed`}
                            >
                                <option value="">
                                    {sourceConnectionId
                                        ? "选择目标连接..."
                                        : "请先选择源连接"}
                                </option>
                                {targetConnections.map((c) => (
                                    <option
                                        key={c.id}
                                        value={c.id}
                                        disabled={c.id === sourceConnectionId}
                                    >
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </FormRow>

                        {/* Flow indicator */}
                        {sourceConnectionId && targetConnectionId && (
                            <FormRow label="同步方向">
                                <div className="flex items-center gap-3 px-3 py-2 text-[11px] text-text-muted">
                                    <span className="font-medium text-text">
                                        {sourceName}
                                    </span>
                                    <ArrowLeftRight
                                        size={12}
                                        className="text-accent shrink-0"
                                    />
                                    <span className="font-medium text-text">
                                        {targetName}
                                    </span>
                                </div>
                            </FormRow>
                        )}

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

                        {/* Destructive confirmation */}
                        <div className="border-b border-border bg-red-500/5 px-4 py-3 space-y-2">
                            <label className="flex items-start gap-3 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={confirmed}
                                    onChange={(e) => setConfirmed(e.target.checked)}
                                    className="mt-0.5 bg-surface border-border accent-red-500 w-4 h-4 cursor-pointer"
                                    data-testid="sync-confirm-checkbox"
                                />
                                <span className="text-sm text-red-300/90 leading-relaxed">
                                    我了解此操作将覆盖目标数据库中的数据，且无法撤销。
                                </span>
                            </label>
                            {isPg && (
                                <p
                                    data-testid="sync-atomicity"
                                    className="text-[11px] leading-relaxed text-text-muted/70"
                                >
                                    PostgreSQL 同步会在单个事务中写入目标库：若还原失败，已应用的变更将全部回滚，目标库保持不变。失败时会直接报告目标端错误。
                                </p>
                            )}
                        </div>

                        {/* Progress */}
                        {activeJob && (
                            <div className="px-4 py-3">
                                <BackupProgress
                                    progress={activeJob.status === "completed" ? 100 : 50}
                                    jobType="sync"
                                    status={activeJob.status}
                                    errorMessage={activeJob.error_message ?? undefined}
                                    onCancel={
                                        isRunning ? () => void handleCancelSync() : undefined
                                    }
                                    onRetry={
                                        !isRunning ? () => void handleStartSync() : undefined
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
