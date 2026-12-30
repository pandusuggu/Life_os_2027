import React, { useMemo, useState } from 'react';
import { HeatmapDay } from '../types';

const INTENSITY_CLASSES = [
  'bg-slate-200/80 dark:bg-slate-800/90 border-slate-300/40 dark:border-slate-700/40',
  'bg-emerald-900/40 dark:bg-emerald-950 border-emerald-700/40',
  'bg-emerald-400/70 dark:bg-emerald-800/80 border-emerald-500/40',
  'bg-emerald-500 dark:bg-emerald-600 border-emerald-400/50',
  'bg-emerald-600 dark:bg-emerald-400 border-emerald-300/60',
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

interface HeatmapGridProps {
  days: HeatmapDay[];
  onDayClick?: (day: HeatmapDay) => void;
}

export const HeatmapGrid: React.FC<HeatmapGridProps> = ({ days, onDayClick }) => {
  const [hovered, setHovered] = useState<{ day: HeatmapDay; x: number; y: number } | null>(null);

  const { weeks, monthLabels } = useMemo(() => {
    if (!days.length) return { weeks: [], monthLabels: [] };
    const cols: (HeatmapDay | null)[][] = [];
    const firstWeekday = days[0].weekday; // 0=Mon..6=Sun
    let currentCol: (HeatmapDay | null)[] = Array(firstWeekday).fill(null);

    const labels: { weekIndex: number; label: string }[] = [];
    let lastMonth = -1;

    days.forEach((d) => {
      if (currentCol.length === 0 && d.month !== lastMonth) {
        labels.push({ weekIndex: cols.length, label: MONTHS[d.month - 1] });
        lastMonth = d.month;
      } else if (d.month !== lastMonth && currentCol.length < 4 && !labels.some((l) => l.label === MONTHS[d.month - 1])) {
        labels.push({ weekIndex: cols.length, label: MONTHS[d.month - 1] });
        lastMonth = d.month;
      }
      currentCol.push(d);
      if (currentCol.length === 7) {
        cols.push(currentCol);
        currentCol = [];
      }
    });
    if (currentCol.length > 0) {
      while (currentCol.length < 7) currentCol.push(null);
      cols.push(currentCol);
    }
    return { weeks: cols, monthLabels: labels };
  }, [days]);

  return (
    <div className="relative overflow-x-auto pb-2">
      <div className="inline-block min-w-max">
        {/* Month labels */}
        <div className="flex pl-9 mb-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {weeks.map((_, wi) => {
            const lbl = monthLabels.find((m) => m.weekIndex === wi);
            return (
              <div key={wi} className="w-[15px] mr-[3px] shrink-0">
                {lbl ? lbl.label : ''}
              </div>
            );
          })}
        </div>

        <div className="flex">
          {/* Day-of-week labels */}
          <div className="flex flex-col justify-between pr-2 text-[10px] text-slate-500 dark:text-slate-400 w-9 shrink-0">
            {DAYS.map((d, i) => (
              <div key={i} className="h-[15px] leading-[15px]">
                {d}
              </div>
            ))}
          </div>

          {/* Weekly columns */}
          <div className="flex gap-[3px]">
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {week.map((day, di) =>
                  day ? (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => onDayClick?.(day)}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setHovered({ day, x: rect.left + rect.width / 2, y: rect.top });
                      }}
                      onMouseLeave={() => setHovered(null)}
                      className={`h-[15px] w-[15px] rounded-[3px] border transition-transform hover:scale-125 hover:z-10 ${
                        INTENSITY_CLASSES[day.intensity] || INTENSITY_CLASSES[0]
                      }`}
                      aria-label={`${day.date}: ${day.completion_pct}%`}
                    />
                  ) : (
                    <div key={`empty-${wi}-${di}`} className="h-[15px] w-[15px]" />
                  )
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span>0%</span>
          {INTENSITY_CLASSES.map((cls, idx) => (
            <span key={idx} className={`inline-block h-3 w-3 rounded-[2px] border ${cls}`} />
          ))}
          <span>100%</span>
        </div>
      </div>

      {/* Tooltip */}
      {hovered && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full -mt-2 rounded-lg border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-slate-100 shadow-xl backdrop-blur"
          style={{ left: Math.max(120, Math.min(window.innerWidth - 120, hovered.x)), top: hovered.y }}
        >
          <p className="font-semibold text-emerald-400">{hovered.day.date}</p>
          <div className="mt-1 space-y-0.5 text-[11px] text-slate-300">
            <p>Completion: <span className="font-medium text-white">{hovered.day.completion_pct}%</span></p>
            <p>XP earned: <span className="font-medium text-violet-300">{hovered.day.xp_earned} XP</span></p>
            <p>Tasks: <span className="font-medium text-white">{hovered.day.completed_tasks}/{hovered.day.total_tasks}</span></p>
            <p>Study sessions: <span className="font-medium text-blue-300">{hovered.day.study_sessions_completed}</span></p>
            <p>Study hours: <span className="font-medium text-blue-300">{hovered.day.study_hours} h</span></p>
          </div>
        </div>
      )}
    </div>
  );
};
