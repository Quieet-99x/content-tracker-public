import type {
  ContentType,
  PlatformType,
  SyncProviderType,
} from '@tiktok-workspace/shared';
import type { Env } from '../env';

export interface NormalizedProfileData {
  platform: PlatformType;
  username: string;
  followers: number;
  following: number;
  total_likes: number;
  total_videos: number;
  avatar_url: string | null;
  verified: boolean;
  bio: string | null;
}

export interface NormalizedVideoData {
  video_id: string;
  platform: PlatformType;
  content_type: ContentType;
  username: string;
  caption: string | null;
  video_url: string;
  cover_url: string | null;
  duration_sec: number;
  music_name: string | null;
  music_author: string | null;
  hashtags: string[];
  published_at: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
}

export interface NormalizedSyncPayload {
  platform: PlatformType;
  profiles: NormalizedProfileData[];
  videos: NormalizedVideoData[];
  rawItemCount: number;
  profilesFetchedCount: number;
}

export interface TargetBrandSyncConfig {
  id: number;
  brand_name: string;
  username: string;
  videos_per_sync: number;
}

export interface AsyncTriggerResult {
  runId: string;
  status: string;
}

export interface ITikTokDataProvider {
  readonly name: SyncProviderType;
  readonly platform?: PlatformType;
  triggerAsyncRun?(
    brands: TargetBrandSyncConfig[],
    syncLogId: number,
    env: Env,
  ): Promise<AsyncTriggerResult>;
  fetchDatasetItems?(
    datasetId: string,
    env: Env,
  ): Promise<NormalizedSyncPayload>;
}
