import { FRANCHISE_MAP } from '../data/iplData';
import { TeamCode } from '../types/auction';

interface FranchiseBadgeProps {
  teamCode: TeamCode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function FranchiseBadge({ teamCode, size = 'md', className = '' }: FranchiseBadgeProps) {
  const franchise = FRANCHISE_MAP[teamCode];
  if (!franchise) return null;

  const sizeClasses = {
    xs: 'w-5 h-5 text-[10px]',
    sm: 'w-7 h-7 text-xs',
    md: 'w-9 h-9 text-sm',
    lg: 'w-12 h-12 text-lg',
  }[size];

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-display font-bold tracking-wide text-white shrink-0 shadow-sm ring-1 ring-white/20 ${sizeClasses} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${franchise.primaryColor} 0%, ${franchise.badgeBg} 100%)`,
      }}
      title={franchise.name}
    >
      {franchise.letter}
    </span>
  );
}
