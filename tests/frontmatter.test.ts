import { describe, expect, it } from 'vitest';
import { parseSkillMarkdown, validateFrontmatter } from '../server/services/frontmatter.js';

describe('frontmatter parser & validator', () => {
  it('parses valid YAML frontmatter and markdown body', () => {
    const raw = `---\nname: code-review\ndescription: Helps review pull requests carefully.\n---\n\n# Code Review\n\nBody text.`;
    const parsed = parseSkillMarkdown(raw);
    expect(parsed.hasFrontmatter).toBe(true);
    expect(parsed.parseError).toBeUndefined();
    expect(parsed.frontmatter.name).toBe('code-review');
    expect(parsed.frontmatter.description).toBe('Helps review pull requests carefully.');
    expect(parsed.body).toContain('# Code Review');

    const issues = validateFrontmatter({
      parsed,
      folderName: 'code-review',
      skillKey: 'code-review',
      installId: 'id-1',
      sourceId: 'claude-code',
    });
    expect(issues).toHaveLength(0);
  });

  it('flags missing frontmatter, missing description, and name mismatch', () => {
    const noFm = parseSkillMarkdown('# Plain markdown without frontmatter');
    expect(noFm.hasFrontmatter).toBe(false);
    const noFmIssues = validateFrontmatter({
      parsed: noFm,
      folderName: 'plain',
      skillKey: 'plain',
      installId: 'id-2',
      sourceId: 'claude-code',
    });
    expect(noFmIssues.map((i) => i.code)).toContain('missing_frontmatter');

    const mismatch = parseSkillMarkdown(`---\nname: other-name\n---\n\nHello`);
    const mismatchIssues = validateFrontmatter({
      parsed: mismatch,
      folderName: 'actual-folder',
      skillKey: 'other-name',
      installId: 'id-3',
      sourceId: 'claude-code',
    });
    expect(mismatchIssues.map((i) => i.code)).toEqual(
      expect.arrayContaining(['missing_description', 'name_mismatch'])
    );
  });

  it('handles broken YAML gracefully without throwing', () => {
    const broken = `---\nname: [unclosed\ndescription: test\n---\nBody`;
    const parsed = parseSkillMarkdown(broken);
    expect(parsed.parseError).toBeTruthy();
    const issues = validateFrontmatter({
      parsed,
      folderName: 'broken',
      skillKey: 'broken',
      installId: 'id-4',
      sourceId: 'claude-code',
    });
    expect(issues[0]?.code).toBe('invalid_frontmatter');
    expect(issues[0]?.severity).toBe('error');
  });
});
