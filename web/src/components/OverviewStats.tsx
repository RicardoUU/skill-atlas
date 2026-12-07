import type { ScanStats } from '@shared/types';
import { AlertTriangle, CheckCircle2, Layers, Link2 } from 'lucide-react';

interface OverviewStatsProps {
  stats: ScanStats;
  onJumpDiagnostics: () => void;
}

export function OverviewStats({ stats, onJumpDiagnostics }: OverviewStatsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div
        className="rounded-xl p-5"
        style={{ backgroundColor: 'var(--color-surface-card)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-medium" style={{ color: 'var(--color-muted)' }}>
            唯一 Skill 总数
          </span>
          <Layers size={15} style={{ color: 'var(--color-muted)' }} />
        </div>
        <div className="font-display mt-2 text-[38px] leading-none">
          {stats.uniqueSkillCount}
        </div>
        <div className="mt-2 text-[12px]" style={{ color: 'var(--color-muted)' }}>
          跨所有已启用目录聚合
        </div>
      </div>

      <div
        className="rounded-xl p-5"
        style={{ backgroundColor: 'var(--color-surface-card)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-medium" style={{ color: 'var(--color-muted)' }}>
            活跃安装实例
          </span>
          <CheckCircle2 size={15} style={{ color: 'var(--color-success)' }} />
        </div>
        <div className="font-display mt-2 text-[38px] leading-none">
          {stats.activeInstallations}
        </div>
        <div className="mt-2 text-[12px]" style={{ color: 'var(--color-muted)' }}>
          {stats.disabledInstallations > 0
            ? `另有 ${stats.disabledInstallations} 个已停用备份`
            : '全部处于启用状态'}
        </div>
      </div>

      <div
        className="rounded-xl p-5"
        style={{ backgroundColor: 'var(--color-surface-card)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-medium" style={{ color: 'var(--color-muted)' }}>
            软链接共享
          </span>
          <Link2 size={15} style={{ color: 'var(--color-accent-teal)' }} />
        </div>
        <div className="font-display mt-2 text-[38px] leading-none">
          {stats.symlinkCount}
        </div>
        <div className="mt-2 text-[12px]" style={{ color: 'var(--color-muted)' }}>
          统一源分发，零版本漂移
        </div>
      </div>

      <button
        type="button"
        onClick={onJumpDiagnostics}
        className="rounded-xl p-5 text-left transition-opacity hover:opacity-95"
        style={{
          backgroundColor:
            stats.issueCount > 0 ? 'var(--color-surface-dark)' : 'var(--color-surface-card)',
          color: stats.issueCount > 0 ? 'var(--color-on-dark)' : 'var(--color-ink)',
        }}
      >
        <div className="flex items-center justify-between">
          <span
            className="text-[12.5px] font-medium"
            style={{
              color: stats.issueCount > 0 ? 'var(--color-on-dark-soft)' : 'var(--color-muted)',
            }}
          >
            待处理诊断项
          </span>
          <AlertTriangle
            size={15}
            style={{
              color: stats.issueCount > 0 ? 'var(--color-primary)' : 'var(--color-success)',
            }}
          />
        </div>
        <div
          className="font-display mt-2 text-[38px] leading-none"
          style={{
            color: stats.issueCount > 0 ? 'var(--color-on-dark)' : 'var(--color-ink)',
          }}
        >
          {stats.issueCount}
        </div>
        <div
          className="mt-2 text-[12px]"
          style={{
            color: stats.issueCount > 0 ? 'var(--color-on-dark-soft)' : 'var(--color-muted)',
          }}
        >
          {stats.conflictGroupCount} 冲突 · {stats.duplicateGroupCount} 重复副本 → 查看
        </div>
      </button>
    </div>
  );
}
