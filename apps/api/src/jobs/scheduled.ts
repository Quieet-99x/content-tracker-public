import { getDb } from '../db';
import type { Env } from '../env';
import {
  syncMetaAdLabels,
  syncTikTokAdLabels,
  triggerApifySync,
} from '../services/sync.service';

export async function handleScheduledCron(
  _controller: ScheduledController,
  env: Env,
): Promise<void> {
  const db = getDb(env.DB);
  try {
    // Independently checks due brands for TikTok and Instagram schedules
    const result = await triggerApifySync(db, env, 'cron', { platform: 'all' });
    console.log('[cron] Multi-platform auto-sync result:', JSON.stringify(result));
  } catch (err) {
    console.error(
      '[cron] Multi-platform auto-sync failed:',
      err instanceof Error ? err.message : String(err),
    );
  }

  if (env.META_ACCESS_TOKEN) {
    try {
      const metaRes = await syncMetaAdLabels(db, env, { triggerType: 'cron' });
      console.log('[cron] Meta Ads UEP mirror result:', JSON.stringify(metaRes));
    } catch (err) {
      console.error(
        '[cron] Meta Ads UEP mirror failed:',
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  if (env.TIKTOK_ADS_ACCESS_TOKEN) {
    try {
      const ttRes = await syncTikTokAdLabels(db, env, { triggerType: 'cron' });
      console.log(
        '[cron] TikTok Spark Ads mirror result:',
        JSON.stringify(ttRes),
      );
    } catch (err) {
      console.error(
        '[cron] TikTok Spark Ads mirror failed:',
        err instanceof Error ? err.message : String(err),
      );
    }
  }
}
