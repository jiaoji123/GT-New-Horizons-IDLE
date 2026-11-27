import { craftedItemKey } from "../../items/fortune";
import { useReactFlow } from "@xyflow/react";
import type { BoardNode } from "../../factory/board/node-types";
import type { Wire } from "../../factory/wires/model";
import { craftFromStation } from "../station/station";
import { recordQuestCraft } from "../../quests/progress";
import { useContext, useEffect, useState } from "react";
import { LanGuestActions } from "../../lan/guest-actions";
import { createPortal } from "react-dom";
import { getInventory, setInventory } from "../../inventory/store";
import type { Recipe } from "../types";
import { craftedAmount, craftSuccessMessage, isWorkbench } from "./craft";
import { isTinkersCraft, TINKERS_ASSEMBLY } from "../tinkers/tinkers-stations";
import { assemblyTools } from "../tinkers/assembly";
import "./crafting.css";

/** The recipe card's "合成" key: one click consumes backpack materials and inserts the output. */
export function CraftButton({ recipe, station }: { recipe: Recipe; station?: string }) {
  const guest = useContext(LanGuestActions);
  const { getNodes, getEdges, setNodes } = useReactFlow<BoardNode, Wire>();
  const [quantity, setQuantity] = useState("1");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const tinkers = isTinkersCraft(recipe);
  if (!isWorkbench(recipe) && !tinkers) return null;
  if (recipe.machineType === TINKERS_ASSEMBLY &&
      assemblyTools.some((tool) => tool.id === recipe.outputs[0]?.id)) return null;
  return (
    <div className="craft-control">
      {[2, 3, 4, 5, 64].map((factor) => (
        <button key={factor} type="button" className="craft-button"
          title={`目标数量乘以 ${factor}`}
          onPointerDown={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            const current = Number(quantity);
            const next = (Number.isSafeInteger(current) && current > 0 ? current : 1) * factor;
            if (Number.isSafeInteger(next)) setQuantity(String(next));
          }}>×{factor}</button>
      ))}
      <input type="text" inputMode="numeric" className="craft-quantity" aria-label="目标产物数量"
        value={quantity} onChange={(event) => setQuantity(event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()} />
      <button
        type="button"
        className="craft-button"
        title={tinkers ? "需要背包里的匠魂工作站，产物放入背包" : station ? "使用背包和相连箱子的材料，产物放入背包" : "使用背包材料按目标数量合成，产物放入背包"}
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const target = /^\d+$/.test(quantity.trim()) ? Number(quantity) : 0;
          if (!Number.isSafeInteger(target) || target < 1) {
            setMessage("请输入正整数作为目标数量");
            return;
          }
          if (guest) {
            guest({ type: "craft", recipeId: recipe.id, target, station }, (accepted) => {
              if (accepted) setMessage(craftSuccessMessage(recipe, craftedAmount(recipe, target)));
            });
            return;
          }
          const nodes = station ? getNodes() : [];
          const result = craftFromStation(recipe, getInventory(), target, station, nodes, station ? getEdges() : []);
          setMessage(result.message);
          if (result.ok) {
            if (station) {
              const updates = new Map(result.nodes.flatMap((node, index) =>
                node.type === "chest" && node !== nodes[index] ? [[node.id, node.data.slots] as const] : []));
              setNodes((nodes) => nodes.map((node) => {
                const slots = updates.get(node.id);
                return node.type === "chest" && slots && slots !== node.data.slots
                  ? { ...node, data: { ...node.data, slots } } : node;
              }));
            }
            setInventory(result.inventory);
            const output = recipe.outputs[0];
            recordQuestCraft(craftedItemKey(output), craftedAmount(recipe, target));
          }
        }}
      >
          {tinkers ? recipe.machineType === TINKERS_ASSEMBLY ? "组装" : "加工" : "合成"}
      </button>
      {message &&
        createPortal(
          <div className="craft-notice" role="status">
            {message}
          </div>,
          document.body,
        )}
    </div>
  );
}
