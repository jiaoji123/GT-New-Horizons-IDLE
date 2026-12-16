import { acceptsPattern } from "../recipes/tinkers/pattern-chest";
import { chestById } from "../factory/containers/chests/chests";
import { performanceScene } from "../performance/PerformanceMonitor";
import { inventoryTipLines } from "../inventory/stack-tip";
import { McFloatingTip } from "../items/nei/McTip";
import { matchesPinyinSearch } from "../localization/pinyin-search";
import { previewCommunityPlan, type CommunityPreview } from "../saves/community-import";
import { ResourceArt } from "../items/ResourceArt";
import { ResourcePicker } from "../recipes/browser/ResourcePicker";
import { resourceLabel, type IndexedResource } from "../items/types";
import type { FactoryIcon } from "../saves/codec";
import { ChromeMenu, chromeAnchorOf, type ChromeAnchor } from "../items/chrome/ChromeMenu";
import { useMachinePicture } from "../factory/machines/useMachinePicture";
import { ResourceIndexPane } from "../items/ResourceIndexPane";
import { useResourcePaneVisibility } from "../items/useResourcePaneVisibility";
import { useUiScale } from "../original/ui-scale";
import { ReactFlowProvider } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import type { BoardNode } from "../factory/board/node-types";
import { aeStorage, deposit, withdraw } from "../ae/storage/model";
import { transferChestSlot, putInto } from "../factory/containers/chests/chest-transfer";
import { tankCapacity } from "../factory/containers/fluids/tank-upgrades";
import { bufferCapacity } from "../factory/wires/buffer-upgrades";
import { RecipeBrowser } from "../recipes/browser/RecipeBrowser";
import { InventoryPanel } from "../inventory/InventoryPanel";
import { sameItem, type Stack } from "../inventory/model";
import { getInventory, setInventory, useInventory } from "../inventory/store";
import {
  changeFactory, chooseBackupDirectory, createFactory, editFactory, exportFactory, exportWorld, importFactory,
  importCommunityFactory, message, setFactoryIcon, isWorldPaused, openFactory, useSaves,
  getBackupDirectory, readDirectoryBackupSettings, setDirectoryBackupSettings,
} from "../saves/store";
import { ExplorationButton } from "../exploration/ExplorationButton";
import { FactoryRename } from "./FactoryRename";
import { GameMenu } from "../app/shell/GameMenu";

const isStorage = (node: BoardNode) =>
  node.type === "chest" || node.type === "ae" || node.type === "buffer" || node.type === "tank";

export { FactoryClock } from "./FactoryClock";

const storageCategories = { buffer: "抽屉", tank: "流体抽屉", chest: "箱子", ae: "AE" } as const;

function compactStock(count: number, precision = 2) {
  if (!Number.isFinite(count)) return "∞";
  const units = ["", "k", "M", "G", "T", "P", "E"];
  let unit = 0;
  while (Math.abs(count) >= 1000 && unit < units.length - 1) {
    count /= 1000;
    unit++;
  }
  let rounded = Number(count.toFixed(precision));
  if (rounded >= 1000 && unit < units.length - 1) {
    rounded /= 1000;
    unit++;
  }
  return `${rounded}${units[unit]}`;
}

function StockSlot({ stack, onClick, showTip }: {
  stack: Stack | null;
  onClick?: (right: boolean, shift: boolean) => void;
  showTip: boolean;
}) {
  const [pointer, setPointer] = useState<{ x: number; y: number }>();
  const label = stack ? resourceLabel(stack.resource) : "空槽";
  return <button type="button" className="factory-plans-slot" aria-label={label}
    aria-readonly={!onClick || undefined}
    onPointerMove={(event) => setPointer({ x: event.clientX, y: event.clientY })}
    onPointerLeave={() => setPointer(undefined)}
    onClick={(event) => onClick?.(false, event.shiftKey)}
    onContextMenu={(event) => { event.preventDefault(); onClick?.(true, false); }}>
    {stack && <>
      <ResourceArt resource={stack.resource} iconPixelSize={58} />
      <small>{compactStock(stack.count, 0).length >= 4 ? compactStock(stack.count, 0) : compactStock(stack.count, 1)}</small>
      {showTip && pointer && <McFloatingTip {...pointer} lines={inventoryTipLines(stack)} />}
    </>}
  </button>;
}

function PlanFace({ nodes, icon }: { nodes: BoardNode[]; icon?: FactoryIcon }) {
  const machine = nodes.find((node) => node.type === "machine");
  const picture = useMachinePicture(machine?.type === "machine" ? machine.data.machineItemId : undefined);
  if (icon) return <span className="factory-plans-face" title={icon.label}>
    {icon.path ? <ResourceArt resource={{ kind: "item", id: icon.resourceId, iconPath: icon.path, dominantColor: icon.color, recipeCount: 0 }} iconPixelSize={48} /> : <span className="factory-plans-noface" style={{ background: icon.color }} />}
  </span>;
  return <span className="factory-plans-face">
    {picture?.iconPath ? <ResourceArt resource={{ kind: "item", id: machine?.id ?? "", iconPath: picture.iconPath, recipeCount: 0 }} iconPixelSize={48} /> : <span className="factory-plans-noface" />}
  </span>;
}

export function FactoryPlans() {
  const { id, factories, openedFactories, busy, directoryBackupStatus } = useSaves();
  const [backupDraft, setBackupDraft] = useState<ReturnType<typeof readDirectoryBackupSettings> & {
    directory?: FileSystemDirectoryHandle;
  }>();
  const backupSettingsDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = backupSettingsDialog.current;
    if (backupDraft && dialog && !dialog.open) dialog.showModal();
  }, [backupDraft]);
  const communityInput = useRef<HTMLInputElement>(null);
  const [community, setCommunity] = useState<CommunityPreview>();
  const [readingCommunity, setReadingCommunity] = useState(false);
  const [clipboardDraft, setClipboardDraft] = useState<string>();
  const clipboardDialog = useRef<HTMLDialogElement>(null);
  const pasting = clipboardDraft !== undefined;
  useEffect(() => {
    const dialog = clipboardDialog.current;
    if (pasting && dialog && !dialog.open) dialog.showModal();
  }, [pasting]);
  const previewSource = (source: File | string) => {
    setFileError("");
    setReadingCommunity(true);
    setCommunity(undefined);
    void previewCommunityPlan(source).then(setCommunity).catch((error) => setFileError(message(error)))
      .finally(() => setReadingCommunity(false));
  };
  const [fileMenu, setFileMenu] = useState<{ kind: "import" | "export"; anchor: ChromeAnchor }>();
  const [exportQuery, setExportQuery] = useState<string>();
  const exportDialog = useRef<HTMLDialogElement>(null);
  const choosingExport = exportQuery !== undefined;
  const exportMatches = choosingExport
    ? factories.filter((factory) => matchesPinyinSearch(factory.name, exportQuery.trim()))
    : [];
  useEffect(() => {
    const dialog = exportDialog.current;
    if (choosingExport && dialog && !dialog.open) dialog.showModal();
  }, [choosingExport]);
  const importInput = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<{ id: string; anchor: ChromeAnchor; confirm?: boolean }>();
  const [rename, setRename] = useState<string>();
  const [iconPicker, setIconPicker] = useState<string>();
  const pickIcon = (id: string, resource: IndexedResource) => {
    setFileError("");
    void setFactoryIcon(id, {
      resourceId: resource.id, label: resourceLabel(resource), path: typeof resource.iconPath === "string" && /^\/(?!\/)/.test(resource.iconPath) && !resource.iconPath.includes("\\")
        ? resource.iconPath : undefined, color: resource.dominantColor,
    }).catch((error) => setFileError(message(error)));
  };
  const menuPlan = factories.find((plan) => plan.id === menu?.id);
  const applyChange = (id: string, name: string | null) => {
    setFileError("");
    void changeFactory(id, name).then(() => {
      if (name === null) setStorageId((current) => current === id ? undefined : current);
    }).catch((error) => setFileError(message(error)));
  };
  const [fileError, setFileError] = useState("");
  const [search, setSearch] = useState("");
  const visible = factories.filter((plan) => plan.name.toLowerCase().includes(search.trim().toLowerCase()));
  const tabs = factories.filter((plan) => openedFactories[plan.id]);
  const latest = tabs.reduce<(typeof tabs)[number] | undefined>((last, plan) =>
    !last || openedFactories[plan.id] >= openedFactories[last.id] ? plan : last, undefined);
  useUiScale();
  const { resourcesOpen, toggleResources } = useResourcePaneVisibility();
  const { inventory } = useInventory();
  const available = new Map<string, number>();
  if (community) for (const stack of inventory.slots) {
    if (stack?.resource.kind === "item")
      available.set(stack.resource.id, (available.get(stack.resource.id) ?? 0) + stack.count);
  }
  let missingDevices = 0;
  let devices = 0;
  for (const node of community?.plan.board.nodes ?? []) {
    if (node.type !== "machine" || !node.data.machineItemId) continue;
    devices++;
    const count = available.get(node.data.machineItemId) ?? 0;
    if (count) available.set(node.data.machineItemId, count - 1);
    else missingDevices++;
  }
  const [storageId, setStorageId] = useState<string>();
  const [storageMode, setStorageMode] = useState<"category" | "container" | "all">("container");
  const [storageQuery, setStorageQuery] = useState("");
  const closeStorage = () => setStorageId(undefined);
  const showStorageTip = !inventory.held;
  const storageMatches = (name: string) => matchesPinyinSearch(name, storageQuery.trim());
  const stackMatches = (stack: Stack | null) => !!stack &&
    (storageMatches(resourceLabel(stack.resource)) || storageMatches(stack.resource.id));
  const [nameDraft, setNameDraft] = useState<string>();
  const nameDialog = useRef<HTMLDialogElement>(null);
  const naming = nameDraft !== undefined;
  useEffect(() => {
    const dialog = nameDialog.current;
    if (naming && dialog && !dialog.open) dialog.showModal();
  }, [naming]);
  const storage = factories.find((plan) => plan.id === storageId);

  const interact = (nodeId: string, slot: number, right: boolean, shift: boolean) => {
    if (!storage || isWorldPaused()) return;
    let nextBag = getInventory();
    editFactory(storage.id, (board) => {
      const nodes = board.nodes.map((node): BoardNode => {
        if (node.id !== nodeId) return node;
        if (node.type === "chest") {
          const result = transferChestSlot(node.data.slots, nextBag, "chest", slot, right, shift,
            chestById(node.data.chestId).patternOnly ? acceptsPattern : undefined);
          nextBag = result.inventory;
          return result.slots === node.data.slots ? node : { ...node, data: { ...node.data, slots: result.slots } };
        }
        if (node.type === "ae") {
          const ae = node.data.ae;
          const held = nextBag.held;
          if (held && !shift) {
            const result = deposit(ae, held, right ? 1 : held.count);
            if (!result.moved) return node;
            nextBag = { ...nextBag, held: result.moved === held.count ? null : { ...held, count: held.count - result.moved } };
            return { ...node, data: { ...node.data, ae: result.state } };
          }
          const item = ae.items[slot];
          if (!item || item.resource.kind !== "item") return node;
          const amount = Math.min(item.count, right ? 1 : shift ? item.count : 64);
          const bag = shift ? putInto(nextBag.slots, { ...item, count: amount }) : undefined;
          const moved = amount - (bag?.rest?.count ?? 0);
          if (!moved) return node;
          nextBag = bag ? { ...nextBag, slots: bag.slots } : { ...nextBag, held: { ...item, count: moved } };
          return { ...node, data: { ...node.data, ae: withdraw(ae, slot, moved) } };
        }
        if (node.type !== "buffer" || node.data.resource.kind !== "item") return node;
        const stock = { resource: node.data.resource, count: node.data.count };
        const held = nextBag.held;
        if (held && !shift) {
          if (!sameItem(held, stock) || held.chargeEU !== undefined || held.wear !== undefined) return node;
          const moved = Math.min(right ? 1 : held.count, bufferCapacity(node.data.upgrade?.resource, node.data.debugUnlimited) - stock.count);
          if (moved <= 0) return node;
          nextBag = { ...nextBag, held: moved === held.count ? null : { ...held, count: held.count - moved } };
          return { ...node, data: { ...node.data, count: node.data.debugUnlimited ? stock.count : stock.count + moved } };
        }
        const amount = node.data.debugUnlimited ? (right ? 1 : 64)
          : Math.min(stock.count, right ? 1 : shift ? stock.count : 64);
        const bag = shift ? putInto(nextBag.slots, { ...stock, count: amount }) : undefined;
        const moved = amount - (bag?.rest?.count ?? 0);
        if (!moved) return node;
        nextBag = bag ? { ...nextBag, slots: bag.slots } : { ...nextBag, held: { ...stock, count: moved } };
        return { ...node, data: { ...node.data, count: node.data.debugUnlimited ? stock.count : stock.count - moved } };
      });
      return nodes.every((node, index) => node === board.nodes[index]) ? board : { ...board, nodes };
    });
    setInventory(nextBag);
  };

  const closeClipboard = () => {
    setClipboardDraft(undefined);
    setCommunity(undefined);
    setFileError("");
  };
  const confirmCommunity = () => {
    if (!community || busy) return;
    setFileError("");
    void importCommunityFactory(community.plan).then(closeClipboard)
      .catch((error) => setFileError(message(error)));
  };
  const communityDetails = community && <>
    <p>可导入 {devices} 台设备、{community.plan.board.edges?.length ?? 0} 条连线。
      背包可提交 {devices - missingDevices} 台，缺少 {missingDevices} 台。缺少的设备会保留为待放置。</p>
    {community.unsupported.length > 0 && <details>
      <summary>{community.unsupported.length} 项配方或机器无法适配</summary>
      <ul>{community.unsupported.map((name, index) => <li key={index}>{name}</li>)}</ul>
    </details>}
    {!!community.skippedWires && <p>{community.skippedWires} 条原方案连线未能适配。</p>}
  </>;

  return <div className="app ui-scale-shell">
    <GameMenu page="plans" exploration={<ExplorationButton />}
      readScene={() => performanceScene("PLAN · 全部工厂", factories.map(plan => plan.board))}>
      <button className="factory-plans-key" type="button" data-menu-anchor="" aria-haspopup="menu"
        disabled={busy || readingCommunity} aria-expanded={fileMenu?.kind === "import"} data-open={fileMenu?.kind === "import" || undefined}
        onClick={(event) => setFileMenu(fileMenu?.kind === "import" ? undefined :
          { kind: "import", anchor: chromeAnchorOf(event.currentTarget) })}>导入 ▾</button>
      <button className="factory-plans-key" type="button" data-menu-anchor="" aria-haspopup="menu"
        disabled={busy || !id} aria-expanded={fileMenu?.kind === "export"} data-open={fileMenu?.kind === "export" || undefined}
        onClick={(event) => setFileMenu(fileMenu?.kind === "export" ? undefined :
          { kind: "export", anchor: chromeAnchorOf(event.currentTarget) })}>导出 ▾</button>
      {fileMenu?.kind === "import" && <ChromeMenu key="import" label="导入" anchor={fileMenu.anchor}
        onClose={() => setFileMenu(undefined)} entries={[
          { label: "导入社区方案", onSelect: () => communityInput.current?.click() },
          { label: "从剪贴板导入", onSelect: () => { setFileError(""); setCommunity(undefined); setClipboardDraft(""); } },
          { label: "导入工厂", onSelect: () => importInput.current?.click() },
        ]} />}
      {fileMenu?.kind === "export" && <ChromeMenu key="export" label="导出" anchor={fileMenu.anchor}
        onClose={() => setFileMenu(undefined)} entries={[
          { label: "导出存档", disabled: !id, onSelect: () => {
            setFileError("");
            void exportWorld(id).catch((error) => setFileError(message(error)));
          } },
          { label: "自动备份设置", onSelect: () => {
            setFileError("");
            setBackupDraft(readDirectoryBackupSettings());
            void getBackupDirectory().then((directory) => {
              setBackupDraft((draft) => draft && !draft.directory ? { ...draft, directory } : draft);
            }).catch((error) => setFileError(message(error)));
          } },
          { label: "导出工厂", disabled: !factories.length, onSelect: () => {
            setFileError("");
            setExportQuery("");
          } },
        ]} />}
      <input hidden ref={communityInput} type="file" accept=".json,application/json" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        setClipboardDraft(undefined);
        previewSource(file);
      }} />
      <input hidden ref={importInput} type="file" accept=".json,.gz,application/json,application/gzip" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        setFileError("");
        void importFactory(file).catch((error) => setFileError(message(error)));
      }} />
    </GameMenu>
    <div className="workspace">
    <main className="factory-plans">
    <header className="factory-plans-head">
      <strong className="factory-plans-tab" data-on>我的工厂 <small>{factories.length}</small></strong>
      <input className="factory-plans-search" aria-label="搜索方案" placeholder="搜索方案"
        value={search} onChange={(event) => setSearch(event.target.value)} />
      {latest && <button className="factory-plans-key factory-plans-close" type="button" aria-label="返回最近打开的工厂" onClick={() => openFactory(latest.id)}>×</button>}
    </header>
    <div className="factory-plans-body">
      {!pasting && <>
        {readingCommunity && <p role="status">正在匹配本地配方与机器…</p>}
        {community && <section className="factory-plans-storage" role="region" aria-label="社区方案导入预览">
          <header><strong>{community.plan.name} · 导入预览</strong>
            <button type="button" disabled={busy} onClick={() => setCommunity(undefined)}>取消</button>
          </header>
          {communityDetails}
          <button type="button" disabled={busy} onClick={confirmCommunity}>确认导入</button>
        </section>}
        {fileError && !choosingExport && !backupDraft && <p role="alert">{fileError}</p>}
      </>}
      {clipboardDraft !== undefined && <dialog ref={clipboardDialog} className="factory-name-dialog factory-clipboard-dialog"
        aria-labelledby="factory-clipboard-title" onCancel={(event) => {
          event.preventDefault();
          if (!busy && !readingCommunity) closeClipboard();
        }}>
        <h2 id="factory-clipboard-title">从剪贴板导入</h2>
        {community ? <>
          <strong>{community.plan.name} · 导入预览</strong>
          {communityDetails}
          {fileError && <p role="alert">{fileError}</p>}
          <div className="factory-clipboard-actions">
            <button type="button" disabled={busy} onClick={() => { setCommunity(undefined); setFileError(""); }}>返回编辑</button>
            <button type="button" disabled={busy} onClick={closeClipboard}>取消</button>
            <button type="button" disabled={busy} onClick={confirmCommunity}>确认导入</button>
          </div>
        </> : <form onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !readingCommunity && clipboardDraft.trim()) previewSource(clipboardDraft);
        }}>
          <textarea autoFocus aria-label="方案链接、方案码或 JSON" placeholder="粘贴方案链接、方案码或 JSON"
            readOnly={readingCommunity} value={clipboardDraft} onChange={(event) => setClipboardDraft(event.target.value)} />
          {readingCommunity && <p role="status">正在匹配本地配方与机器…</p>}
          {fileError && <p role="alert">{fileError}</p>}
          <div className="factory-clipboard-actions">
            <button type="button" disabled={readingCommunity || busy} onClick={closeClipboard}>取消</button>
            <button disabled={busy || readingCommunity || !clipboardDraft.trim()}>预览</button>
          </div>
        </form>}
      </dialog>}
      {backupDraft && <dialog ref={backupSettingsDialog} className="factory-name-dialog factory-backup-settings-dialog"
        aria-labelledby="factory-backup-settings-title" onCancel={(event) => {
          event.preventDefault();
          if (busy) return;
          setBackupDraft(undefined);
          setFileError("");
        }}>
        <header><h2 id="factory-backup-settings-title">自动备份设置</h2></header>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (busy || !backupDraft.directory) return;
          setFileError("");
          void setDirectoryBackupSettings(backupDraft.directory, backupDraft.minutes, backupDraft.copies)
            .catch((error) => setFileError(message(error)));
        }}>
          <div className="factory-backup-directory">
            <span title={backupDraft.directory?.name}>{backupDraft.directory ? `备份目录 · ${backupDraft.directory.name}` : "尚未选择备份目录"}</span>
            <button type="button" disabled={busy} onClick={() => {
              setFileError("");
              void chooseBackupDirectory().then((directory) => {
                if (directory) setBackupDraft((draft) => draft && { ...draft, directory });
              }).catch((error) => setFileError(message(error)));
            }}>选择目录</button>
          </div>
          <label>备份间隔（分钟）<input type="number" disabled={busy} required min={1} step={1}
            value={backupDraft.minutes || ""} onChange={(event) => setBackupDraft({ ...backupDraft, minutes: Number(event.target.value) })} /></label>
          <label>每个存档保留份数<input type="number" disabled={busy} required min={1} step={1}
            value={backupDraft.copies || ""} onChange={(event) => setBackupDraft({ ...backupDraft, copies: Number(event.target.value) })} /></label>
          {fileError && <p role="alert">{fileError}</p>}
          {!fileError && directoryBackupStatus && <p role="status">{directoryBackupStatus}</p>}
          <footer>
            <button type="button" disabled={busy} onClick={() => { setBackupDraft(undefined); setFileError(""); }}>关闭</button>
            <button type="submit" disabled={busy || !backupDraft.directory}>{busy ? "正在备份…" : "保存并备份"}</button>
          </footer>
        </form>
      </dialog>}
      {exportQuery !== undefined && <dialog ref={exportDialog} className="factory-name-dialog factory-export-dialog"
        aria-labelledby="factory-export-title" onCancel={(event) => {
          event.preventDefault();
          if (!busy) setExportQuery(undefined);
        }}>
        <header>
          <h2 id="factory-export-title">导出工厂</h2>
          <button type="button" disabled={busy} onClick={() => setExportQuery(undefined)}>关闭</button>
        </header>
        <input autoFocus type="search" aria-label="搜索工厂" placeholder="搜索工厂"
          value={exportQuery} onChange={(event) => setExportQuery(event.target.value)} />
        <div className="factory-export-list" role="group" aria-label="可导出的工厂">
          {exportMatches.length ? exportMatches.map((factory) => (
              <div className="factory-export-row" key={factory.id}>
                <span>{factory.name}</span>
                <button type="button" disabled={busy} aria-label={`导出 ${factory.name}`} onClick={() => {
                  setFileError("");
                  void exportFactory(factory.id).catch((error) => setFileError(message(error)));
                }}>导出</button>
              </div>
            )) : <p>没有匹配的工厂。</p>}
        </div>
        {fileError && <p role="alert">{fileError}</p>}
      </dialog>}
      <div className="factory-plans-grid">
        <button type="button" className="factory-plans-tile factory-plans-new"
          onClick={() => setNameDraft(`工厂 ${factories.length + 1}`)}>＋ 新建工厂</button>
        {visible.map((plan) => <article className="factory-plans-tile" key={plan.id}
          onDragOver={(event) => {
            if (!busy && event.dataTransfer.types.includes("application/x-fzgtnh-recipe-resource")) {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(event) => {
            const raw = event.dataTransfer.getData("application/x-fzgtnh-recipe-resource");
            if (!raw || busy) return;
            event.preventDefault();
            try {
              const resource = JSON.parse(raw) as IndexedResource | null;
              if (resource && typeof resource.id === "string" && typeof resource.kind === "string")
                pickIcon(plan.id, resource);
            } catch {
              setFileError("无法读取拖放物品");
            }
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            const { left, top, bottom } = event.currentTarget.getBoundingClientRect();
            setMenu({ id: plan.id, anchor: { left: left + 8, top, bottom: Math.min(bottom, top + 20) } });
          }}>
          <button type="button" className="factory-plans-open" title={plan.name} disabled={rename === plan.id}
            onClick={() => openFactory(plan.id)}>
            <PlanFace nodes={plan.board.nodes} icon={plan.icon} />
            {rename !== plan.id && <span className="factory-plans-name">{plan.name}</span>}
            <span className="factory-plans-size">{plan.board.nodes.filter((node) => !isStorage(node)).length} 张卡片 · {plan.board.nodes.filter(isStorage).length} 个容器</span>
          </button>
          {rename === plan.id && <FactoryRename className="factory-plans-rename" initial={plan.name} onDone={(name) => {
            setRename(undefined);
            if (name) applyChange(plan.id, name);
          }} />}
          <button className="factory-plans-chest" type="button" aria-label={`查看${plan.name}的存储`} title="查看存储"
            onClick={() => { setStorageQuery(""); setStorageId(plan.id); }}>
            <img src="/datasets/gtnh/local-2.9.0-rc-2/textures/rendered/chest-dea433e79c7b.png" alt="" />
          </button>
        </article>)}
      </div>
      {menu && menuPlan && <ChromeMenu key={menu.confirm ? "confirm" : "actions"} anchor={menu.anchor}
        label="方案操作" minWidth={menu.confirm ? 150 : 190} onClose={() => setMenu(undefined)}
        title={menu.confirm ? `删除「${menuPlan.name}」？` : undefined}
        entries={menu.confirm ? [
          { label: "删除", tone: "red", onSelect: () => applyChange(menuPlan.id, null) },
          { label: "取消", onSelect: () => {} },
        ] : [
          { label: "打开", onSelect: () => openFactory(menuPlan.id) },
          { label: "重命名", onSelect: () => setRename(menuPlan.id) },
          { label: "设置图标", onSelect: () => setIconPicker(menuPlan.id) },
          { label: "删除", tone: "red", disabled: factories.length === 1,
            tip: factories.length === 1 ? "总存档至少需要一个工厂" : undefined,
            onSelect: () => setMenu({ ...menu, confirm: true }) },
        ]} />}
      {nameDraft !== undefined && <dialog ref={nameDialog} className="factory-name-dialog"
        aria-labelledby="factory-name-title" onCancel={(event) => {
          event.preventDefault();
          setNameDraft(undefined);
        }}>
        <h2 id="factory-name-title">新建工厂</h2>
        <form onSubmit={(event) => {
        event.preventDefault();
        if (busy || !nameDraft.trim()) return;
        createFactory(nameDraft);
        setNameDraft(undefined);
      }}>
        <input autoFocus aria-label="工厂名称" maxLength={60} value={nameDraft}
          onChange={(event) => setNameDraft(event.target.value)} />
        <button disabled={busy || !nameDraft.trim()}>创建</button>
        <button type="button" onClick={() => setNameDraft(undefined)}>取消</button>
      </form></dialog>}
    </div>
    {storage && <div className="factory-storage-layer">
      <section className="factory-plans-storage factory-storage-window" role="region" aria-label={`${storage.name}存储`}>
        <header className="factory-storage-title">
          <strong>{storage.name} · 存储</strong>
          <button type="button" onClick={closeStorage}>关闭</button>
        </header>
        <div className="factory-storage-filters">
          <input type="search" aria-label="搜索工厂存储" placeholder="搜索容器或物品"
            value={storageQuery} onChange={(event) => setStorageQuery(event.target.value)} />
          {([["category", "按类别"], ["container", "按容器"], ["all", "全部"]] as const).map(([mode, label]) =>
            <button key={mode} type="button" aria-pressed={storageMode === mode} onClick={() => setStorageMode(mode)}>
              {label}
            </button>)}
        </div>
        <div className="factory-storage-content">
          {(() => {
            const groups = new Map<string, { title: string; slots: React.ReactNode[] }>();
            for (const node of storage.board.nodes) {
              if (node.type !== "chest" && node.type !== "ae" && node.type !== "buffer" && node.type !== "tank") continue;
              const whole = storageMatches(node.data.title);
              const count = node.type === "buffer" || node.type === "tank"
                ? node.data.debugUnlimited ? Infinity : node.data.count : 0;
              const stocks: (Stack | null)[] = node.type === "chest" ? node.data.slots
                : node.type === "ae" ? [...node.data.ae.items, null]
                : [node.type === "tank" || count ? { resource: node.data.resource, count } : null];
              const cells = stocks.flatMap((stack, index) => {
                if ((!whole && !stackMatches(stack)) || (storageMode === "all" && !stack)) return [];
                return [<StockSlot key={`${node.id}:${index}`} stack={stack} showTip={showStorageTip}
                  onClick={node.type === "tank" ? undefined : (right, shift) => interact(node.id, node.type === "ae" && !stack ? -1 : index, right, shift)} />];
              });
              if (!cells.length) continue;
              const category = storageCategories[node.type];
              let detail = "";
              if (node.type === "chest") detail = `${node.data.slots.filter(Boolean).length}/${node.data.slots.length} 格`;
              else if (node.type === "ae") {
                const { used, bytes } = aeStorage(node.data.ae);
                detail = `${compactStock(used)}/${compactStock(bytes)} 字节`;
              } else {
                const capacity = node.type === "buffer" ? bufferCapacity(node.data.upgrade?.resource)
                  : tankCapacity(node.data.upgrade?.resource);
                detail = node.data.debugUnlimited ? "∞" : `${compactStock(count)}/${compactStock(capacity)}`;
                if (node.type === "tank") detail += " L";
              }
              const key = storageMode === "all" ? "all" : storageMode === "category" ? category : node.id;
              const title = storageMode === "all" ? "" : storageMode === "category" ? category : `${node.data.title} · ${detail}`;
              const group = groups.get(key);
              if (group) group.slots.push(...cells);
              else groups.set(key, { title, slots: cells });
            }
            return groups.size ? [...groups].map(([key, group]) => <section key={key}>
              {group.title && <h3>{group.title}</h3>}
              <div className="factory-plans-slots">{group.slots}</div>
            </section>) : <p>{storageQuery.trim() ? "没有匹配的存储内容。" : "暂无存储内容。"}</p>;
          })()}
        </div>
      </section>
    </div>}
    {iconPicker && <div className="factory-plans-icon-picker">
      <ResourcePicker role="takes" onPick={(resource) => pickIcon(iconPicker, resource)}
        onClose={() => setIconPicker(undefined)} />
    </div>}
    <InventoryPanel />
    <ReactFlowProvider><RecipeBrowser /></ReactFlowProvider>
    </main>
    <ResourceIndexPane open={resourcesOpen} onToggle={toggleResources} />
  </div></div>;
}
