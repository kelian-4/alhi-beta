export function cleanLabel(value) {
  return String(value ?? "")
    .replace(/_/g, " ")
    .replace(/(?<=\S)-(?=\S)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function filiereLabel(value) {
  const m = String(value ?? "").match(/^(.*?)[_\s-]+([12])$/);
  if (!m) return cleanLabel(value);
  return `${cleanLabel(m[1])} · ${m[2] === "1" ? "1ère" : "2ème"} année`;
}

export function filiereLabelEn(value) {
  const m = String(value ?? "").match(/^(.*?)[_\s-]+([12])$/);
  if (!m) return cleanLabel(value);
  return `${cleanLabel(m[1])} · ${m[2] === "1" ? "1st" : "2nd"} year`;
}
