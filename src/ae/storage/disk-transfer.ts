import type { Inventory } from "../../inventory/model";
import { aeDrives, aeStorage, emptyDrive, isStorageCell, ME_DRIVE_ID, type AEState } from "./model";

export function transferDisk(previous: AEState, bag: Inventory, rowIndex: number, cellIndex: number | null, fromBag?: number) {
  if (fromBag !== undefined && (!Number.isInteger(fromBag) || fromBag < 0 || fromBag >= bag.slots.length || bag.held)) return;
  const held = fromBag === undefined ? bag.held : bag.slots[fromBag];
  const rows = aeDrives(previous).slice();
  const row = rows[rowIndex];
  if (!row || (cellIndex !== null && (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= row.cells.length))) return;
  const old = cellIndex === null ? row.drive : row.cells[cellIndex];
  if ((fromBag !== undefined && (!held || old)) || (!held && !old)) return;
  if (held && old && held.count > 1) {
    return "请先取出原物品，或只拿起1个物品进行替换";
  }
  const installed = held ? { ...held, count: 1 } : null;
  if (cellIndex === null) {
    if (old && row.cells.some(Boolean)) {
      return "请先取出驱动器里的所有存储元件";
    }
    if (held && held.resource.id !== ME_DRIVE_ID) {
      return "此槽只接受ME驱动器";
    }
    rows[rowIndex] = { ...row, drive: installed };
  } else {
    if (held && (!row.drive || !isStorageCell(held))) {
      return row.drive ? "此槽只接受ME存储元件" : "请先安装ME驱动器";
    }
    const cells = row.cells.slice();
    cells[cellIndex] = installed;
    rows[rowIndex] = { ...row, cells };
  }
  const last = rows[rows.length - 1];
  if (last.drive && last.cells.every(Boolean)) rows.push(emptyDrive());
  const next = { ...previous, components: [], drives: rows };
  if (old && aeStorage(next).overflow > aeStorage(previous).overflow) {
    return "剩余元件无法容纳现有库存，请先取出部分物品";
  }
  const rest = held && held.count > 1 ? { ...held, count: held.count - 1 } : null;
  if (fromBag !== undefined) {
    const slots = bag.slots.slice();
    slots[fromBag] = rest;
    return { ae: next, inventory: { ...bag, slots } };
  }
  return { ae: next, inventory: { ...bag, held: old ?? rest } };
}
