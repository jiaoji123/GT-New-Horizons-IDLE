import { matchesPinyinSearch } from "../../localization/pinyin-search";
import { useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow } from "@xyflow/react";
import {
  ArrowLeft,
  Cable,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  HardDrive,
  LayoutGrid,
  LayoutTemplate,
  X,
} from "lucide-react";
import { transferDisk } from "../storage/disk-transfer";
import { LanGuestActions } from "../../lan/guest-actions";
import { WorldNodeAccess, WorldNodes } from "../../factory/board/world-nodes";
import { aeCanvasTarget, factoryOwners } from "../networks/factory-links";
import type { BoardNode } from "../../factory/board/node-types";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { clickSlot, type Stack } from "../../inventory/model";
import { ResourceArt } from "../../items/ResourceArt";
import { BackpackItemArt } from "../../inventory/BackpackItemArt";
import { resourceLabel, type IndexedResource } from "../../items/types";
import { loadItemResource } from "../../factory/machines/useMachinePicture";
import { isFurnace } from "../../factory/machines/furnace/furnace-fuels";
import { McFloatingTip, itemTipLines } from "../../items/nei/McTip";
import { formatCompact } from "../../original/format-compact";
import { openRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import {
  aeStorage,
  aeDrives,
  DRIVE_SLOTS,
  DRIVES_PER_PAGE,
  ME_DRIVE_ID,
  isStorageCell,
  aeUsed,
  aeItemKey,
  moveAEStockIntoBag,
  deposit,
  withdraw,
  type AENode,
  type AELink,
  type AEState,
} from "../storage/model";
import { MachineGlyph } from "../../factory/overview/OverviewRail";
import { LocateBoardNode } from "../../factory/board/locate-node";
import { assemblyOfferId, assemblyOffers, submitAssembly, type AssemblyOffer } from "../crafting/assembly-orders";
import { orderUses } from "../crafting/assembler";
import { AssemblyOrderPanel } from "../crafting/AssemblyOrderPanel";
import type { Recipe } from "../../recipes/types";
import { MachinePatternSlots } from "../crafting/MachinePatternSlots";
import { replaceMachinePattern } from "../crafting/machine-patterns";
import "./ae.css";

type Terminal = "storage" | "interfaces" | "patterns" | "disks";
const terminalTitles: Record<Terminal, string> = {
  storage: "存储终端",
  interfaces: "接口终端",
  patterns: "样板终端",
  disks: "磁盘管理终端",
};
export function TerminalSlot({
  item,
  label,
  press,
  hover,
  disabled,
  order,
  backpack,
}: {
  item: Stack | null;
  disabled?: boolean;
  order?: () => void;
  backpack?: boolean;
  label: string;
  press: (right: boolean, shift: boolean) => void;
  hover: (item: Stack | null) => void;
}) {
  const [metadata, setMetadata] = useState<IndexedResource>();
  const id = item?.resource.id;
  useEffect(() => {
    if (!id) return;
    let active = true;
    void loadItemResource(id).then(
      (resource) => {
        if (active) setMetadata(resource);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [id]);
  const resource =
    item && metadata?.id === id
      ? {
          ...metadata,
          ...item.resource,
          iconPath: item.resource.iconPath ?? metadata.iconPath,
          displayName: item.resource.displayName ?? metadata.displayName,
          translatedName: item.resource.translatedName ?? metadata.translatedName,
        }
      : item?.resource;
  return (
    <button
      type="button"
      className="inventory-slot ae-slot"
      disabled={disabled}
      aria-label={item ? `${resourceLabel(resource!)}，${item.count}个` : label}
      onPointerEnter={() => hover(item && resource ? { ...item, resource } : null)}
      onPointerLeave={() => hover(null)}
      onClick={(event) => press(false, event.shiftKey)}
      onMouseDown={(event) => {
        if (order && event.button === 1) event.preventDefault();
      }}
      onAuxClick={(event) => {
        if (!order || event.button !== 1) return;
        event.preventDefault();
        order();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        press(true, event.shiftKey);
      }}
    >
      {order && (
        <span className="ae-craftable" title="中键打开自动合成">
          +
        </span>
      )}
      {item && resource && (
        <>
          {backpack ? <BackpackItemArt resource={resource} iconPixelSize={36} />
            : <ResourceArt resource={resource} iconPixelSize={36} />}
          {item.count > 0 && <span className="inventory-count">{formatCompact(item.count)}</span>}
        </>
      )}
    </button>
  );
}

export function AETerminal({ node, onClose }: { node: AENode; onClose: () => void }) {
  const { getNode: getVisibleNode, updateNodeData } = useReactFlow<BoardNode>();
  const guest = useContext(LanGuestActions);
  const worldNodes = useContext(WorldNodes);
  const worldAccess = useContext(WorldNodeAccess);
  const { open: recipeOpen } = useRecipeBrowser();
  const worldById = useMemo(() => new Map(worldNodes.map((entry) => [entry.id, entry])), [worldNodes]);
  const getNode = (id: string) => worldById.get(id);
  const { inventory } = useInventory();
  const [terminal, setTerminal] = useState<Terminal>("storage");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [hovered, setHovered] = useState<Stack | null>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [diskPage, setDiskPage] = useState(0);
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const locateNode = useContext(LocateBoardNode);
  const [orderItem, setOrderItem] = useState<string>();
  const [orderPending, setOrderPending] = useState(false);
  const [orderError, setOrderError] = useState("");
  const state = node.data.ae;
  const drives = aeDrives(state);
  const storage = aeStorage(state);
  const read = () => {
    const current = getVisibleNode(node.id);
    return current?.type === "ae" ? current : undefined;
  };
  const change = (edit: (state: AEState) => AEState) => {
    const current = read();
    if (current) updateNodeData(node.id, { ae: edit(current.data.ae) });
  };
  const selectTerminal = (value: Terminal) => {
    setTerminal(value);
    setMessage("");
    setHovered(null);
  };
  useEffect(() => {
    const move = (event: PointerEvent) => setPointer({ x: event.clientX, y: event.clientY });
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || recipeOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (orderItem) setOrderItem(undefined);
        else onClose();
        return;
      }
      if (
        orderItem ||
        !hovered ||
        inventory.held ||
        event.repeat ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement && event.target.closest("input, textarea, select"))
      )
        return;
      const value = event.key.toLowerCase();
      if (value !== "r" && value !== "u") return;
      event.preventDefault();
      onClose();
      openRecipeBrowser(hovered.resource, value === "r" ? "recipes" : "uses");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", key);
    };
  }, [onClose, hovered, inventory.held, orderItem, recipeOpen]);

  const put = (right: boolean, fromBag?: number) => {
    if (guest) {
      guest({ type: "ae-deposit", id: node.id, right, fromBag });
      setHovered(null);
      return;
    }
    const bag = getInventory(),
      current = read();
    const item = fromBag === undefined ? bag.held : bag.slots[fromBag];
    if (!current || !item) return;
    const result = deposit(current.data.ae, item, right ? 1 : item.count);
    if (!result.moved) {
      setMessage("存储已满，请在磁盘管理终端安装ME存储元件");
      return;
    }
    const rest = result.moved === item.count ? null : { ...item, count: item.count - result.moved };
    updateNodeData(node.id, { ae: result.state });
    if (fromBag === undefined) setInventory({ ...bag, held: rest });
    else {
      const slots = bag.slots.slice();
      slots[fromBag] = rest;
      setInventory({ ...bag, slots });
    }
    setMessage("");
    setHovered(null);
  };
  const take = async (item: Stack, right: boolean, shift: boolean) => {
    if (guest) {
      guest({ type: "ae-withdraw", id: node.id, itemKey: aeItemKey(item), right, shift });
      setHovered(null);
      return;
    }
    let resource: IndexedResource;
    try {
      resource = await loadItemResource(item.resource.id);
    } catch {
      setMessage("物品信息读取失败，请重试");
      return;
    }
    const current = read(),
      bag = getInventory();
    if (!current) return;
    const index = current.data.ae.items.findIndex((value) => aeItemKey(value) === aeItemKey(item));
    const actual = current.data.ae.items[index];
    if (!actual || (bag.held && aeItemKey(bag.held) !== aeItemKey(actual))) return;
    resource = {
      ...resource,
      ...actual.resource,
      iconPath: actual.resource.iconPath ?? resource.iconPath,
      translatedName: actual.resource.translatedName ?? resource.translatedName,
      displayName: actual.resource.displayName ?? resource.displayName,
    };
    const amount = Math.min(
      actual.count,
      shift ? actual.count : right ? Math.ceil(Math.min(64, actual.count) / 2) : 64,
    );
    if (shift) {
      const moved = moveAEStockIntoBag(bag.slots, { ...actual, resource, count: amount });
      if (!moved.moved) {
        setMessage("背包空间不足");
        return;
      }
      updateNodeData(node.id, { ae: withdraw(current.data.ae, index, moved.moved) });
      setInventory({ ...bag, slots: moved.slots });
    } else {
      const moved = Math.min(amount, 64 - (bag.held?.count ?? 0));
      if (!moved) return;
      updateNodeData(node.id, { ae: withdraw(current.data.ae, index, moved) });
      setInventory({
        ...bag,
        held: { ...actual, resource, count: moved + (bag.held?.count ?? 0) },
      });
    }
    setHovered(null);
    setMessage("");
  };
  const disk = (row: number, cell: number | null, fromBag?: number) => {
    if (guest) {
      guest({ type: "ae-disk", id: node.id, row, cell, fromBag });
      return;
    }
    const current = read();
    if (!current) return;
    const result = transferDisk(current.data.ae, getInventory(), row, cell, fromBag);
    if (typeof result === "string") return setMessage(result);
    if (!result) return;
    updateNodeData(node.id, { ae: result.ae });
    setInventory(result.inventory);
    setMessage("");
    setHovered(null);
  };
  const bagClick = (index: number, right: boolean, shift: boolean) => {
    const bag = getInventory();
    if (shift && !bag.held && bag.slots[index] && terminal === "storage") {
      put(false, index);
      return;
    }
    if (shift && !bag.held && bag.slots[index] && terminal === "disks") {
      const item = bag.slots[index]!;
      const rows = aeDrives(read()?.data.ae ?? state);
      const start = diskPage * DRIVES_PER_PAGE;
      const end = Math.min(start + DRIVES_PER_PAGE, rows.length);
      for (let i = start; i < end; i++) {
        const row = rows[i];
        if (item.resource.id === ME_DRIVE_ID && !row.drive) {
          disk(i, null, index);
          return;
        }
        if (row.drive && isStorageCell(item)) {
          const slot = row.cells.indexOf(null);
          if (slot >= 0) {
            disk(i, slot, index);
            return;
          }
        }
      }
      setMessage("本页没有可用的对应槽位");
      return;
    }
    if (guest) {
      guest({ type: "bag", slot: index, right });
      setHovered(null);
      return;
    }
    setInventory(clickSlot(bag, index, right));
    setHovered(null);
  };
  const linkChange = (target: string, edit: Pick<Partial<AELink>, "supply" | "receive" | "batches" | "rate" | "whitelist">) =>
    guest ? guest({ type: "ae-link-edit", id: node.id, target, edit }) : change((s) => ({
      ...s,
      links: s.links.map((link) => (link.target === target ? { ...link, ...edit } : link)),
    }));
  const { offers, byOutput } = useMemo(() => {
    const offers = assemblyOffers({ links: state.links }, (id) => worldById.get(id));
    const byOutput = new Map<string, AssemblyOffer[]>();
    for (const offer of offers) {
      const id = offer.recipe.outputs[0].id;
      const list = byOutput.get(id);
      if (list) list.push(offer);
      else byOutput.set(id, [offer]);
    }
    return { offers, byOutput };
  }, [state.links, worldById]);
  const stockIds = new Set(state.items.map((item) => item.resource.id));
  const catalog = [
    ...state.items,
    ...[...byOutput.entries()].flatMap(([id, entries]) =>
      stockIds.has(id) ? [] : [{ resource: entries[0].recipe.outputs[0], count: 0 }],
    ),
  ];
  const submitOrder = (selected: AssemblyOffer, quantity: number, signature: string) => {
    const offer = assemblyOfferId(selected);
    if (guest) {
      if (orderPending) return false;
      setOrderPending(true);
      setOrderError("");
      guest({ type: "ae-order", id: node.id, offer, quantity, preview: signature }, (accepted) => {
        setOrderPending(false);
        if (accepted) {
          setOrderItem((item) => item === orderItem ? undefined : item);
          setMessage("自动合成订单已提交");
        } else setOrderError("订单未确认，请核对队列、库存和样板后重试");
      });
      return true;
    }
    const current = read();
    if (!current) return false;
    const next = submitAssembly(current.data.ae, offer, quantity, signature, getNode);
    if (!next) return false;
    updateNodeData(node.id, { ae: next });
    setOrderItem(undefined);
    setMessage("自动合成订单已提交");
    return true;
  };
  const items = catalog.filter((item) =>
    matchesPinyinSearch(`${resourceLabel(item.resource)} ${item.resource.id}`, search),
  );
  const pages = Math.max(1, Math.ceil(items.length / 54)),
    currentPage = Math.min(page, pages - 1);
  const displayed = items.slice(currentPage * 54, currentPage * 54 + 54);
  const groups = new Map<string | undefined, AELink[]>();
  const owners = terminal === "interfaces" || terminal === "patterns" ? factoryOwners(worldNodes) : undefined;
  if (terminal === "interfaces" && owners) {
    for (const link of state.links) {
      const device = getNode(link.target);
      const outer = device && aeCanvasTarget(device, node.board ?? "main", owners);
      const key = outer?.type === "pack" && outer.id !== link.target ? outer.id : undefined;
      const group = groups.get(key) ?? [];
      group.push(link);
      groups.set(key, group);
    }
  }
  const patternMachines = terminal === "patterns" ? state.links.flatMap((link) => {
    const machine = getNode(link.target);
    return machine?.type === "machine" && machine.data.aePatterns?.installed ? [machine] : [];
  }) : [];

  const choosePattern = (id: string, index: number, recipe: Recipe | null) => {
    if (guest) {
      guest({ type: "ae-pattern", id, core: node.id, slot: index, recipeId: recipe?.id ?? null });
      return;
    }
    if (!worldAccess) return "画布已关闭";
    const connected = (nodes: readonly BoardNode[]) => nodes.some((entry) =>
      entry.id === node.id && entry.type === "ae" && entry.data.ae.links.some((link) => link.target === id),
    );
    const current = worldAccess.read();
    if (!connected(current)) return "这台机器已断开 AE 连接";
    const result = replaceMachinePattern(current.find((entry) => entry.id === id), index, recipe);
    if (typeof result === "string") return result;
    worldAccess.update(id, (latest, nodes) => {
      if (latest.type !== "machine" || !connected(nodes)) return latest;
      const next = replaceMachinePattern(latest, index, recipe);
      return typeof next === "string" ? latest : { ...latest, data: { ...latest.data, aePatterns: next } };
    });
  };
  return createPortal(
    <div
      className="ae-overlay ui-zoom"
      data-ae-terminal=""
      data-order-open={orderItem ? "" : undefined}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="ae-window ae-terminal"
        role="dialog"
        aria-label="AE终端"
        onPointerDownCapture={(event) =>
          window.dispatchEvent(
            new CustomEvent("fzgtnh-base:inventory-pointer", {
              detail: { x: event.clientX, y: event.clientY },
            }),
          )
        }
      >
        <nav className="ae-sidebar" aria-label="AE终端切换">
          <button
            title="存储终端"
            aria-label="存储终端"
            aria-pressed={terminal === "storage"}
            onClick={() => selectTerminal("storage")}
          >
            <LayoutGrid />
          </button>
          <button
            title="接口终端"
            aria-label="接口终端"
            aria-pressed={terminal === "interfaces"}
            onClick={() => selectTerminal("interfaces")}
          >
            <Cable />
          </button>
          <button
            title="样板终端"
            aria-label="样板终端"
            aria-pressed={terminal === "patterns"}
            onClick={() => selectTerminal("patterns")}
          >
            <LayoutTemplate />
          </button>
          <button
            title="磁盘管理终端"
            aria-label="磁盘管理终端"
            aria-pressed={terminal === "disks"}
            onClick={() => selectTerminal("disks")}
          >
            <HardDrive />
          </button>
          <button
            title={state.showLines ? "隐藏AE连线" : "显示AE连线"}
            aria-label={state.showLines ? "隐藏AE连线" : "显示AE连线"}
            aria-pressed={state.showLines}
            onClick={() => guest ? guest({ type: "ae-lines", id: node.id }) : change((s) => ({ ...s, showLines: !s.showLines }))}
          >
            {state.showLines ? <Eye /> : <EyeOff />}
          </button>
        </nav>
        <div className="ae-terminal-body">
          <header>
            {terminal !== "storage" && (
              <button
                title="返回存储终端"
                aria-label="返回存储终端"
                onClick={() => selectTerminal("storage")}
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <strong>{terminalTitles[terminal]}</strong>
            <button className="ae-close" aria-label="关闭终端" onClick={onClose}>
              <X size={18} />
            </button>
          </header>
          {terminal === "storage" && (
            <>
              <div className="ae-storage-tools">
                <input
                  aria-label="搜索核心库存"
                  placeholder="搜索物品、ID…"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(0);
                  }}
                />
                <button
                  aria-label="上一页"
                  disabled={!currentPage}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {currentPage + 1}/{pages}
                </span>
                <button
                  aria-label="下一页"
                  disabled={currentPage + 1 >= pages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="ae-grid ae-storage-grid">
                {Array.from({ length: 54 }, (_, i) => (
                  <TerminalSlot
                    key={displayed[i] ? aeItemKey(displayed[i]) : `empty-${i}`}
                    item={displayed[i] ?? null}
                    label="空存储格，点击存入"
                    hover={setHovered}
                    order={
                      displayed[i] && byOutput.has(displayed[i].resource.id)
                        ? () => {
                            setHovered(null);
                            setOrderError("");
                            setOrderItem(displayed[i].resource.id);
                          }
                        : undefined
                    }
                    press={(right, shift) => {
                      if (getInventory().held) put(right);
                      else if (displayed[i]?.count) void take(displayed[i], right, shift);
                    }}
                  />
                ))}
              </div>
              <div className="ae-terminal-summary">
                {aeUsed(state).toLocaleString()} 个 · {storage.used.toLocaleString()} /{" "}
                {storage.bytes.toLocaleString()} 字节
                {!!storage.overflow && ` · ${storage.overflow.toLocaleString()} 个超出容量`}
              </div>
            </>
          )}
          {terminal === "storage" && !!state.orders?.length && (
            <div className="ae-order-list" aria-label="自动合成订单">
              {state.orders.map((order) => {
                const steps = order.graph?.steps ?? [order];
                const total = steps.reduce((sum, step) => sum + step.total, 0);
                const left = steps.reduce((sum, step) => sum + step.remaining, 0);
                const waiting =
                  order.pending.length || (left === 0 && order.graph?.delivery.length);
                return (
                  <div key={order.id}>
                    {resourceLabel(order.results[0].resource)} · {total - left}/{total} 批
                    {waiting ? " · 等待存储空间" : !state.enabled ? " · 已暂停" : ""}
                  </div>
                );
              })}
            </div>
          )}
          {terminal === "disks" && (
            <>
              <div className="ae-storage-tools ae-disk-tools">
                <button
                  aria-label="上一页驱动器"
                  disabled={diskPage === 0}
                  onClick={() => {
                    setDiskPage(diskPage - 1);
                    setHovered(null);
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {diskPage + 1}/{Math.ceil(drives.length / DRIVES_PER_PAGE)}
                </span>
                <button
                  aria-label="下一页驱动器"
                  disabled={(diskPage + 1) * DRIVES_PER_PAGE >= drives.length}
                  onClick={() => {
                    setDiskPage(diskPage + 1);
                    setHovered(null);
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="ae-drive-list" key={diskPage}>
                {drives
                  .slice(diskPage * DRIVES_PER_PAGE, (diskPage + 1) * DRIVES_PER_PAGE)
                  .map((row, i) => {
                    const index = diskPage * DRIVES_PER_PAGE + i;
                    const folded = collapsed.includes(index);
                    return (
                      <section className="ae-drive-row" key={index}>
                        <button
                          type="button"
                          className="ae-drive-fold"
                          aria-expanded={!folded}
                          onClick={() => {
                            setCollapsed((previous) =>
                              folded
                                ? previous.filter((value) => value !== index)
                                : [...previous, index],
                            );
                            setHovered(null);
                          }}
                        >
                          {folded ? "▸" : "▾"} 驱动器 {index + 1} ·{" "}
                          {row.cells.filter(Boolean).length}/{DRIVE_SLOTS}
                        </button>
                        {!folded && (
                          <div className="ae-drive-layout">
                            <div className="ae-grid ae-drive-slot">
                              <TerminalSlot
                                item={row.drive}
                                label="ME驱动器槽"
                                hover={setHovered}
                                press={() => disk(index, null)}
                              />
                            </div>
                            <div className="ae-grid ae-drive-cells">
                              {row.cells.map((cell, slot) => (
                                <TerminalSlot
                                  key={slot}
                                  item={cell}
                                  label={`ME存储元件槽 ${slot + 1}`}
                                  disabled={!row.drive && !cell}
                                  hover={setHovered}
                                  press={() => disk(index, slot)}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </section>
                    );
                  })}
              </div>
              <div className="ae-terminal-summary">容量 {storage.bytes.toLocaleString()} 字节</div>
            </>
          )}
          {terminal === "interfaces" && (
            <div className="ae-interface-page">
              <div className="ae-address">网络地址 {state.address}</div>
              {!state.links.length && (
                <p>关闭终端，从核心右上角AE接线按钮拖线到目标卡片，再回到这里配置。</p>
              )}
              {[...groups].map(([factory, links]) => {
                const rows = links.map((link) => {
                  const device = getNode(link.target);
                  const patternMode =
                    device?.type === "machine" && device.data.aePatterns?.mode === "ae";
                  const fuelSupply = patternMode && isFurnace(device.data.machineItemId);
                  return (
                    <div className="ae-link" key={link.target}>
                      <div className="ae-link-heading">
                        {device && <MachineGlyph node={device} />}
                        <div>
                          <strong>{device?.data.title ?? "设备已删除"}</strong>
                          <div className="ae-link-address">
                            <span title={link.target}>{link.target.slice(0, 8)}</span>
                            <button
                              disabled={!device || !locateNode}
                              onClick={() => {
                                onClose();
                                locateNode?.(link.target);
                              }}
                            >
                              定位
                            </button>
                          </div>
                        </div>
                      </div>
                      {device?.type === "assembler" ? (
                        <small>提供工作台自动合成</small>
                      ) : (
                        <>
                          <label>
                            <input
                              type="checkbox"
                              checked={link.supply}
                              disabled={patternMode && !fuelSupply}
                              onChange={(event) =>
                                linkChange(link.target, { supply: event.target.checked })
                              }
                            />
                            {fuelSupply ? "供燃料" : "供料"}
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={link.receive}
                              disabled={patternMode}
                              onChange={(event) =>
                                linkChange(link.target, { receive: event.target.checked })
                              }
                            />
                            收货
                          </label>
                          <label>
                            缓存批数
                            <input
                              type="number"
                              value={link.batches}
                              min="1"
                              max="64"
                              onChange={(event) => {
                                const value = Number(event.target.value);
                                if (Number.isInteger(value) && value >= 1 && value <= 64)
                                  linkChange(link.target, { batches: value });
                              }}
                            />
                          </label>
                          <label>
                            个/秒
                            <input
                              type="number"
                              value={link.rate}
                              min="1"
                              max="10000"
                              onChange={(event) => {
                                const value = Number(event.target.value);
                                if (Number.isInteger(value) && value >= 1 && value <= 10000)
                                  linkChange(link.target, { rate: value });
                              }}
                            />
                          </label>
                          <input
                            key={link.whitelist.join(",")}
                            aria-label="物品白名单"
                            placeholder="白名单ID，逗号分隔，留空允许全部"
                            defaultValue={link.whitelist.join(",")}
                            onBlur={(event) =>
                              linkChange(link.target, {
                                whitelist: [
                                  ...new Set(
                                    event.target.value
                                      .split(/[,，]/)
                                      .map((value) => value.trim())
                                      .filter(Boolean),
                                  ),
                                ],
                              })
                            }
                          />
                        </>
                      )}
                      <button
                        onClick={() => {
                          if (
                            read()?.data.ae.orders?.some((order) => orderUses(order, link.target))
                          ) {
                            setMessage("请等相关自动合成订单完成后再断开");
                            return;
                          }
                          if (guest) guest({ type: "ae-link-remove", id: node.id, target: link.target });
                          else change((s) => ({
                            ...s,
                            links: s.links.filter((item) => item.target !== link.target),
                          }));
                        }}
                      >
                        断开
                      </button>
                      {device?.type === "machine" &&
                        device.data.nonRecipe &&
                        !device.data.machineRecipe &&
                        device.data.machineItemId !== "gregtech:gt.blockmachines@1110" && (
                          <small>此设备的流体或锅炉燃料继续由原管线供应。</small>
                        )}
                    </div>
                  );
                });
                return factory ? (
                  <details className="ae-interface-factory" key={factory} open>
                    <summary>{getNode(factory)?.data.title ?? "工厂"} · {links.length} 个接口</summary>
                    {rows}
                  </details>
                ) : <div key="direct">{rows}</div>;
              })}
            </div>
          )}
          {terminal === "patterns" && (
            <div className="ae-interface-page">
              {!patternMachines.length && <p>当前网络没有安装 ME 接口的机器。</p>}
              {patternMachines.map((machine) => {
                const outer = owners && aeCanvasTarget(machine, node.board ?? "main", owners);
                const factory = outer?.type === "pack" ? outer.data.title : undefined;
                return (
                  <section className="ae-pattern-machine" key={machine.id}>
                    <div className="ae-link-heading">
                      <MachineGlyph node={machine} />
                      <strong>{machine.data.title} ×{machine.data.aePatterns?.copies ?? 1}</strong>
                      {factory && <small>{factory}</small>}
                      {machine.data.aePatterns?.mode === "fixed" && <small>固定配方模式</small>}
                      <button disabled={!locateNode} onClick={() => {
                        onClose();
                        locateNode?.(machine.id);
                      }}>定位</button>
                    </div>
                    <MachinePatternSlots
                      id={machine.id}
                      data={machine.data}
                      choose={(index, recipe) => choosePattern(machine.id, index, recipe)}
                      onMessage={setMessage}
                    />
                  </section>
                );
              })}
            </div>
          )}
          <div className="ae-bag-label">背包</div>
          <div className="ae-grid ae-bag-grid">
            {inventory.slots.map((item, i) => (
              <TerminalSlot
                key={i}
                item={item}
                label={`背包第${i + 1}格`}
                backpack
                hover={setHovered}
                press={(right, shift) => bagClick(i, right, shift)}
              />
            ))}
          </div>
          {message && <p role="status">{message}</p>}
        </div>
      </section>
      {orderItem && (
        <AssemblyOrderPanel
          state={state}
          offers={byOutput.get(orderItem) ?? []}
          network={offers}
          close={() => setOrderItem(undefined)}
          submit={submitOrder}
          pending={orderPending}
          submissionError={orderError}
        />
      )}
      {hovered && !orderItem && !inventory.held && (
        <McFloatingTip
          x={pointer.x}
          y={pointer.y}
          lines={itemTipLines({
            name: resourceLabel(hovered.resource),
            id: hovered.resource.id,
            tooltip: hovered.resource.tooltip,
            extra: [`数量 ${hovered.count}`],
          })}
        />
      )}
    </div>,
    document.body,
  );
}
