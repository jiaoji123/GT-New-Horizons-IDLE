import type { ProductionMeter } from "../overview/production-meter";
import type { FactoryLinkNode } from "../links/model";
import type { MachineNode } from "../machines/MachineCard";
import type { VeinNode } from "../resource-cards/veins/VeinCard";
import type { BufferNode } from "../wires/BufferCard";
import type { PlantNode } from "../agriculture/PlantCard";
import type { OilNode } from "../resource-cards/oil/OilCard";
import type { TankNode } from "../containers/fluids/FluidBufferCard";
import type { PowerBufferNode } from "../power/PowerBufferCard";
import type { WaterNode } from "../resource-cards/water/WaterCard";
import type { PackNode } from "../packs/PackCard";
import type { TrashNode } from "../containers/trash/TrashCard";
import type { LootNode } from "../containers/loot/loot-card";
import type { ChestNode } from "../containers/chests/ChestCard";
import type { AssemblerNode } from "../../ae/crafting/assembler";
import type { AENode } from "../../ae/storage/model";
import type { AnnotationFlowNode } from "./annotations/annotation-types";
import type { GroupNode } from "./groups/group-model";

/** Every board but the main one belongs to a pack card's sub-canvas. */
export interface BoardMembership {
  productionMeter?: ProductionMeter;
  board?: string;
  groupId?: string;
}

export type BoardNode = (
  | FactoryLinkNode
  | MachineNode
  | VeinNode
  | BufferNode
  | PlantNode
  | OilNode
  | TankNode
  | PowerBufferNode
  | WaterNode
  | PackNode
  | TrashNode
  | ChestNode
  | LootNode
  | AENode
  | AssemblerNode
  | AnnotationFlowNode
  | GroupNode
) &
  BoardMembership;
