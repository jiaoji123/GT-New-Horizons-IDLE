import dictionary from "./generated/pinyin.json";

const syllables: Readonly<Record<string, string>> = dictionary;

export function pinyinAliases(text: string): string[] {
  return (text.match(/\p{Script=Han}+/gu) ?? []).flatMap((word) => {
    const parts = Array.from(word, (letter) => syllables[letter] ?? letter);
    return [parts.join(""), parts.map((part) => part[0]).join("")];
  });
}

export function matchesPinyinSearch(text: string, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (text.toLowerCase().includes(normalized)) return true;
  const compact = normalized.replace(/\s+/g, "");
  return /^[a-z]+$/.test(compact) && pinyinAliases(text).some((alias) => alias.includes(compact));
}
