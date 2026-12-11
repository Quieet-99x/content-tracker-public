import { normalizeUsername, type ContentType } from '@tiktok-workspace/shared';
import type { Env } from '../env';
import type {
  AsyncTriggerResult,
  ITikTokDataProvider,
  NormalizedProfileData,
  NormalizedSyncPayload,
  NormalizedVideoData,
  TargetBrandSyncConfig,
} from './provider.interface';

interface ApifyInstagramPost {
  id?: string;
  shortCode?: string;
  type?: string; // 'Video' | 'Sidecar' | 'Image'
  caption?: string;
  url?: string;
  inputUrl?: string;
  ownerUsername?: string;
  displayUrl?: string;
  videoDuration?: number;
  hashtags?: string[];
  timestamp?: string;
  likesCount?: number;
  commentsCount?: number;
  videoPlayCount?: number;
  videoViewCount?: number;
  musicInfo?: {
    song_name?: string;
    artist_name?: string;
  };
}

interface ApifyInstagramProfile {
  username?: string;
  followersCount?: number;
  followsCount?: number;
  postsCount?: number;
  verified?: boolean;
  biography?: string;
  profilePicUrlHD?: string;
  profilePicUrl?: string;
  latestPosts?: ApifyInstagramPost[];
}

function mapInstagramContentType(rawType?: string): ContentType {
  if (rawType === 'Video') return 'reel';
  if (rawType === 'Sidecar') return 'carousel';
  return 'image';
}

function extractUsernameFromInputUrl(inputUrl?: string): string | null {
  if (!inputUrl) return null;
  const match = inputUrl.match(/instagram\.com\/([^/?#]+)/i);
  return match?.[1] ? normalizeUsername(match[1]) : null;
}

export class ApifyInstagramProvider implements ITikTokDataProvider {
  readonly name = 'apify' as const;
  readonly platform = 'instagram' as const;

  /**
   * Stage 1: Scrape Instagram profiles + 12 latest feed posts (Image, Carousel, Reel metadata).
   */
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

    const usernames = brands.map((b) => normalizeUsername(b.username));

    const requestUrl = `${baseUrl}/api/webhooks/apify?secret=${encodeURIComponent(
      env.WEBHOOK_SECRET,
    )}&syncLogId=${syncLogId}&igStage=profiles`;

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
    const url = `https://api.apify.com/v2/acts/apify~instagram-profile-scraper/runs?token=${encodeURIComponent(
      env.APIFY_API_TOKEN,
    )}&webhooks=${encodeURIComponent(webhooksBase64)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ usernames }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Apify Instagram profile run trigger failed (${response.status}): ${errorText.slice(0, 300)}`,
      );
    }

    const json = (await response.json()) as {
      data?: { id?: string; status?: string };
    };

    const runId = json.data?.id;
    if (!runId) {
      throw new Error('Apify Instagram response did not include a run ID');
    }

    return {
      runId,
      status: json.data?.status ?? 'RUNNING',
    };
  }

  /**
   * Stage 2: Scrape Instagram Reels via apify~instagram-reel-scraper to enrich authentic videoPlayCount (Views)
   * and calculate real ER by Views for Reels.
   */
  async triggerAsyncReelsRun(
    usernames: string[],
    resultsLimit: number,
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

    const requestUrl = `${baseUrl}/api/webhooks/apify?secret=${encodeURIComponent(
      env.WEBHOOK_SECRET,
    )}&syncLogId=${syncLogId}&igStage=reels`;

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
    const url = `https://api.apify.com/v2/acts/apify~instagram-reel-scraper/runs?token=${encodeURIComponent(
      env.APIFY_API_TOKEN,
    )}&webhooks=${encodeURIComponent(webhooksBase64)}`;

    const payload = {
      username: usernames.map(normalizeUsername),
      resultsLimit: Math.max(1, Math.min(50, resultsLimit || 12)),
      skipPinnedPosts: true,
      skipTrialReels: false,
      includeSharesCount: false,
      includeTranscript: false,
      includeDownloadedVideo: false,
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
        `Apify Instagram reels run trigger failed (${response.status}): ${errorText.slice(0, 300)}`,
      );
    }

    const json = (await response.json()) as {
      data?: { id?: string; status?: string };
    };

    const runId = json.data?.id;
    if (!runId) {
      throw new Error('Apify Instagram reels response did not include a run ID');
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
        `Failed to fetch Apify Instagram dataset (${response.status}): ${text.slice(0, 300)}`,
      );
    }

    const items = (await response.json()) as ApifyInstagramProfile[];
    return this.parseInstagramDataset(Array.isArray(items) ? items : []);
  }

  async fetchReelsDatasetItems(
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
        `Failed to fetch Apify Instagram reels dataset (${response.status}): ${text.slice(0, 300)}`,
      );
    }

    const items = (await response.json()) as ApifyInstagramPost[];
    return this.parseInstagramReelsDataset(Array.isArray(items) ? items : []);
  }

  parseInstagramDataset(items: ApifyInstagramProfile[]): NormalizedSyncPayload {
    const profileMap = new Map<string, NormalizedProfileData>();
    const videos: NormalizedVideoData[] = [];

    for (const profile of items) {
      if (!profile?.username) continue;
      const username = normalizeUsername(profile.username);
      const latestPosts = Array.isArray(profile.latestPosts)
        ? profile.latestPosts.slice(0, 12)
        : [];

      const latestLikesSum = latestPosts.reduce(
        (sum, p) => sum + Math.max(0, Number(p?.likesCount ?? 0)),
        0,
      );

      if (!profileMap.has(username)) {
        profileMap.set(username, {
          platform: 'instagram',
          username,
          followers: Math.max(0, Number(profile.followersCount ?? 0)),
          following: Math.max(0, Number(profile.followsCount ?? 0)),
          total_likes: latestLikesSum,
          total_videos: Math.max(0, Number(profile.postsCount ?? 0)),
          avatar_url: profile.profilePicUrlHD || profile.profilePicUrl || null,
          verified: Boolean(profile.verified),
          bio: profile.biography ?? '',
        });
      }

      for (const post of latestPosts) {
        const rawKey = post?.shortCode || post?.id;
        if (!rawKey) continue;

        const contentType = mapInstagramContentType(post.type);
        // Guard Hidden Likes: Instagram returns -1 when creator hides like counts
        const likes = Math.max(0, Number(post.likesCount ?? 0));
        const comments = Math.max(0, Number(post.commentsCount ?? 0));
        const views =
          contentType === 'reel'
            ? Math.max(
                0,
                Number(post.videoPlayCount ?? post.videoViewCount ?? 0),
              )
            : 0;

        const hashtags = Array.isArray(post.hashtags)
          ? post.hashtags
              .map((h) => String(h).trim().replace(/^#/, ''))
              .filter(Boolean)
          : [];

        const postUrl =
          post.url ||
          (post.shortCode
            ? `https://www.instagram.com/p/${post.shortCode}/`
            : `https://www.instagram.com/${username}/`);

        videos.push({
          video_id: `ig_${rawKey}`,
          platform: 'instagram',
          content_type: contentType,
          username,
          caption: post.caption ?? '',
          video_url: postUrl,
          cover_url: post.displayUrl ?? null,
          duration_sec:
            contentType === 'reel'
              ? Math.max(0, Math.round(Number(post.videoDuration ?? 0)))
              : 0,
          music_name: post.musicInfo?.song_name ?? null,
          music_author: post.musicInfo?.artist_name ?? null,
          hashtags,
          published_at: post.timestamp || new Date().toISOString(),
          views,
          likes,
          comments,
          shares: 0,
          saves: 0,
        });
      }
    }

    return {
      platform: 'instagram',
      profiles: Array.from(profileMap.values()),
      videos,
      rawItemCount: videos.length,
      profilesFetchedCount: profileMap.size,
    };
  }

  parseInstagramReelsDataset(items: ApifyInstagramPost[]): NormalizedSyncPayload {
    const videos: NormalizedVideoData[] = [];

    for (const post of items) {
      const rawKey = post?.shortCode || post?.id;
      if (!rawKey) continue;

      // Prefer inputUrl username (requested brand) so co-authored Reels still map to the tracked brand
      const username =
        extractUsernameFromInputUrl(post.inputUrl) ||
        (post.ownerUsername ? normalizeUsername(post.ownerUsername) : '');
      if (!username) continue;

      const likes = Math.max(0, Number(post.likesCount ?? 0));
      const comments = Math.max(0, Number(post.commentsCount ?? 0));
      const views = Math.max(
        0,
        Number(post.videoPlayCount ?? post.videoViewCount ?? 0),
      );

      const hashtags = Array.isArray(post.hashtags)
        ? post.hashtags
            .map((h) => String(h).trim().replace(/^#/, ''))
            .filter(Boolean)
        : [];

      const postUrl =
        post.url ||
        (post.shortCode
          ? `https://www.instagram.com/reel/${post.shortCode}/`
          : `https://www.instagram.com/${username}/`);

      videos.push({
        video_id: `ig_${rawKey}`,
        platform: 'instagram',
        content_type: 'reel',
        username,
        caption: post.caption ?? '',
        video_url: postUrl,
        cover_url: post.displayUrl ?? null,
        duration_sec: Math.max(0, Math.round(Number(post.videoDuration ?? 0))),
        music_name: post.musicInfo?.song_name ?? null,
        music_author: post.musicInfo?.artist_name ?? null,
        hashtags,
        published_at: post.timestamp || new Date().toISOString(),
        views,
        likes,
        comments,
        shares: 0,
        saves: 0,
      });
    }

    return {
      platform: 'instagram',
      profiles: [],
      videos,
      rawItemCount: items.length,
      profilesFetchedCount: 0,
    };
  }
}
