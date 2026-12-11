import type { DurationBucket, PerformanceTier } from './types';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function calculateER(
  views: number,
  likes: number,
  comments: number,
  shares: number,
  saves: number,
): number {
  if (views <= 0) return 0;
  return round2(((likes + comments + shares + saves) / views) * 100);
}

export function calculateErByFollowers(
  followers: number,
  likes: number,
  comments: number,
): number {
  if (followers <= 0) return 0;
  return round2(((likes + comments) / followers) * 100);
}

export function calculateSaveRate(views: number, saves: number): number {
  if (views <= 0) return 0;
  return round2((saves / views) * 100);
}

export function calculateShareRate(views: number, shares: number): number {
  if (views <= 0) return 0;
  return round2((shares / views) * 100);
}

export function calculateEstimatedCost(
  itemsFetched: number,
  costPer1kUsd = 3.0,
): number {
  if (itemsFetched <= 0 || costPer1kUsd <= 0) return 0;
  return Math.round((itemsFetched / 1000) * costPer1kUsd * 10000) / 10000;
}

export function getPerformanceTier(
  metricValue: number,
  baselineAvg: number,
): PerformanceTier {
  if (baselineAvg <= 0) return 'normal';
  if (metricValue >= 1.5 * baselineAvg) return 'outperformer';
  if (metricValue < 0.5 * baselineAvg) return 'underperformer';
  return 'normal';
}

export function getDurationBucket(durationSec: number): DurationBucket {
  if (durationSec < 15) return 'short';
  if (durationSec <= 60) return 'medium';
  return 'long';
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function parseHashtagsJson(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}
