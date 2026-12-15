import { SelectDropdown } from "../ui/SelectDropdown";

export type Environment = "production" | "staging" | "development" | null;

interface EnvironmentSelectProps {
    value: Environment;
    onChange: (value: Environment) => void;
}

const OPTIONS: { value: Environment; label: string }[] = [
    { value: null, label: "无" },
    { value: "production", label: "生产环境" },
    { value: "staging", label: "预发环境" },
    { value: "development", label: "开发环境" },
];

export function EnvironmentSelect({ value, onChange }: EnvironmentSelectProps) {
    return (
        <SelectDropdown
            value={value ?? ""}
            onChange={(next) =>
                onChange(next === "" ? null : (next as Environment))
            }
            options={OPTIONS.map((opt) => ({
                value: opt.value ?? "",
                label: opt.label,
            }))}
            placeholder="无"
        />
    );
}