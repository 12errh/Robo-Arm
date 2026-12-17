'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (value: number) => void;
  ariaLabel: string;
  id?: string;
  tone?: 'default' | 'amber';
  className?: string;
  disabled?: boolean;
}

/**
 * Native range input with a value-aware fill.
 * Keeping the native element preserves keyboard, screen-reader and touch behavior.
 */
export default function Slider({
  value,
  min,
  max,
  step = 1,
  onValueChange,
  ariaLabel,
  id,
  tone = 'default',
  className,
  disabled = false,
}: SliderProps) {
  const span = max - min || 1;
  const fill = Math.min(100, Math.max(0, ((value - min) / span) * 100));
  const style = { '--range-fill': `${fill}%` } as React.CSSProperties;

  return (
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onValueChange(parseFloat(event.target.value))}
      style={style}
      className={cn(
        'robo-slider',
        tone === 'amber' && 'robo-slider-amber',
        className
      )}
    />
  );
}
