import { describe, expect, it } from 'vitest';
import { buildExtractionPrompt } from './prompt';

const promptFile = `# Extraction prompt

Usage notes for the human.

---

You are reading photos of lotter.

Output only JSON matching the schema.`;

const schema = { title: 'Lotter', type: 'object' };

describe('buildExtractionPrompt', () => {
  it('keeps only the part after the --- line and appends the schema as a JSON block', () => {
    const text = buildExtractionPrompt(promptFile, schema);
    expect(text.startsWith('You are reading photos of lotter.')).toBe(true);
    expect(text).not.toContain('Usage notes');
    expect(text).toContain('## JSON Schema\n\n```json\n{\n  "title": "Lotter",\n  "type": "object"\n}\n```');
  });
});
