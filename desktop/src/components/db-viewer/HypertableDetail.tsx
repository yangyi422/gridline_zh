import { Table2 } from "lucide-react";
import type { HypertableInfo } from "../../lib/types";

function humanBytes(bytes: number | null): string {
  if (bytes === null) return "未知大小";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v >= 10 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

export function HypertableDetail({
  item,
  onOpenTable,
}: {
  item: HypertableInfo;
  onOpenTable: (schema: string, table: string) => void;
}) {
  return (
    <div className="mt-1 space-y-2">
      <div className="text-sm text-text">{item.name}</div>
      <div className="flex flex-wrap gap-2 text-xs text-text-muted">
        <span className="rounded bg-surface-raised px-2 py-1">{item.num_dimensions} 个维度</span>
        <span className="rounded bg-surface-raised px-2 py-1">
          {item.compression_enabled ? "已启用压缩" : "未启用压缩"}
        </span>
        <span className="rounded bg-surface-raised px-2 py-1">{item.num_chunks} 个分块</span>
        <span className="rounded bg-surface-raised px-2 py-1">{humanBytes(item.total_size_bytes)}</span>
      </div>
      <button
        type="button"
        onClick={() => onOpenTable(item.schema, item.name)}
        className="flex items-center gap-1 rounded px-2 py-1 text-xs text-text-muted hover:bg-surface-raised hover:text-text transition-colors cursor-pointer"
      >
        <Table2 size={13} /> 查看表
      </button>
      <p className="text-xs text-text-subtle">
        注：复制 DDL 会导出普通建表 SQL 及 create_hypertable 调用。完整还原需要 TimescaleDB 前置/后置钩子，Gridline 不会自动执行。
      </p>
    </div>
  );
}
