import { useEffect, useRef, useState } from "react";
import type { Folder, Tag } from "../../lib/types";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { AnimatedModal } from "../ui/AnimatedModal";
import { useNotificationStore } from "../../stores/notificationStore";
import { SearchableTagPicker } from "../tags/SearchableTagPicker";

interface EditFolderDialogProps {
  open: boolean;
  folder: Folder | null;
  tags: Tag[];
  onSave: (id: string, input: { name: string; tag_ids: string[] }) => void;
  onClose: () => void;
}

export function EditFolderDialog({ open, folder, tags, onSave, onClose }: EditFolderDialogProps) {
  const [name, setName] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const notify = useNotificationStore((s) => s.notify);

  useEffect(() => {
    if (open && folder) {
      setName(folder.name);
      setSelectedTagIds(folder.tag_ids);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open, folder]);

  const handleSave = () => {
    if (!folder) return;
    const trimmed = name.trim();
    if (!trimmed) {
      notify("名称不能为空", "error");
      return;
    }
    onSave(folder.id, { name: trimmed, tag_ids: selectedTagIds });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    }
  };

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  return (
    <AnimatedModal open={open} onClose={onClose}>
      {folder ? (
        <div className="w-96">
          <h3 className="font-heading text-text text-lg mb-4">编辑文件夹</h3>
          <Input
            ref={inputRef}
            placeholder="文件夹名称"
            value={name}
            onChange={setName}
            onKeyDown={handleKeyDown}
          />
          {tags.length > 0 && (
            <SearchableTagPicker
              tags={tags}
              selectedTagIds={selectedTagIds}
              onToggle={toggleTag}
            />
          )}
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="ghost" onClick={onClose}>取消</Button>
            <Button onClick={handleSave}>保存</Button>
          </div>
        </div>
      ) : null}
    </AnimatedModal>
  );
}