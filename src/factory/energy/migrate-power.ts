import type { BoardSave } from "../board/persistence";
import { isMachineRecipeState, machinePorts, machineSlotKey } from "../machines/machine-recipes";
import { portId } from "../wires/model";
import {
  defaultPowerDevice,
  fuelDefinition,
  generatorFuelHandle,
  generatorReturnHandle,
  powerDeviceKind,
} from "./power-devices";
// Existing generator recipe cards retain their physical fuel and returned containers when gaining a real adapter.
export function migratePowerDevices(board: BoardSave): BoardSave | null {
  let edges = board.edges,
    changed = false;
  const nodes = board.nodes.map((node) => {
    if (
      node.type !== "machine" ||
      powerDeviceKind(node.data.machineItemId) !== "generator" ||
      node.data.powerDevice ||
      !node.data.machineRecipe
    )
      return node;
    const old = node.data.machineRecipe;
    if (!isMachineRecipeState(old) || old.processing || node.data.energy || node.data.furnace)
      return null;
    const inputs = machinePorts(old.recipe.inputs),
      outputs = machinePorts(old.recipe.outputs);
    const fuel = inputs.length === 1 ? fuelDefinition(inputs[0].id) : undefined;
    if (!fuel || outputs.length !== 1 || outputs[0].id !== fuel.outputId) return null;
    const inputKey = machineSlotKey(inputs[0]),
      outputKey = machineSlotKey(outputs[0]);
    const state = {
      ...defaultPowerDevice(node.data.machineItemId!),
      fuelId: fuel.inputId,
      fuelCount: old.inputs[inputKey] ?? 0,
      emptyCount: old.outputs[outputKey] ?? 0,
    };
    edges = edges?.map((edge) => {
      let next = edge;
      if (edge.source === node.id && edge.sourceHandle === portId("output", outputKey))
        next = {
          ...next,
          sourceHandle: portId("output", generatorReturnHandle),
          data: { ...next.data!, sourceRecipe: `generator-return:${node.id}:${state.fuelId}` },
        };
      if (edge.target === node.id && edge.targetHandle === portId("input", inputKey))
        next = {
          ...next,
          targetHandle: portId("input", generatorFuelHandle),
          data: { ...next.data!, targetRecipe: `generator-fuel:${node.id}:${state.fuelId}` },
        };
      return next;
    });
    const { machineRecipe, ...data } = node.data;
    changed = true;
    return { ...node, data: { ...data, powerDevice: state } };
  });
  if (nodes.some((node) => node === null)) return null;
  return changed ? { ...board, nodes: nodes as BoardSave["nodes"], edges } : board;
}
