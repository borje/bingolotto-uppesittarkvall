/**
 * Build the text to paste into an LLM chat together with lott photos:
 * the prompt body (everything after the first "---" line) and the JSON Schema.
 * Owner is not included: the import applies the default owner to lotter without one.
 */
export function buildExtractionPrompt(promptFile: string, schema: unknown): string {
  const separator = /^---\s*$/m.exec(promptFile);
  const body = (separator ? promptFile.slice(separator.index + separator[0].length) : promptFile).trim();
  return `${body}\n\n## JSON Schema\n\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`\n`;
}
