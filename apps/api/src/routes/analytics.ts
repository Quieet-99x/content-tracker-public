import { Hono } from 'hono';
import type {
  DurationBucket,
  PerformanceTier,
  TopVideoMetric,
  VideoSortField,
} from '@tiktok-workspace/shared';
import { getDb } from '../db';
import type { Env } from '../env';
import {
  exportVideosCsv,
  getBrandComparisonAnalytics,
  getOverviewAnalytics,
  getVideosAnalytics,
  parseAdFilterParam,
  parseBrandIdsParam,
  parseContentTypeParam,
  parsePlatformParam,
} from '../services/analytics.service';
import { setVideoAdLabel } from '../services/sync.service';

export const analyticsRouter = new Hono<{ Bindings: Env }>();

analyticsRouter.get('/overview', async (c) => {
  const db = getDb(c.env.DB);
  const data = await getOverviewAnalytics(db, {
    brandIds: parseBrandIdsParam(c.req.query('brandIds')),
    platform: parsePlatformParam(c.req.query('platform')),
    adFilter: parseAdFilterParam(c.req.query('adFilter')),
    from: c.req.query('from') || undefined,
    to: c.req.query('to') || undefined,
    topBy: (c.req.query('topBy') as TopVideoMetric | undefined) || 'er',
  });

  return c.json(data);
});

analyticsRouter.get('/videos', async (c) => {
  const db = getDb(c.env.DB);
  const data = await getVideosAnalytics(db, {
    brandIds: parseBrandIdsParam(c.req.query('brandIds')),
    platform: parsePlatformParam(c.req.query('platform')),
    adFilter: parseAdFilterParam(c.req.query('adFilter')),
    contentType: parseContentTypeParam(c.req.query('contentType')),
    from: c.req.query('from') || undefined,
    to: c.req.query('to') || undefined,
    sortBy: (c.req.query('sortBy') as VideoSortField | undefined) || 'er',
    order: c.req.query('order') === 'asc' ? 'asc' : 'desc',
    duration:
      (c.req.query('duration') as 'all' | DurationBucket | undefined) || 'all',
    tier:
      (c.req.query('tier') as 'all' | PerformanceTier | undefined) || 'all',
    search: c.req.query('search') || undefined,
    page: c.req.query('page') ? Number(c.req.query('page')) : 1,
    limit: c.req.query('limit') ? Number(c.req.query('limit')) : 25,
  });

  return c.json(data);
});

analyticsRouter.patch('/videos/:videoId/ad-label', async (c) => {
  const videoId = c.req.param('videoId');
  if (!videoId) {
    return c.json({ error: 'Missing videoId' }, 400);
  }
  const body = (await c.req.json()) as { is_ad?: boolean };
  if (typeof body.is_ad !== 'boolean') {
    return c.json({ error: 'is_ad boolean is required' }, 400);
  }

  const db = getDb(c.env.DB);
  const updated = await setVideoAdLabel(db, videoId, body.is_ad);
  if (!updated) {
    return c.json({ error: 'Video not found' }, 404);
  }
  return c.json({ ok: true, video_id: updated.video_id, is_ad: updated.is_ad === 1 });
});

analyticsRouter.get('/videos/export', async (c) => {
  const db = getDb(c.env.DB);
  const platform = parsePlatformParam(c.req.query('platform'));
  const csv = await exportVideosCsv(db, {
    brandIds: parseBrandIdsParam(c.req.query('brandIds')),
    platform,
    adFilter: parseAdFilterParam(c.req.query('adFilter')),
    contentType: parseContentTypeParam(c.req.query('contentType')),
    from: c.req.query('from') || undefined,
    to: c.req.query('to') || undefined,
    sortBy: (c.req.query('sortBy') as VideoSortField | undefined) || 'er',
    order: c.req.query('order') === 'asc' ? 'asc' : 'desc',
    duration:
      (c.req.query('duration') as 'all' | DurationBucket | undefined) || 'all',
    tier:
      (c.req.query('tier') as 'all' | PerformanceTier | undefined) || 'all',
    search: c.req.query('search') || undefined,
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="content-${platform}-${stamp}.csv"`,
    },
  });
});

analyticsRouter.get('/brands/compare', async (c) => {
  const db = getDb(c.env.DB);
  const data = await getBrandComparisonAnalytics(db, {
    brandIds: parseBrandIdsParam(c.req.query('brandIds')),
    platform: parsePlatformParam(c.req.query('platform')),
    adFilter: parseAdFilterParam(c.req.query('adFilter')),
    from: c.req.query('from') || undefined,
    to: c.req.query('to') || undefined,
  });

  return c.json(data);
});
