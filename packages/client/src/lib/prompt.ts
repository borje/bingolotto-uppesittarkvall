/**
 * Build the text to paste into an LLM chat together with lott photos:
 * the prompt body (everything after the first "---" line), an optional owner line, and the JSON Schema.
 */
export function buildExtractionPrompt(promptFile: string, schema: unknown, owner: string): string {
  const separator = /^---\s*$/m.exec(promptFile);
  const body = (separator ? promptFile.slice(separator.index + separator[0].length) : promptFile).trim();
  const name = owner.trim();
  const ownerLine = name ? `\n\nAll lotter in these photos belong to ${name}. Set "owner": "${name}" on every lott.` : '';
  return `${body}${ownerLine}\n\n## JSON Schema\n\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`\n`;
}
