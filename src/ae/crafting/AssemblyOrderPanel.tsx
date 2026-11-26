import { useMemo, useState } from "react";
import { resourceLabel } from "../../items/types";
import { MAX_ORDER_QUANTITY, MAX_ORDERS } from "./assembler";
import type { AssemblyOffer } from "./assembly-orders";
import { planAssemblyChain } from "./assembly-plan";
import { aeItemKey, type AEState } from "../storage/model";

const offerKey = (offer: AssemblyOffer) => `${offer.target}:${offer.group}:${offer.slot}`;

export function AssemblyOrderPanel({
  offers,
  network,
  state,
  close,
  submit,
  pending,
  submissionError,
}: {
  offers: AssemblyOffer[];
  network: AssemblyOffer[];
  state: AEState;
  close: () => void;
  pending: boolean;
  submissionError: string;
  submit: (offer: AssemblyOffer, quantity: number, signature: string) => boolean;
}) {
  const [quantity, setQuantity] = useState("1");
  const [selection, setSelection] = useState("");
  const [message, setMessage] = useState("");
  const count = Number(quantity);
  const valid = Number.isSafeInteger(count) && count >= 1 && count <= MAX_ORDER_QUANTITY;
  const { offer, plan } = useMemo(() => {
    const selected = offers.find((value) => offerKey(value) === selection);
    const unique = new Set<string>();
    const candidates = selected
      ? [selected]
      : offers.filter((value) => {
          if (unique.has(value.recipe.id)) return false;
          unique.add(value.recipe.id);
          return true;
        });
    let fallback: ReturnType<typeof planAssemblyChain> | undefined;
    let best:
      | { offer: AssemblyOffer; plan: Extract<ReturnType<typeof planAssemblyChain>, { ok: true }> }
      | undefined;
    if (valid)
      for (const candidate of candidates) {
        const result = planAssemblyChain(candidate, count, state.items, network);
        if (result.ok) {
          if (!best || result.steps.length < best.plan.steps.length)
            best = { offer: candidate, plan: result };
          if (result.steps.length === 1) break;
        }
        fallback ??= result;
      }
    return best ?? { offer: candidates[0], plan: fallback };
  }, [offers, network, selection, valid, count, state.items]);
  const output = offer?.recipe.outputs[0];
  return (
    <div
      className="ae-order-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section className="ae-window ae-order" role="dialog" aria-label="自动合成下单">
        <header>
          <strong>{output ? resourceLabel(output) : "自动合成"}</strong>
          <button onClick={close}>返回</button>
        </header>
        {offers.length > 1 && (
          <label>
            样板
            <select value={selection} onChange={(event) => setSelection(event.target.value)}>
              <option value="">自动选择步骤最少的路线</option>
              {offers.map((value, i) => (
                <option key={offerKey(value)} value={offerKey(value)}>
                  {i + 1}. {value.recipe.inputs.map(resourceLabel).join("、")}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          目标数量{" "}
          <input
            type="number"
            min={1}
            max={MAX_ORDER_QUANTITY}
            step={1}
            value={quantity}
            onChange={(event) => {
              setQuantity(event.target.value);
              setMessage("");
            }}
          />
        </label>
        {plan?.ok && (
          <>
            <p>按以下步骤合成，括号内为批次数。</p>
            <ol className="ae-assembly-steps">
              {plan.steps.map((step, index) => (
                <li
                  key={index}
                  title={step.inputs
                    .map((item) => `${resourceLabel(item.resource)} ×${item.count}`)
                    .join("\n")}
                >
                  {resourceLabel(step.output.resource)} ×{step.output.count}（{step.total} 批）
                </li>
              ))}
            </ol>
            <table>
              <thead>
                <tr>
                  <th>从核心预留</th>
                  <th>库存</th>
                  <th>预留</th>
                </tr>
              </thead>
              <tbody>
                {plan.reserved.map((item) => (
                  <tr key={aeItemKey(item)}>
                    <td>{resourceLabel(item.resource)}</td>
                    <td>
                      {state.items.find((stock) => aeItemKey(stock) === aeItemKey(item))?.count ??
                        0}
                    </td>
                    <td>{item.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {plan && !plan.ok && output && (
          <>
            <p>目标配方材料</p>
            <table>
              <thead>
                <tr>
                  <th>材料</th>
                  <th>库存</th>
                  <th>消耗／借用</th>
                  <th>还需</th>
                </tr>
              </thead>
              <tbody>
                {plan.lines.map((line, index) => (
                  <tr key={index} data-missing={line.missing > 0 || undefined}>
                    <td title={line.item.alternatives?.map(resourceLabel).join("、")}>
                      {resourceLabel(line.item)}
                      {line.catalyst ? "（借用）" : ""}
                    </td>
                    <td>{line.stock}</td>
                    <td>{line.need}</td>
                    <td>{line.missing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {plan.shortages.map(({ item, count, reason, path }, index) => (
              <p key={index}>
                {path.map(resourceLabel).join(" → ")}：{resourceLabel(item)} 缺 {count} 个。
                {reason === "cycle" ? "样板形成循环。" : "没有已连接且可用的补料样板。"}
              </p>
            ))}
            {plan.limited && <p>搜索达到上限，请减少下单数量或简化样板路径。</p>}
          </>
        )}
        <p role="status">
          {submissionError || message ||
            (!offer
              ? "可用样板已移除"
              : !state.enabled
                ? "请先开启AE核心"
                : (state.orders?.length ?? 0) >= MAX_ORDERS
                  ? "订单队列已满"
                  : "")}
        </p>
        <button
          disabled={pending || !plan?.ok || !state.enabled || (state.orders?.length ?? 0) >= MAX_ORDERS}
          onClick={() => {
            if (offer && plan?.ok && !submit(offer, count, plan.signature))
              setMessage("库存或样板已变化，请重新核对");
          }}
        >
          {pending ? "等待房主确认…" : "下单"}
        </button>
      </section>
    </div>
  );
}
