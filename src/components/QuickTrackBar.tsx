import { useState } from 'react';
import {
  Check,
  Droplets,
  Dumbbell,
  Footprints,
  Plus,
  Timer,
  TrendingUp,
} from 'lucide-react';

export default function QuickTrackBar({
  onAddWater,
  onAddSteps,
  onOpenTimer,
  onQuickLog,
}: {
  onAddWater: () => void;
  onAddSteps: (amount: number) => void;
  onOpenTimer: () => void;
  onQuickLog: (kind: string, label: string, value: string) => Promise<void>;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [kind, setKind] = useState<'weight' | 'measurement' | 'strength'>('weight');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleQuickSave(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setSaving(true);
    try {
      const label =
        kind === 'weight'
          ? 'Weight'
          : kind === 'measurement'
            ? 'Waist'
            : 'Push-ups';
      await onQuickLog(kind, label, value.trim());
      setValue('');
      setDrawerOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="quick-track-strip" aria-label="Quick mobile tracking">
      <div className="quick-track-row">
        <button type="button" className="qt-chip" onClick={onAddWater}>
          <Droplets size={15} />
          <span>+250 ml</span>
        </button>
        <button type="button" className="qt-chip" onClick={() => onAddSteps(500)}>
          <Footprints size={15} />
          <span>+500 steps</span>
        </button>
        <button type="button" className="qt-chip accent" onClick={onOpenTimer}>
          <Timer size={15} />
          <span>Focus timer</span>
        </button>
        <button
          type="button"
          className={drawerOpen ? 'qt-chip active' : 'qt-chip'}
          onClick={() => setDrawerOpen(o => !o)}
        >
          <Plus size={15} />
          <span>Quick log</span>
        </button>
      </div>

      {drawerOpen && (
        <form className="qt-drawer" onSubmit={e => void handleQuickSave(e)}>
          <div className="qt-type-pills">
            <button
              type="button"
              className={kind === 'weight' ? 'filter-pill active' : 'filter-pill'}
              onClick={() => setKind('weight')}
            >
              <TrendingUp size={12} /> Weight
            </button>
            <button
              type="button"
              className={kind === 'measurement' ? 'filter-pill active' : 'filter-pill'}
              onClick={() => setKind('measurement')}
            >
              Waist
            </button>
            <button
              type="button"
              className={kind === 'strength' ? 'filter-pill active' : 'filter-pill'}
              onClick={() => setKind('strength')}
            >
              <Dumbbell size={12} /> Push-ups
            </button>
          </div>
          <div className="qt-input-row">
            <input
              type="text"
              placeholder={
                kind === 'weight'
                  ? 'e.g. 72 kg'
                  : kind === 'measurement'
                    ? 'e.g. 81 cm'
                    : 'e.g. 20 reps'
              }
              value={value}
              onChange={e => setValue(e.target.value)}
              maxLength={40}
              required
            />
            <button type="submit" className="primary compact" disabled={saving}>
              <Check size={14} /> {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
