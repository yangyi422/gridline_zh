import { useSettingsStore } from "../../stores/settingsStore";
import { Select } from "../ui/Select";
import { SettingsRow } from "../ui/SettingsRow";
import { Toggle } from "../ui/Toggle";

const FONT_FAMILY_OPTIONS = [
  { value: "Space Mono", label: "Space Mono" },
  { value: "Fira Code", label: "Fira Code" },
  { value: "Menlo", label: "Menlo" },
  { value: "Monaco", label: "Monaco" },
  { value: "Consolas", label: "Consolas" },
  { value: "JetBrains Mono", label: "JetBrains Mono" },
  { value: "monospace", label: "monospace" },
];
const FONT_SIZE_OPTIONS = [8,10,11,12,13,14,16,18,20,24].map((v) => ({ value: String(v), label: String(v) }));
const TAB_SIZE_OPTIONS = [2,4,6,8].map((v) => ({ value: String(v), label: String(v) }));
const WORD_WRAP_OPTIONS = [{ value: "off", label: "关闭" }, { value: "on", label: "开启" }];

export function EditorSettingsTab() {
  const { settings, updateSetting } = useSettingsStore();
  if (!settings) return null;

  const set = (key: string) => (value: string) => { void updateSetting(key, value); };

  return (
    <section className="space-y-4">
      <SettingsRow title="字号" description="编辑器字体大小（像素）">
        <Select label="字号" value={String(settings.editor_font_size)} onChange={set("editor_font_size")} options={FONT_SIZE_OPTIONS} />
      </SettingsRow>
      <SettingsRow title="字体" description="SQL 编辑器使用的等宽字体">
        <Select label="字体" value={settings.editor_font_family} onChange={set("editor_font_family")} options={FONT_FAMILY_OPTIONS} />
      </SettingsRow>
      <SettingsRow title="自动换行" description="长行自动折行显示">
        <Select label="自动换行" value={settings.editor_word_wrap} onChange={set("editor_word_wrap")} options={WORD_WRAP_OPTIONS} />
      </SettingsRow>
      <SettingsRow title="小地图" description="显示代码缩略图">
        <Toggle label="小地图" checked={settings.editor_minimap} onChange={(c) => void updateSetting("editor_minimap", c ? "true" : "false")} />
      </SettingsRow>
      <SettingsRow title="缩进宽度" description="每级缩进对应的空格数">
        <Select label="缩进宽度" value={String(settings.editor_tab_size)} onChange={set("editor_tab_size")} options={TAB_SIZE_OPTIONS} />
      </SettingsRow>
    </section>
  );
}