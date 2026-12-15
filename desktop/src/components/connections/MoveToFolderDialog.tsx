import { useEffect, useState } from "react";
import { Folder as FolderIcon, Check } from "lucide-react";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import type { Folder } from "../../lib/types";

interface MoveToFolderDialogProps {
  open: boolean;
  folders: Folder[];
  selectedCount: number;
  onConfirm: (targetFolderId: string | null) => void;
  onClose: () => void;
}

export function MoveToFolderDialog({
  open,
  folders,
  selectedCount,
  onConfirm,
  onClose,
}: MoveToFolderDialogProps) {
  const [target, setTarget] = useState<string | null>(null);
  const [selected, setSelected] = useState(false);

  // Reset on close so a fresh open starts unselected (null is a valid target = Root).
  useEffect(() => {
    if (!open) {
      setTarget(null);
      setSelected(false);
    }
  }, [open]);

  const handleConfirm = () => {
    onConfirm(target);
  };

  const isSelected = (id: string | null) => target === id;

  return (
    <AnimatedModal open={open} onClose={onClose}>
      <div className="w-[360px]">
        <h3 className="font-heading text-lg text-text mb-4">
          移动 {selectedCount} 项到文件夹
        </h3>
        <div className="max-h-[300px] overflow-y-auto space-y-1 pr-1">
          <button
            type="button"
            onClick={() => {
              setTarget(null);
              setSelected(true);
            }}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors cursor-pointer ${
              isSelected(null)
                ? "bg-accent/10 text-text"
                : "text-text-muted hover:text-text hover:bg-surface-raised"
            }`}
          >
            <FolderIcon size={14} />
            <span className="flex-1">根目录（无文件夹）</span>
            {isSelected(null) && <Check size={14} className="text-accent" />}
          </button>
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              onClick={() => {
                setTarget(folder.id);
                setSelected(true);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors cursor-pointer ${
                isSelected(folder.id)
                  ? "bg-accent/10 text-text"
                  : "text-text-muted hover:text-text hover:bg-surface-raised"
              }`}
            >
              <FolderIcon size={14} />
              <span className="flex-1 truncate">{folder.name}</span>
              {isSelected(folder.id) && <Check size={14} className="text-accent" />}
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={handleConfirm} disabled={!selected}>
            移动
          </Button>
        </div>
      </div>
    </AnimatedModal>
  );
}