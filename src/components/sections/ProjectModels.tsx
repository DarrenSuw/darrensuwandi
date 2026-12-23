'use client';

import HoverModel from '@/components/three/HoverModel';
import type { ModelName } from '@/components/three/models';
import { projects, type Project } from '@/data/projects';

const items: { id: string; model: ModelName; result: string; label: string }[] = [
  { id: 'drift-anchor', model: 'drift', result: '77.6% detection at 1.09% false alarms', label: 'Stack of metal discs that drifts off its base above one gold disc' },
  { id: 'adept', model: 'adept', result: 'Top 7 of 213 teams', label: 'Spiral staircase with one gold step' },
  { id: 'logic-node', model: 'logic', result: '99.7% valid JSON on 4,347 examples', label: 'Row of metal plates with one gold plate pulled out' },
  { id: 'omni-qc', model: 'omni', result: 'Silver Award, SEA-CICSIC 2026', label: 'Tray of metal blocks with one tall gold block' },
];

export default function ProjectModels({ onOpenProject }: { onOpenProject: (p: Project) => void }) {
  return (
    <>
      <style>{`
        .pm-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 1px;
          background: var(--border);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          overflow: hidden;
        }
        .pm-tile { display: flex; flex-direction: column; min-width: 0; padding: 0 0 var(--space-5); background: var(--bg); border: none; text-align: left; cursor: pointer; touch-action: pan-y; }
        .pm-tile:focus-visible { outline: 2px solid var(--gold); outline-offset: -2px; }
        .pm-model { width: 100%; aspect-ratio: 1; }
        .pm-name { padding: 0 var(--space-5); font-size: 1.0625rem; transition: color 0.2s; }
        .pm-tile:hover .pm-name { color: var(--gold-text); }
        .pm-result { padding: 6px var(--space-5) 0; font-family: var(--font-body); font-weight: 400; font-size: 0.8125rem; line-height: 1.5; color: var(--text-secondary); }
        @media (max-width: 767px) { .pm-name, .pm-result { padding-left: var(--space-4); padding-right: var(--space-4); } }
        @media (min-width: 768px) { .pm-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
      `}</style>
      <div className="pm-grid">
        {items.map((item) => {
          const project = projects.find((p) => p.id === item.id);
          if (!project) return null;
          return (
            <button key={item.id} type="button" className="pm-tile" data-model-host onClick={() => onOpenProject(project)}>
              <HoverModel model={item.model} className="pm-model" label={item.label} fallback={`/models/${item.model}.webp`} />
              <span className="t-display pm-name">{project.name}</span>
              <span className="pm-result">{item.result}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
