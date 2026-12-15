/**
 * File Grants on the renderer side.
 *
 * A File Grant is backend-issued authorization (see `GLOSSARY.md`): the
 * renderer asks Rust to show the native dialog, receives a grant id plus
 * display metadata, and hands the id back to a file-touching command. Nothing
 * here can mint a grant, and `path` is display-only — a path typed or patched
 * into the UI authorizes nothing.
 */

export type FileIntent = "read" | "write";

export interface FileFilter {
  name: string;
  extensions: string[];
}

/** What the renderer asks the backend dialog to show. */
export interface FileGrantRequest {
  intent: FileIntent;
  title: string;
  defaultName?: string;
  filters?: FileFilter[];
}

/** A backend-issued grant: `id` authorizes, `path` is display metadata. */
export interface FileGrant {
  id: string;
  path: string;
  displayName: string;
  intent: FileIntent;
  expiresInSeconds: number;
}

/** The stable error codes the backend puts in front of a grant rejection. */
export const FILE_GRANT_CODES = {
  invalid: "file-grant-invalid",
  expired: "file-grant-expired",
  "wrong-intent": "file-grant-wrong-intent",
  consumed: "file-grant-consumed",
} as const;

export type FileGrantErrorKind = keyof typeof FILE_GRANT_CODES;

const KIND_BY_CODE = new Map<string, FileGrantErrorKind>(
  (Object.keys(FILE_GRANT_CODES) as FileGrantErrorKind[]).map((kind) => [
    FILE_GRANT_CODES[kind],
    kind,
  ]),
);

/** The visible state for each grant rejection, with its recovery action. */
export const FILE_GRANT_STATE: Record<
  FileGrantErrorKind,
  { title: string; detail: string }
> = {
  expired: {
    title: "文件选择已过期",
    detail:
      "单次文件选择的授权有效期为 5 分钟，请重新选择文件以继续。",
  },
  consumed: {
    title: "文件选择已使用",
    detail:
      "每次文件操作都需要单独授权，请重新选择文件以继续。",
  },
  "wrong-intent": {
    title: "文件选择不适用于当前操作",
    detail: "请为此操作重新选择文件以继续。",
  },
  invalid: {
    title: "尚未选择文件",
    detail:
      "请通过“浏览”按钮选择文件以便 Gridline 获取授权。",
  },
};

function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return String(error);
}

/**
 * Classify a backend rejection as a File Grant state.
 *
 * Returns `null` for every other failure (a tool error, a missing connection),
 * so callers keep the ordinary error path for those.
 */
export function fileGrantErrorKind(error: unknown): FileGrantErrorKind | null {
  const text = errorText(error);
  const match = /^([a-z][a-z-]*):\s/.exec(text);
  if (!match) return null;
  return KIND_BY_CODE.get(match[1]) ?? null;
}

/**
 * The human-readable part of a grant rejection (the code prefix stripped), or
 * `null` when the error is not a grant rejection.
 */
export function fileGrantErrorMessage(error: unknown): string | null {
  if (!fileGrantErrorKind(error)) return null;
  const text = errorText(error);
  const separator = text.indexOf(": ");
  return separator === -1 ? text : text.slice(separator + 2).trim();
}
