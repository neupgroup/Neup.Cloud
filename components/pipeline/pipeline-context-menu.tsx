'use client';

import { Play, Plus, Workflow } from 'lucide-react';

import { Button } from '@neup/components/ui/button';
import { cn } from '@neup/core/utils';

type PipelineContextMenuItem = {
  id: string;
  label: string;
  icon?: 'add' | 'branch' | 'run';
  onSelect: () => void;
};

type PipelineContextMenuProps = {
  x: number;
  y: number;
  items: PipelineContextMenuItem[];
  className?: string;
};

export function PipelineContextMenu({ x, y, items, className }: PipelineContextMenuProps) {
  return (
    <div
      className={cn(
        'fixed z-[60] min-w-[190px] rounded-2xl border border-white/80 bg-white/95 p-2 shadow-[0_18px_50px_rgba(15,23,42,0.16)] backdrop-blur-xl',
        className
      )}
      style={{ left: x, top: y }}
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      role="menu"
    >
      <div className="space-y-1">
        {items.map((item) => {
          const Icon =
            item.icon === 'branch'
              ? Workflow
              : item.icon === 'run'
                ? Play
                : Plus;

          return (
            <Button
              key={item.id}
              htmlType="button"
              type="ghost" variant="primary"
              className="h-10 w-full justify-start rounded-xl px-3 text-slate-700 hover:bg-slate-100 hover:text-slate-950"
              onClick={item.onSelect}
              role="menuitem"
            >
              <Icon className="mr-2 h-4 w-4" />
              {item.label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
