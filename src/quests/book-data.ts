const pending = new Map<string, Promise<unknown>>();

export function readBook<T>(id: string): Promise<T> {
  let value = pending.get(id);
  if (!value) {
    value = fetch(`/questbook/${encodeURIComponent(id)}.json.gz`).then(async (response) => {
      if (!response.ok) throw new Error("任务数据读取失败");
      const bytes = await response.arrayBuffer();
      const signature = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 2));
      if (signature[0] !== 0x1f || signature[1] !== 0x8b)
        return JSON.parse(new TextDecoder().decode(bytes));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      return new Response(stream).json();
    }).catch((error) => {
      pending.delete(id);
      throw error;
    });
    pending.set(id, value);
    if (pending.size > 9) {
      const old = [...pending.keys()].find((key) => key !== "index");
      if (old) pending.delete(old);
    }
  }
  return value as Promise<T>;
}
