type LeadLink = { text: string; href: string };

export function leadTextParts(value: string) {
  const parts: (string | LeadLink)[] = [];
  let offset = 0;
  for (const match of value.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi)) {
    const start = match.index!;
    const text = match[0].replace(/[.,;:!?…\]}»”]+$/u, "");
    const label = text.endsWith(")") && !text.includes("(") ? text.replace(/\)+$/, "") : text;
    let url: URL;
    try {
      url = new URL(/^www\./i.test(label) ? `https://${label}` : label);
    } catch {
      continue;
    }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) continue;
    if (offset < start) parts.push(value.slice(offset, start));
    parts.push({ text: label, href: url.href });
    offset = start + label.length;
  }
  if (offset < value.length) parts.push(value.slice(offset));
  return parts;
}
