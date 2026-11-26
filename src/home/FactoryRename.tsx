import { useRef, useState } from "react";

export function FactoryRename({ initial, onDone, className }: {
  initial: string; onDone: (name?: string) => void; className: string;
}) {
  const [value, setValue] = useState(initial);
  const finished = useRef(false);
  const finish = (commit: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const name = value.trim();
    onDone(commit && name && name !== initial ? name : undefined);
  };
  return <input autoFocus className={className} aria-label="工厂名称"
    maxLength={60} value={value} onFocus={(event) => event.currentTarget.select()}
    onChange={(event) => setValue(event.target.value)} onBlur={() => finish(true)}
    onKeyDown={(event) => {
      if (event.nativeEvent.isComposing) return;
      event.stopPropagation();
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        finish(event.key === "Enter");
      }
    }} />;
}
