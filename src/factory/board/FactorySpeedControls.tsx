import { readSaveState } from "../../saves/store";
import { FACTORY_SPEEDS, type FactorySpeed } from "../wires/simulation-speed";
import { setFactorySpeed, useFactorySpeed } from "./factory-speed";
import "./factory-speed.css";

export function FactorySpeedControls() {
  const save = readSaveState();
  const { target, all, actual } = useFactorySpeed(save, save.factoryId);
  return <fieldset className="factory-speed-controls">
    <legend>工厂模拟倍率</legend>
    {save.factoryId && <label>当前工厂
      <select value={target} onChange={(event) => setFactorySpeed(save, save.factoryId, Number(event.target.value) as FactorySpeed)}>
        {FACTORY_SPEEDS.map((rate) => <option key={rate} value={rate}>×{rate}</option>)}
      </select>
    </label>}
    <label>全部工厂
      <select value={all} onChange={(event) => setFactorySpeed(save, null, Number(event.target.value) as FactorySpeed)}>
        {FACTORY_SPEEDS.map((rate) => <option key={rate} value={rate}>×{rate}</option>)}
      </select>
    </label>
    <div className="factory-speed-actions">
      <button type="button" onClick={() => setFactorySpeed(save, null, all)}>统一应用</button>
      <button type="button" onClick={() => setFactorySpeed(save, null, 1)}>全部恢复 ×1</button>
    </div>
    {target > 1 && <small>当前工厂实际倍率 {actual === undefined ? "采样中…" : `×${actual.toFixed(1)}`}</small>}
  </fieldset>;
}
