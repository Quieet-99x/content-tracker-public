import { normalizeUsername } from '@tiktok-workspace/shared';
import type { Env } from '../env';
import type {
  AsyncTriggerResult,
  ITikTokDataProvider,
  NormalizedProfileData,
  NormalizedSyncPayload,
  NormalizedVideoData,
  TargetBrandSyncConfig,
} from './provider.interface';

interface ApifyAuthorMeta {
  name?: string;
  fans?: number;
  following?: number;
  heart?: number;
  video?: number;
  avatar?: string;
  verified?: boolean;
  signature?: string;
}

interface ApifyRawItem {
  id?: string | number;
  text?: string;
  createTimeISO?: string;
  createTime?: number;
  webVideoUrl?: string;
  authorMeta?: ApifyAuthorMeta;
  videoMeta?: {
    coverUrl?: string;
    duration?: number;
  };
  musicMeta?: {
    musicName?: string;
    musicAuthor?: string;
  };
  hashtags?: Array<{ name?: string }>;
  playCount?: number;
  diggCount?: number;
  commentCount?: number;
  shareCount?: number;
  collectCount?: number;
}

export class ApifyProvider implements ITikTokDataProvider {
  readonly name = 'apify' as const;
  readonly platform = 'tiktok' as const;

  async triggerAsyncRun(
    brands: TargetBrandSyncConfig[],
    syncLogId: number,
    env: Env,
  ): Promise<AsyncTriggerResult> {
    if (!env.APIFY_API_TOKEN) {
      throw new Error('APIFY_API_TOKEN is not configured');
    }
    if (!env.WEBHOOK_SECRET) {
      throw new Error('WEBHOOK_SECRET is not configured');
    }
    const baseUrl = (env.PUBLIC_API_BASE_URL || '').replace(/\/+$/, '');
    if (!baseUrl) {
      throw new Error('PUBLIC_API_BASE_URL is not configured');
    }

    const profiles = brands.map((b) => normalizeUsername(b.username));
    const resultsPerPage = Math.max(
      ...brands.map((b) => b.videos_per_sync || 12),
      12,
    );

    const requestUrl = `${baseUrl}/api/webhooks/apify?secret=${encodeURIComponent(
      env.WEBHOOK_SECRET,
    )}&syncLogId=${syncLogId}`;

    const webhooks = [
      {
        eventTypes: [
          'ACTOR.RUN.SUCCEEDED',
          'ACTOR.RUN.FAILED',
          'ACTOR.RUN.ABORTED',
        ],
        requestUrl,
      },
    ];

    const webhooksBase64 = btoa(JSON.stringify(webhooks));
    const url = `https://api.apify.com/v2/acts/clockworks~tiktok-profile-scraper/runs?token=${encodeURIComponent(
      env.APIFY_API_TOKEN,
    )}&webhooks=${encodeURIComponent(webhooksBase64)}`;

    const payload = {
      profiles,
      profileScrapeSections: ['videos'],
      profileSorting: 'latest',
      resultsPerPage,
      excludePinnedPosts: true,
      shouldDownloadVideos: false,
      shouldDownloadCovers: false,
      shouldDownloadAvatars: false,
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Apify TikTok run trigger failed (${response.status}): ${errorText.slice(0, 300)}`,
      );
    }

    const json = (await response.json()) as {
      data?: { id?: string; status?: string };
    };

    const runId = json.data?.id;
    if (!runId) {
      throw new Error('Apify response did not include a run ID');
    }

    return {
      runId,
      status: json.data?.status ?? 'RUNNING',
    };
  }

  async fetchDatasetItems(
    datasetId: string,
    env: Env,
  ): Promise<NormalizedSyncPayload> {
    if (!env.APIFY_API_TOKEN) {
      throw new Error('APIFY_API_TOKEN is not configured');
    }

    const url = `https://api.apify.com/v2/datasets/${encodeURIComponent(
      datasetId,
    )}/items?token=${encodeURIComponent(env.APIFY_API_TOKEN)}`;

    const response = await fetch(url);
    if (!response.ok) {
      const text = await response.text();
      throw new Error(
        `Failed to fetch Apify TikTok dataset (${response.status}): ${text.slice(0, 300)}`,
      );
    }

    const items = (await response.json()) as ApifyRawItem[];
    return this.parseItems(Array.isArray(items) ? items : []);
  }

  parseItems(items: ApifyRawItem[]): NormalizedSyncPayload {
    const profileMap = new Map<string, NormalizedProfileData>();
    const videos: NormalizedVideoData[] = [];

    for (const item of items) {
      const rawUsername = item.authorMeta?.name;
      if (!rawUsername) continue;

      const username = normalizeUsername(rawUsername);

      if (!profileMap.has(username) && item.authorMeta) {
        profileMap.set(username, {
          platform: 'tiktok',
          username,
          followers: Number(item.authorMeta.fans ?? 0),
          following: Number(item.authorMeta.following ?? 0),
          total_likes: Number(item.authorMeta.heart ?? 0),
          total_videos: Number(item.authorMeta.video ?? 0),
          avatar_url: item.authorMeta.avatar ?? null,
          verified: Boolean(item.authorMeta.verified),
          bio: item.authorMeta.signature ?? null,
        });
      }

      if (!item.id) continue;

      const publishedAt =
        item.createTimeISO ??
        (item.createTime
          ? new Date(item.createTime * 1000).toISOString()
          : new Date().toISOString());

      const hashtags = (item.hashtags ?? [])
        .map((h) => h?.name?.trim())
        .filter((h): h is string => Boolean(h));

      videos.push({
        video_id: String(item.id),
        platform: 'tiktok',
        content_type: 'video',
        username,
        caption: item.text ?? null,
        video_url:
          item.webVideoUrl ??
          `https://www.tiktok.com/@${username}/video/${item.id}`,
        cover_url: item.videoMeta?.coverUrl ?? null,
        duration_sec: Math.max(0, Math.round(Number(item.videoMeta?.duration ?? 0))),
        music_name: item.musicMeta?.musicName ?? null,
        music_author: item.musicMeta?.musicAuthor ?? null,
        hashtags,
        published_at: publishedAt,
        views: Math.max(0, Number(item.playCount ?? 0)),
        likes: Math.max(0, Number(item.diggCount ?? 0)),
        comments: Math.max(0, Number(item.commentCount ?? 0)),
        shares: Math.max(0, Number(item.shareCount ?? 0)),
        saves: Math.max(0, Number(item.collectCount ?? 0)),
      });
    }

    return {
      platform: 'tiktok',
      profiles: Array.from(profileMap.values()),
      videos,
      rawItemCount: items.length,
      profilesFetchedCount: profileMap.size,
    };
  }
}
