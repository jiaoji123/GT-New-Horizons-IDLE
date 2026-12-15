export function constructionGlanceCount(copies = 1): string {
  return copies > 1 ? `待搭建 ×${copies}` : "待搭建";
}
