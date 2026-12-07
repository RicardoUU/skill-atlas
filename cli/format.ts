import pc from 'picocolors';
import type { GroupStatus, SkillInstallation } from '../shared/types.js';

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1B\[[0-9;]*m/g;

export function stripAnsi(str: string): string {
  return str.replace(ANSI_RE, '');
}

/**
 * Rough display width accounting for East Asian wide characters so columns align nicely.
 */
export function displayWidth(str: string): number {
  const plain = stripAnsi(str);
  let width = 0;
  for (const ch of plain) {
    const code = ch.codePointAt(0) ?? 0;
    const isWide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe10 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x20000 && code <= 0x2fffd);
    width += isWide ? 2 : 1;
  }
  return width;
}

export function padEndDisplay(str: string, targetWidth: number): string {
  const diff = targetWidth - displayWidth(str);
  return diff > 0 ? str + ' '.repeat(diff) : str;
}

export function truncateDisplay(str: string, maxWidth: number): string {
  if (displayWidth(str) <= maxWidth) return str;
  let out = '';
  let w = 0;
  for (const ch of str) {
    const cw = displayWidth(ch);
    if (w + cw > maxWidth - 1) break;
    out += ch;
    w += cw;
  }
  return out + '…';
}

export function formatStatusBadge(status: GroupStatus): string {
  switch (status) {
    case 'conflict':
      return pc.red('conflict');
    case 'error':
      return pc.red('error');
    case 'duplicate':
      return pc.yellow('duplicate');
    case 'warning':
      return pc.yellow('warning');
    case 'healthy':
    default:
      return pc.green('healthy');
  }
}

export function formatInstallBadge(inst: SkillInstallation): string {
  const label =
    inst.sourceKind === 'hub'
      ? '~/.agents'
      : inst.sourceKind === 'builtin'
        ? `${inst.agentGroup}(builtin)`
        : inst.sourceKind === 'plugin'
          ? `${inst.agentGroup}(plugin)`
          : inst.agentGroup;

  if (inst.disabled) return pc.dim(`[off]${label}`);
  if (inst.brokenSymlink) return pc.red(`[broken]${label}`);
  if (inst.sourceKind === 'hub') return pc.magenta(`★${label}`);
  if (inst.isSymlink) return pc.cyan(`→${label}`);
  if (inst.readonly) return pc.dim(label);
  return pc.white(label);
}

export function renderTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) => {
    let max = displayWidth(h);
    for (const row of rows) {
      const w = displayWidth(row[i] ?? '');
      if (w > max) max = w;
    }
    return max;
  });

  const headerLine = headers.map((h, i) => pc.bold(padEndDisplay(h, widths[i]))).join('  ');
  const sepLine = widths.map((w) => pc.dim('─'.repeat(w))).join('  ');
  const bodyLines = rows.map((row) =>
    row.map((cell, i) => padEndDisplay(cell ?? '', widths[i])).join('  ')
  );

  return [headerLine, sepLine, ...bodyLines].join('\n');
}

export function printJson(data: unknown): void {
  process.stdout.write(JSON.stringify(data, null, 2) + '\n');
}

export function fail(message: string, code = 1): never {
  process.stderr.write(`${pc.red('Error:')} ${message}\n`);
  process.exit(code);
}
