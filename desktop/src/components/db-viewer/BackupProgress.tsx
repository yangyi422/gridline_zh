import { Button } from "../ui/Button";

interface BackupProgressProps {
    progress: number;
    jobType: string;
    status: "running" | "completed" | "failed" | "cancelled";
    errorMessage?: string | null;
    /** Cancel a running job. Omitted when the job is not cancellable. */
    onCancel?: () => void;
    /**
     * Recovery action for a failed or cancelled job: run it again from the same
     * form. A failure without a next step is a dead end, so the panel always
     * offers one when the caller can provide it.
     */
    onRetry?: () => void;
}

export function BackupProgress({
    progress,
    jobType,
    status,
    errorMessage,
    onCancel,
    onRetry,
}: BackupProgressProps) {
    const isRunning = status === "running";
    const isFinished = status === "failed" || status === "cancelled";

    return (
        <div data-testid="backup-progress" className="w-full space-y-3">
            {/* Header row */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text capitalize">
                        {jobType}
                    </span>
                    <span className="text-xs text-text-muted">
                        {status === "running" && "进行中..."}
                        {status === "completed" && "已完成"}
                        {status === "failed" && "失败"}
                        {status === "cancelled" && "已取消"}
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    {isRunning && onCancel && (
                        <Button variant="ghost" onClick={onCancel}>
                            取消
                        </Button>
                    )}
                    {isFinished && onRetry && (
                        <Button
                            variant="ghost"
                            onClick={onRetry}
                            data-testid="backup-retry"
                        >
                            重试
                        </Button>
                    )}
                </div>
            </div>

            {/* Progress bar */}
            <div className="relative w-full h-2 bg-surface-raised rounded-full overflow-hidden">
                <div
                    data-testid="progress-bar-fill"
                    className={`absolute left-0 top-0 h-full rounded-full transition-all duration-300 ${
                        status === "failed"
                            ? "bg-red-500"
                            : status === "cancelled"
                              ? "bg-amber-500"
                              : "bg-accent"
                    }`}
                    style={{
                        width: `${Math.min(100, Math.max(0, progress))}%`,
                    }}
                />
            </div>

            {/* Error message. Multi-line diagnostics (a tool's stderr plus what
                the target now looks like) keep their line breaks. */}
            {errorMessage && status === "failed" && (
                <p className="whitespace-pre-line break-words text-sm text-red-400">
                    {errorMessage}
                </p>
            )}
            {status === "cancelled" && (
                <p className="text-sm text-amber-300">
                    任务在完成前已停止。点击重试可重新运行；磁盘上已生成的部分输出文件会保留原位。
                </p>
            )}
        </div>
    );
}
