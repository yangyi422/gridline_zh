import { useState } from "react";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useQueryStore } from "../../stores/queryStore";

interface SaveQueryDialogProps {
  open: boolean;
  onClose: () => void;
  connectionId: string;
  queryText: string;
}

export function SaveQueryDialog({
  open,
  onClose,
  connectionId,
  queryText,
}: SaveQueryDialogProps) {
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const saveCurrentQuery = useQueryStore((s) => s.saveCurrentQuery);

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("名称不能为空");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await saveCurrentQuery({
        connectionId,
        name: trimmed,
        queryText,
        folder: folder.trim(),
      });
      // Reset form on success
      setName("");
      setFolder("");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setError("");
    setName("");
    setFolder("");
    onClose();
  };

  if (!open) return null;

  return (
    <AnimatedModal open={open} onClose={handleClose}>
      <div className="w-80">
        <h3 className="font-heading text-text text-lg mb-1">保存查询</h3>
        <p className="text-sm text-text-muted mb-4">将当前查询保存以便日后复用。</p>

        <div className="flex flex-col gap-3 mb-4">
          <div>
            <label className="block text-xs text-text-muted mb-1">名称</label>
            <Input
              value={name}
              placeholder="查询名称"
              onChange={(v) => { setName(v); if (error) setError(""); }}
              aria-label="查询名称"
            />
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">文件夹（可选）</label>
            <Input
              value={folder}
              placeholder="文件夹"
              onChange={setFolder}
              aria-label="文件夹"
            />
          </div>
        </div>

        {error && (
          <p className="text-red-400 text-xs mb-3">{error}</p>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={handleClose}>取消</Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            {saving ? "保存中..." : "保存"}
          </Button>
        </div>
      </div>
    </AnimatedModal>
  );
}