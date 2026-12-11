import { useState } from 'react';
import { Play } from 'lucide-react';
import { formatDuration } from '@/lib/formatters';
import { cn } from '@/lib/utils';

interface VideoThumbnailProps {
  coverUrl: string | null;
  alt: string;
  durationSec?: number;
  className?: string;
  compact?: boolean;
}

export function VideoThumbnail({
  coverUrl,
  alt,
  durationSec,
  className,
  compact = false,
}: VideoThumbnailProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg bg-gradient-to-br from-slate-800 via-slate-700 to-slate-900 shrink-0',
        className,
      )}
    >
      {coverUrl && !failed ? (
        <img
          src={coverUrl}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center p-2 text-slate-300">
          <Play className={cn(compact ? 'h-4 w-4' : 'h-7 w-7', 'opacity-80')} />
          {!compact && (
            <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
              TikTok Video
            </span>
          )}
        </div>
      )}

      {durationSec !== undefined && durationSec > 0 && (
        <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
          {formatDuration(durationSec)}
        </span>
      )}
    </div>
  );
}
