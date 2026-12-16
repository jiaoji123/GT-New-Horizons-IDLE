import { hasWorkbenchMaterialCost } from "../../recipes/crafting/craft";
import { LanGuestActions } from "../../lan/guest-actions";
import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useReactFlow, type NodeProps } from "@xyflow/react";
import { HardDrive, LayoutGrid, X } from "lucide-react";
import type { BoardNode } from "../../factory/board/node-types";
import { openCardActions } from "../../factory/board/BoardContextMenu";
import { CardTitle } from "../../factory/board/CardTitle";
import { clickSlot, type Stack } from "../../inventory/model";
import { getInventory, setInventory, useInventory } from "../../inventory/store";
import { openPatternRecipeBrowser, useRecipeBrowser } from "../../recipes/browser/browser-state";
import { resourceLabel } from "../../items/types";
import { ResourceArt } from "../../items/ResourceArt";
import {
  ASSEMBLER_ART,
  ASSEMBLER_ID,
  assemblyLanes,
  emptyAssemblyGroup,
  MAX_INTERFACE_GROUPS,
  ME_INTERFACE_ID,
  orderUses,
  supportedPattern,
  type AssemblerNode,
} from "./assembler";
import { TerminalSlot } from "../ui/AETerminal";
import "../ui/ae.css";

export function AssemblerCard({ id, data, selected }: NodeProps<AssemblerNode>) {
  const [open, setOpen] = useState(false);
  const lanes = data.assembler.groups.reduce((sum, group) => sum + assemblyLanes(group), 0);
  return (
    <>
      <div
        className="cc-card base-empty-card ae-card"
        data-node-glance-root=""
        data-selected={selected || undefined}
        title="双击打开分子装配室"
        onDoubleClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <div className="cc-head">
          <button
            className="cc-key nodrag"
            data-glyph="menu"
            aria-label="装配室操作"
            onClick={(event) => openCardActions(id, event.currentTarget)}
          />
          <CardTitle id={id}>{data.title}</CardTitle>
        </div>
        <div className="cc-pic">
          <img className="cc-art" src={ASSEMBLER_ART} alt="" draggable={false} />
          <div className="cc-count base-machine-count" data-run={`×${lanes}`} />
        </div>
        <div
          className="cc-glance"
          data-node-detail="glance"
          data-name={data.title}
          data-count={`×${lanes}`}
          style={{ backgroundImage: `url("${ASSEMBLER_ART}")` }}
        />
      </div>
      {open && <AssemblerTerminal id={id} data={data} close={() => setOpen(false)} />}
    </>
  );
}

function AssemblerTerminal({
  id,
  data,
  close,
}: {
  id: string;
  data: AssemblerNode["data"];
  close: () => void;
}) {
  const guest = useContext(LanGuestActions);
  const { getNode, getNodes, updateNodeData } = useReactFlow<BoardNode>();
  const { inventory } = useInventory();
  const browser = useRecipeBrowser();
  const [page, setPage] = useState<"patterns" | "gear">("patterns");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (browser.open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close, browser.open]);
  const changeGear = (index: number, slot: number | null) => {
    if (guest) {
      guest({ type: "ae-assembler-slot", id, group: index, slot });
      return;
    }
    const node = getNode(id),
      bag = getInventory();
    if (node?.type !== "assembler") return;
    const groups = node.data.assembler.groups.slice();
    const group = groups[index],
      held = bag.held;
    const old = slot === null ? group.host : group.machines[slot];
    if (!old && !held) return;
    if (held && held.resource.id !== (slot === null ? ME_INTERFACE_ID : ASSEMBLER_ID)) {
      setMessage(slot === null ? "此槽只接受ME接口" : "此槽只接受分子装配室");
      return;
    }
    if (old && held && held.count > 1) {
      setMessage("请先取出原设备");
      return;
    }
    if (
      old &&
      getNodes().some(
        (core) =>
          core.type === "ae" && core.data.ae.orders?.some((order) => orderUses(order, id, index)),
      )
    ) {
      setMessage("请等本组订单完成后再取出设备");
      return;
    }
    if (
      slot === null &&
      old &&
      !held &&
      (group.patterns.some(Boolean) || group.machines.some(Boolean))
    ) {
      setMessage("请先移除本组样板和分子装配室");
      return;
    }
    if (slot !== null && !group.host) return;
    const installed: Stack | null = held ? { ...held, count: 1 } : null;
    if (slot === null) groups[index] = { ...group, host: installed };
    else {
      const machines = group.machines.slice();
      machines[slot] = installed;
      groups[index] = { ...group, machines };
    }
    if (groups.at(-1)?.host && groups.length < MAX_INTERFACE_GROUPS)
      groups.push(emptyAssemblyGroup());
    updateNodeData(id, { assembler: { groups } });
    setInventory({
      ...bag,
      held: old ?? (held && held.count > 1 ? { ...held, count: held.count - 1 } : null),
    });
    setMessage("");
  };
  const setPattern = (
    index: number,
    slot: number,
    recipe: AssemblerNode["data"]["assembler"]["groups"][number]["patterns"][number],
  ) => {
    if (guest) {
      guest({ type: "ae-pattern", id, group: index, slot, recipeId: recipe?.id ?? null });
      return;
    }
    const node = getNode(id);
    if (node?.type !== "assembler") return "分子装配室已移除";
    const groups = node.data.assembler.groups.slice();
    const group = groups[index];
    if (!group?.host) return "请先安装ME接口";
    if (recipe && (!supportedPattern(recipe) || !hasWorkbenchMaterialCost(recipe))) return "该工作台配方暂不支持自动合成";
    const patterns = group.patterns.slice();
    patterns[slot] = recipe;
    groups[index] = { ...group, patterns };
    updateNodeData(id, { assembler: { groups } });
    return undefined;
  };
  if (browser.open) return null;
  const { groups } = data.assembler;
  return createPortal(
    <div
      className="ae-overlay ui-zoom"
      data-ae-terminal=""
      onPointerDown={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) close();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <section
        className="ae-window ae-terminal"
        role="dialog"
        aria-label="分子装配室终端"
        onPointerDownCapture={(event) =>
          window.dispatchEvent(
            new CustomEvent("fzgtnh-base:inventory-pointer", {
              detail: { x: event.clientX, y: event.clientY },
            }),
          )
        }
      >
        <nav className="ae-sidebar" aria-label="分子装配室终端切换">
          <button
            title="样板终端"
            aria-label="样板终端"
            aria-pressed={page === "patterns"}
            onClick={() => {
              setPage("patterns");
              setMessage("");
            }}
          >
            <LayoutGrid />
          </button>
          <button
            title="设备管理"
            aria-label="设备管理"
            aria-pressed={page === "gear"}
            onClick={() => {
              setPage("gear");
              setMessage("");
            }}
          >
            <HardDrive />
          </button>
        </nav>
        <div className="ae-terminal-body">
          <header>
            <strong>{page === "gear" ? "装配设备管理" : "合成样板终端"}</strong>
            <button aria-label="关闭终端" onClick={close}>
              <X size={18} />
            </button>
          </header>
          <div className="ae-drive-list">
            {page === "patterns" && !groups.some((group) => group.host) && (
              <p>请先在左侧设备管理安装ME接口，解锁合成样板槽。</p>
            )}
            {groups.map((group, index) =>
              page === "gear" ? (
                <section className="ae-drive-row" key={index}>
                  <p>
                    接口 {index + 1} · {assemblyLanes(group)} 台分子装配室
                  </p>
                  <div className="ae-drive-layout ae-assembler-layout">
                    <div className="ae-grid ae-drive-slot">
                      <TerminalSlot
                        item={group.host}
                        label="ME接口槽"
                        hover={() => {}}
                        press={() => changeGear(index, null)}
                      />
                    </div>
                    <div className="ae-grid ae-assembler-slots">
                      {group.machines.map((item, slot) => (
                        <TerminalSlot
                          key={slot}
                          disabled={!group.host}
                          item={item}
                          label={`分子装配室槽 ${slot + 1}`}
                          hover={() => {}}
                          press={() => changeGear(index, slot)}
                        />
                      ))}
                    </div>
                  </div>
                </section>
              ) : (
                group.host && (
                  <section className="ae-drive-row" key={index}>
                    <p>
                      接口 {index + 1} · {assemblyLanes(group)} 台分子装配室
                    </p>
                    <div className="ae-grid">
                      {group.patterns.map((recipe, slot) => {
                        const output = recipe?.outputs[0];
                        const tip =
                          output && recipe
                            ? [
                                `${resourceLabel(output)} ×${output.amount}`,
                                ...recipe.inputs.map(
                                  (item) => `${resourceLabel(item)} ×${item.amount}`,
                                ),
                                "点击重选 · 右键清除",
                              ].join("\n")
                            : "选择工作台配方";
                        return (
                          <button
                            className="inventory-slot ae-slot ae-pattern-slot"
                            key={slot}
                            title={tip}
                            aria-label={tip}
                            onClick={() =>
                              openPatternRecipeBrowser((chosen) => setPattern(index, slot, chosen))
                            }
                            onContextMenu={(event) => {
                              event.preventDefault();
                              if (recipe && window.confirm("清除这个合成样板？"))
                                setMessage(setPattern(index, slot, null) ?? "");
                            }}
                          >
                            {output ? <ResourceArt resource={output} iconPixelSize={36} /> : "+"}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )
              ),
            )}
          </div>
          {page === "gear" && (
            <>
              <div className="ae-bag-label">背包</div>
              <div className="ae-grid ae-bag-grid">
                {inventory.slots.map((item, index) => (
                  <TerminalSlot
                    item={item}
                    key={index}
                    label={`背包第${index + 1}格`}
                    backpack
                    hover={() => {}}
                    press={(right) => guest ? guest({ type: "bag", slot: index, right }) : setInventory(clickSlot(getInventory(), index, right))}
                  />
                ))}
              </div>
            </>
          )}
          {message && <p role="status">{message}</p>}
        </div>
      </section>
    </div>,
    document.body,
  );
}
