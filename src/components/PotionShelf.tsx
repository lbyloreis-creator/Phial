import React from 'react';
import { Trash2 } from 'lucide-react';
import type { SavedPotion } from '../lib/potions';

interface PotionShelfProps {
  potions: SavedPotion[];
  onSelect: (potion: SavedPotion) => void;
  onClear: () => void;
}

function formatCompletedDate(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const PotionShelf: React.FC<PotionShelfProps> = ({
  potions,
  onSelect,
  onClear,
}) => {
  const totalMinutes = potions.reduce((sum, p) => sum + p.durationMinutes, 0);

  return (
    <section className="w-full max-w-4xl mx-auto px-6 py-8">
      <div className="flex items-end justify-between gap-4 pb-5 border-b border-white/[0.07]">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Collected Orbs
          </h2>
          <p className="mt-1 text-sm text-zinc-400 tabular-nums">
            {potions.length} {potions.length === 1 ? 'session' : 'sessions'}
            <span className="mx-2 text-zinc-600">·</span>
            {totalMinutes} {totalMinutes === 1 ? 'min' : 'mins'} focused
          </p>
        </div>

        {potions.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear shelf</span>
          </button>
        )}
      </div>

      {potions.length === 0 ? (
        <div className="py-20 text-center">
          <div
            className="w-16 h-16 mx-auto rounded-full border border-white/10"
            style={{
              background:
                'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.14), rgba(24,24,28,0.9) 55%, rgba(10,10,12,1) 100%)',
              boxShadow: 'inset 0 0 18px rgba(255,255,255,0.04)',
            }}
          />
          <p className="mt-5 text-[15px] text-zinc-300">No filled orbs yet</p>
          <p className="mt-1 text-sm text-zinc-500">
            Finish a focus session or mix a preview pour to add one here.
          </p>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-6 gap-y-8">
          {potions.map((item) => {
            const p = item.palette;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item)}
                className="group flex flex-col items-center text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91] rounded-2xl p-3 -m-3 hover:bg-white/[0.03] transition-colors"
              >
                {/* Luminous glass marble preview */}
                <div
                  className="relative w-20 h-20 rounded-full transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
                  style={{
                    background: `radial-gradient(circle at 32% 28%, ${p.shimmer} 0%, ${p.bright} 28%, ${p.mid} 62%, ${p.deep} 100%)`,
                    boxShadow: `0 12px 28px ${p.glow}, inset 0 -10px 18px ${p.deep}, inset 0 2px 6px rgba(255,255,255,0.45)`,
                    border: '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  {/* Internal swirl highlight */}
                  <div
                    className="absolute inset-2 rounded-full opacity-60"
                    style={{
                      background: `radial-gradient(ellipse at 65% 65%, ${p.shimmer}, transparent 58%)`,
                    }}
                  />
                  {/* Curved studio specular reflection */}
                  <div
                    className="absolute top-[16%] left-[18%] w-[34%] h-[16%] rounded-full -rotate-[35deg]"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.08) 100%)',
                    }}
                  />
                  <div className="absolute top-[42%] left-[16%] w-[8%] h-[8%] rounded-full bg-white/70" />
                </div>

                <span className="mt-3.5 text-sm font-medium text-zinc-100 truncate max-w-full">
                  {p.name}
                </span>
                <span className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                  {item.durationMinutes}m
                  <span className="mx-1.5 text-zinc-700">·</span>
                  {formatCompletedDate(item.completedAt)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
