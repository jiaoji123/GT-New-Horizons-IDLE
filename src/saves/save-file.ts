const maxBytes = 64 * 1024 * 1024;

export async function saveFileBlob(data: unknown) {
  const json = new Blob([JSON.stringify(data)], { type: "application/json" });
  if (json.size > maxBytes) throw new Error("存档内容超过 64 MiB，无法导出");
  if (typeof CompressionStream === "undefined" || typeof DecompressionStream === "undefined")
    return { blob: json, extension: "" };
  const stream = json.stream().pipeThrough(new CompressionStream("gzip"));
  const blob = new Blob([await new Response(stream).arrayBuffer()], { type: "application/gzip" });
  return blob.size < json.size ? { blob, extension: ".gz" } : { blob: json, extension: "" };
}

export async function readSaveFile(file: File) {
  if (file.size > maxBytes) throw new Error("存档文件不能超过 64 MiB");
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (first !== 0x1f || second !== 0x8b) return file.text();
  if (typeof DecompressionStream === "undefined") throw new Error("当前浏览器不支持读取压缩存档");

  const reader = file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error("解压后的存档不能超过 64 MiB");
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  } finally {
    reader.releaseLock();
  }
}
