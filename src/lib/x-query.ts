/** A leading @ identifies an X handle, including an all-numeric handle. Mirrors shared/x-suggestion-query. */
export function xSuggestionQuery(input: string): string {
  const value = input.trim();
  if (/^(?:(?:seat|cloak\s+id)\s+)?\d+$/i.test(value)) return "";
  const query = value.replace(/^@/, "").trim();
  return /^[\p{L}\p{M}\p{N}\p{Zs}_'’.&"-]{2,50}$/u.test(query) ? query : "";
}
