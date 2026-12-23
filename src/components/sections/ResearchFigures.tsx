'use client';

import { useState } from 'react';
import HoverModel from '@/components/three/HoverModel';

const SCALE = 0.2; // right edge of the axis

const rows = [
  {
    id: 'random', name: 'Random', from: 0.12, to: 0.17, color: 'var(--gold)',
    note: 'Post-hoc control. Picking features at random gained 0.12 to 0.17 over SHAP.',
  },
  {
    id: 'attack', name: 'Attack-searched', from: 0.1, to: 0.16, color: 'var(--ink)',
    note: 'Gained 0.10 to 0.16 over SHAP in 15 of 15 runs (Holm-adjusted p < 0.01).',
  },
  {
    id: 'shap', name: 'SHAP-ranked', from: 0, to: 0, color: 'var(--ink)',
    note: 'The baseline. The other two strategies are measured against it.',
  },
];

const RESTING_NOTE = 'Bars span the lowest to highest gain. 15 runs: 5 split seeds by 3 training seeds.';

export default function ResearchFigures() {
  const [active, setActive] = useState<string | null>(null);
  const note = rows.find((r) => r.id === active)?.note ?? RESTING_NOTE;

  return (
    <>
      <style>{`
        .rf-grid {
          --rf-label: 104px;
          display: grid;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          overflow: hidden;
          background: var(--bg);
          margin-bottom: var(--space-5);
        }
        .rf-cell { display: flex; flex-direction: column; min-width: 0; padding: var(--space-5); }
        .rf-cell + .rf-cell { border-top: 1px solid var(--border); }
        .rf-model { flex: 1; min-height: 260px; margin: 0 calc(var(--space-5) * -1); touch-action: pan-y; }
        .rf-title { font-family: var(--font-body); font-weight: 500; font-size: 0.9375rem; line-height: 1.4; color: var(--text-primary); }
        .rf-note { font-family: var(--font-body); font-weight: 400; font-size: 0.8125rem; line-height: 1.6; color: var(--text-secondary); }
        .rf-foot { min-height: 3.2em; margin-top: var(--space-3); }
        .rf-chart { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: var(--space-5) 0; }
        .rf-row {
          display: grid; grid-template-columns: var(--rf-label) 1fr; align-items: center; width: 100%; height: 56px;
          background: none; border: none; text-align: left; cursor: default; transition: opacity 0.25s;
        }
        .rf-row:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; border-radius: var(--radius-sm); }
        .rf-chart[data-active] .rf-row:not([data-on]) { opacity: 0.35; }
        .rf-track { position: relative; height: 100%; border-left: 1px solid var(--border-strong); }
        .rf-bar { position: absolute; top: 50%; height: 20px; margin-top: -10px; border-radius: 2px; transition: transform 0.35s var(--ease-entrance); }
        .rf-row[data-on] .rf-bar { transform: scaleY(1.35); }
        .rf-value { position: absolute; top: 50%; transform: translateY(-50%); white-space: nowrap; font-family: var(--font-mono); font-size: 11px; color: var(--text-primary); }
        .rf-axis { display: flex; justify-content: space-between; margin-left: var(--rf-label); padding-top: 8px; border-top: 1px solid var(--border); font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary); }
        @media (min-width: 768px) {
          .rf-grid { --rf-label: 112px; grid-template-columns: 1.1fr 1fr; }
          .rf-cell + .rf-cell { border-top: none; border-left: 1px solid var(--border); }
          .rf-model { min-height: 330px; }
        }
      `}</style>

      <div className="rf-grid">
        <div className="rf-cell" data-model-host>
          <span className="rf-title">A classifier&apos;s decision boundary, in gold</span>
          <HoverModel
            model="boundary"
            className="rf-model"
            label="3D surface of metal pins divided by a gold decision boundary that bends away from the cursor"
            fallback="/models/boundary.webp"
          />
          <p className="rf-note rf-foot">Hover across it to attack the boundary. Illustration only.</p>
        </div>

        <div className="rf-cell">
          <span className="rf-title">Macro-F1 gained over SHAP-ranked hardening</span>
          <div className="rf-chart" data-active={active ? '' : undefined} onMouseLeave={() => setActive(null)}>
            {rows.map((r) => (
              <button
                key={r.id}
                type="button"
                className="rf-row"
                data-on={active === r.id ? '' : undefined}
                onMouseEnter={() => setActive(r.id)}
                onFocus={() => setActive(r.id)}
                onBlur={() => setActive(null)}
                aria-label={`${r.name}. ${r.note}`}
              >
                <span className="rf-note" style={{ color: 'var(--text-primary)' }}>{r.name}</span>
                <span className="rf-track">
                  <span
                    className="rf-bar"
                    style={{ left: `${(r.from / SCALE) * 100}%`, width: r.to ? `${((r.to - r.from) / SCALE) * 100}%` : '3px', background: r.color }}
                  />
                  <span className="rf-value" style={r.to ? { right: `calc(${100 - (r.from / SCALE) * 100}% + 10px)` } : { left: '14px' }}>
                    {r.to ? `${r.from.toFixed(2)} to ${r.to.toFixed(2)}` : '0'}
                  </span>
                </span>
              </button>
            ))}
            <div className="rf-axis" aria-hidden>
              <span>0</span><span>0.05</span><span>0.10</span><span>0.15</span><span>0.20</span>
            </div>
          </div>
          <p className="rf-note rf-foot" aria-live="polite">{note}</p>
        </div>
      </div>
    </>
  );
}
