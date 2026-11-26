import { useState } from "react";
import { ChromeMenu, chromeAnchorOf, type ChromeAnchor } from "../../items/chrome/ChromeMenu";
import { FactoryRename } from "../../home/FactoryRename";
import { changeFactory, closeFactoryTabs, openFactory, useSaveSelection, type SaveState } from "../../saves/store";

function openTabs({ openedFactories, factories }: SaveState) {
  const names = new Map(factories.map(({ id, name }) => [id, name]));
  return Object.keys(openedFactories).flatMap((id) => {
    const name = names.get(id);
    return name === undefined ? [] : [{ id, name }];
  });
}

export function FactoryTabs({ onEnter, showingFactory }: { onEnter?: () => void; showingFactory: boolean }) {
  const tabs = useSaveSelection(openTabs, (a, b) => a.length === b.length &&
    a.every((tab, index) => tab.id === b[index].id && tab.name === b[index].name));
  const active = useSaveSelection((state) => state.factoryId);
  const busy = useSaveSelection((state) => state.busy);
  const [rename, setRename] = useState<string>();
  const [menu, setMenu] = useState<{ id: string; anchor: ChromeAnchor }>();
  const target = tabs.find((tab) => tab.id === menu?.id);
  if (!tabs.length) return null;

  return <>
    <div className="factory-tabs" role="group" aria-label="已打开的工厂">
      {tabs.map((tab) => rename === tab.id ? (
        <FactoryRename key={tab.id} className="factory-tab-rename" initial={tab.name} onDone={(name) => {
          setRename(undefined);
          if (name !== undefined) void changeFactory(tab.id, name).catch(() => {});
        }} />
      ) : (
        <button key={tab.id} type="button" className="factory-plans-key factory-tab" disabled={busy}
          aria-current={showingFactory && active === tab.id ? "page" : undefined}
          title={`${tab.name} · 中键关闭，右键更多操作`}
          onClick={() => { onEnter?.(); openFactory(tab.id); }}
          onAuxClick={(event) => {
            if (event.button !== 1) return;
            event.preventDefault();
            closeFactoryTabs(tab.id);
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            if (!busy) setMenu({ id: tab.id, anchor: chromeAnchorOf(event.currentTarget) });
          }}>
          {tab.name}
        </button>
      ))}
    </div>
    {menu && target && <ChromeMenu label="工厂标签页" anchor={menu.anchor} minWidth={160}
      onClose={() => setMenu(undefined)} entries={[
        { label: "重命名", disabled: busy, onSelect: () => setRename(target.id) },
        { label: "关闭其他标签页", disabled: busy || tabs.length < 2,
          onSelect: () => closeFactoryTabs(target.id, true) },
        { label: "关闭标签页", disabled: busy, onSelect: () => closeFactoryTabs(target.id) },
      ]} />}
  </>;
}
