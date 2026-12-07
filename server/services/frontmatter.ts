import matter from 'gray-matter';
import type { DiagnosticIssue, SkillFrontmatter } from '../../shared/types.js';

export interface ParsedSkillMd {
  frontmatter: SkillFrontmatter;
  body: string;
  hasFrontmatter: boolean;
  parseError?: string;
}

export function parseSkillMarkdown(rawContent: string): ParsedSkillMd {
  const trimmed = rawContent.trimStart();
  const startsWithFence = trimmed.startsWith('---\n') || trimmed.startsWith('---\r\n');

  if (!startsWithFence) {
    return {
      frontmatter: {},
      body: rawContent,
      hasFrontmatter: false,
    };
  }

  try {
    const parsed = matter(rawContent);
    const data =
      parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? (parsed.data as SkillFrontmatter)
        : {};
    return {
      frontmatter: data,
      body: parsed.content,
      hasFrontmatter: Object.keys(data).length > 0 || startsWithFence,
    };
  } catch (err) {
    return {
      frontmatter: {},
      body: rawContent,
      hasFrontmatter: true,
      parseError: err instanceof Error ? err.message : String(err),
    };
  }
}

export function validateFrontmatter(params: {
  parsed: ParsedSkillMd;
  folderName: string;
  skillKey: string;
  installId: string;
  sourceId: string;
}): DiagnosticIssue[] {
  const { parsed, folderName, skillKey, installId, sourceId } = params;
  const issues: DiagnosticIssue[] = [];

  if (parsed.parseError) {
    issues.push({
      code: 'invalid_frontmatter',
      severity: 'error',
      message: `YAML Frontmatter 解析失败：${parsed.parseError}`,
      skillKey,
      installId,
      sourceId,
    });
    return issues;
  }

  if (!parsed.hasFrontmatter) {
    issues.push({
      code: 'missing_frontmatter',
      severity: 'warning',
      message: 'SKILL.md 缺少 YAML Frontmatter（部分 Agent 如 Antigravity 可能会忽略此 Skill）',
      skillKey,
      installId,
      sourceId,
    });
    return issues;
  }

  const name = typeof parsed.frontmatter.name === 'string' ? parsed.frontmatter.name.trim() : '';
  const description =
    typeof parsed.frontmatter.description === 'string' ? parsed.frontmatter.description.trim() : '';

  if (!description) {
    issues.push({
      code: 'missing_description',
      severity: 'warning',
      message: 'Frontmatter 缺少 description 字段，Agent 无法按需触发此 Skill',
      skillKey,
      installId,
      sourceId,
    });
  }

  if (name && name !== folderName) {
    issues.push({
      code: 'name_mismatch',
      severity: 'warning',
      message: `Frontmatter name ("${name}") 与目录名 ("${folderName}") 不一致`,
      skillKey,
      installId,
      sourceId,
    });
  }

  return issues;
}
