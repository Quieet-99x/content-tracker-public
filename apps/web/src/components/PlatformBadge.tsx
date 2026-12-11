import type {
  AdSourceType,
  ContentType,
  PlatformType,
} from '@tiktok-workspace/shared';
import { Megaphone } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PlatformBadge({
  platform,
  compact = false,
  className,
}: {
  platform: PlatformType;
  compact?: boolean;
  className?: string;
}) {
  const isIg = platform === 'instagram';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-semibold',
        compact ? 'px-1.5 py-0 text-[10px]' : 'px-2 py-0.5 text-[11px]',
        isIg
          ? 'bg-gradient-to-r from-pink-500/15 to-violet-500/15 text-pink-700 ring-1 ring-inset ring-pink-300/70'
          : 'bg-slate-900 text-white',
        className,
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          isIg ? 'bg-pink-600' : 'bg-cyan-400',
        )}
      />
      {isIg ? (compact ? 'IG' : 'Instagram') : compact ? 'TT' : 'TikTok'}
    </span>
  );
}

export function ContentTypeBadge({
  contentType,
  className,
}: {
  contentType: ContentType;
  className?: string;
}) {
  const config: Record<ContentType, { label: string; style: string }> = {
    video: {
      label: 'Video',
      style: 'bg-slate-100 text-slate-600 ring-slate-200',
    },
    reel: {
      label: 'Reel',
      style: 'bg-violet-50 text-violet-700 ring-violet-200',
    },
    carousel: {
      label: 'Carousel',
      style: 'bg-amber-50 text-amber-700 ring-amber-200',
    },
    image: {
      label: 'Image',
      style: 'bg-sky-50 text-sky-700 ring-sky-200',
    },
  };

  const item = config[contentType] ?? config.video;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-medium ring-1 ring-inset',
        item.style,
        className,
      )}
    >
      {item.label}
    </span>
  );
}

export function AdBadge({
  isAd,
  adSource,
  adStatus,
  className,
}: {
  isAd: boolean;
  adSource?: AdSourceType | null;
  adStatus?: string | null;
  className?: string;
}) {
  if (!isAd) return null;
  const sourceLabel =
    adSource === 'meta_uep'
      ? 'Meta UEP'
      : adSource === 'tiktok_spark'
        ? 'TikTok Spark Ad'
        : 'Manual Ad Tag';
  const tooltip = adStatus
    ? `ADS / Iklan (${sourceLabel} · ${adStatus})`
    : `ADS / Iklan (${sourceLabel})`;
  return (
    <span
      title={tooltip}
      className={cn(
        'inline-flex cursor-help items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0 text-[10px] font-bold text-amber-800 ring-1 ring-inset ring-amber-300',
        className,
      )}
    >
      <Megaphone className="h-2.5 w-2.5" />
      ADS
    </span>
  );
}
