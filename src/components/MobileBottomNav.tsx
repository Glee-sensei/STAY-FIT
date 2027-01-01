import {
  Activity,
  Dumbbell,
  Footprints,
  LayoutGrid,
  MoreHorizontal,
} from 'lucide-react';

export default function MobileBottomNav({
  page,
  onNavigate,
  onOpenMore,
}: {
  page: string;
  onNavigate: (nextPage: string) => void;
  onOpenMore: () => void;
}) {
  const secondaryPages = ['progress', 'leaderboard', 'wellness', 'reports', 'profile'];
  const isMoreActive = secondaryPages.includes(page);

  const tabs: Array<{
    id: string;
    label: string;
    Icon: typeof Activity;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'overview',
      label: 'Home',
      Icon: Activity,
      active: page === 'overview',
      onClick: () => onNavigate('overview'),
    },
    {
      id: 'programmes',
      label: 'Plans',
      Icon: LayoutGrid,
      active: page === 'programmes',
      onClick: () => onNavigate('programmes'),
    },
    {
      id: 'training',
      label: 'Train',
      Icon: Dumbbell,
      active: page === 'training',
      onClick: () => onNavigate('training'),
    },
    {
      id: 'challenges',
      label: 'Steps',
      Icon: Footprints,
      active: page === 'challenges',
      onClick: () => onNavigate('challenges'),
    },
    {
      id: 'more',
      label: 'More',
      Icon: MoreHorizontal,
      active: isMoreActive,
      onClick: onOpenMore,
    },
  ];

  return (
    <nav className="mobile-bottom-nav" aria-label="Primary mobile navigation">
      {tabs.map(({ id, label, Icon, active, onClick }) => (
        <button
          key={id}
          type="button"
          className={active ? 'mbn-item active' : 'mbn-item'}
          aria-current={active ? 'page' : undefined}
          onClick={onClick}
        >
          <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
