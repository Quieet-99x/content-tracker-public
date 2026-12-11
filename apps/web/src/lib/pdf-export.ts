import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  BrandCompareResponse,
  BrandWithStats,
  OverviewResponse,
  VideoWithAnalytics,
} from '@tiktok-workspace/shared';
import type { GlobalFilterQuery } from './api-client';
import {
  formatCompactNumber,
  formatDateShort,
  formatDateTime,
  formatDuration,
  formatPercent,
  formatSignedNumber,
  formatSignedPercent,
} from './formatters';

interface ExportPdfParams {
  filters: GlobalFilterQuery;
  brands: BrandWithStats[];
  overview: OverviewResponse;
  compare: BrandCompareResponse;
  topVideos: VideoWithAnalytics[];
}

function sanitizePdfText(raw: string | null | undefined, maxLen = 90): string {
  if (!raw) return '—';
  const cleaned = raw
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '—';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallback;
}

export function generateOverviewSnapshotPdf({
  filters,
  brands,
  overview,
  compare,
  topVideos,
}: ExportPdfParams): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const selectedBrands =
    filters.brandIds.length > 0
      ? brands.filter((b) => filters.brandIds.includes(b.id))
      : brands.filter((b) => b.is_active === 1);

  const scopeLabel =
    filters.brandIds.length === 0
      ? `All Active Brands (${selectedBrands.length})`
      : selectedBrands.map((b) => b.brand_name).join(', ');

  const platformLabel =
    filters.platform === 'tiktok'
      ? 'TikTok Only'
      : filters.platform === 'instagram'
        ? 'Instagram Only'
        : 'All Platforms (TikTok + Instagram)';

  // ── Header Banner ────────────────────────────────────────────────────────────
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 28, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Multi-Brand Social Analytics — Executive Snapshot', margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Platform: ${platformLabel}   |   Scope: ${sanitizePdfText(scopeLabel, 65)}   |   Period: ${filters.from} to ${filters.to}`,
    margin,
    19.5,
  );

  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  const generatedStr = formatDateTime(new Date().toISOString());
  const syncedStr = overview.lastSyncedAt
    ? formatDateTime(overview.lastSyncedAt)
    : 'Not synced';
  doc.text(
    `Generated: ${generatedStr}   |   Last Synced: ${syncedStr}`,
    margin,
    24.5,
  );

  // ── Section 1: 4 Executive KPI Cards ─────────────────────────────────────────
  let y = 35;
  const cardGap = 4;
  const cardWidth = (contentWidth - cardGap * 3) / 4;
  const cardHeight = 24;
  const { kpis } = overview;

  const kpiCards = [
    {
      label: 'TOTAL FOLLOWERS',
      value: formatCompactNumber(kpis.totalFollowers),
      sub: kpis.isBaseline
        ? 'Baseline (awaiting next sync)'
        : `${formatSignedNumber(kpis.followerGrowth)} (${formatSignedPercent(kpis.followerGrowthPct)})`,
      accent: [37, 99, 235] as [number, number, number],
      subColor: kpis.isBaseline
        ? ([100, 116, 139] as [number, number, number])
        : kpis.followerGrowth >= 0
          ? ([5, 150, 105] as [number, number, number])
          : ([225, 29, 72] as [number, number, number]),
    },
    {
      label: 'TOTAL VIDEO/REEL VIEWS',
      value: formatCompactNumber(kpis.totalViews),
      sub: `Across tracked videos & reels`,
      accent: [124, 58, 237] as [number, number, number],
      subColor: [100, 116, 139] as [number, number, number],
    },
    {
      label: 'AVG ENGAGEMENT RATE',
      value: formatPercent(kpis.avgEr),
      sub: 'By Views (TT/Reel) & Followers (IG Photo)',
      accent: [225, 29, 72] as [number, number, number],
      subColor: [100, 116, 139] as [number, number, number],
    },
    {
      label: 'CONTENT & AVG VIEWS',
      value: `${kpis.totalVideos} Posts`,
      sub: `Avg ${formatCompactNumber(kpis.avgViewsPerVideo)} views / video-reel`,
      accent: [13, 148, 136] as [number, number, number],
      subColor: [100, 116, 139] as [number, number, number],
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardWidth, cardHeight, 2.5, 2.5, 'FD');

    doc.setFillColor(...card.accent);
    doc.roundedRect(x, y, cardWidth, 1.5, 0.8, 0.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 4, y + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(card.value, x + 4, y + 14.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...card.subColor);
    doc.text(sanitizePdfText(card.sub, 38), x + 4, y + 20.5);
  });

  y += cardHeight + 8;

  // ── Section 2: Brand & Platform Growth Summary Table ─────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Profile Growth & Platform Performance Summary', margin, y);
  y += 3;

  const splitByBrandId = new Map(
    compare.crossPlatformSplits.map((s) => [s.brandId, s]),
  );

  const brandTableRows = overview.profileGrowthLeaderboard.map((item, idx) => {
    const split = splitByBrandId.get(item.brandId);
    const platMetrics =
      item.platform === 'instagram' ? split?.instagram : split?.tiktok;
    return [
      String(idx + 1),
      sanitizePdfText(item.brandName, 24),
      item.platform === 'instagram' ? 'Instagram' : 'TikTok',
      `@${sanitizePdfText(item.username, 22)}`,
      formatCompactNumber(item.endFollowers),
      item.isBaseline ? 'Baseline' : formatSignedNumber(item.netGrowth),
      item.isBaseline ? 'Baseline' : formatSignedPercent(item.growthPct),
      String(item.videosPublished),
      platMetrics && platMetrics.avgViews > 0
        ? formatCompactNumber(platMetrics.avgViews)
        : '—',
      formatPercent(platMetrics?.avgEr ?? 0),
      formatCompactNumber(platMetrics?.avgLikes ?? 0),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [
      [
        '#',
        'Brand',
        'Platform',
        'Handle',
        'Followers',
        'Net Growth',
        'Growth %',
        'Posts',
        'Avg Views',
        'Avg ER%',
        'Avg Likes',
      ],
    ],
    body:
      brandTableRows.length > 0
        ? brandTableRows
        : [['—', 'No brand data in selected filter range', '', '', '', '', '', '', '', '', '']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.4,
      cellPadding: 2.3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      2: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
      4: { halign: 'right', fontStyle: 'bold' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right', fontStyle: 'bold' },
      9: { halign: 'right', fontStyle: 'bold', textColor: [29, 78, 216] },
      10: { halign: 'right' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body') {
        if (hookData.column.index === 2) {
          const txt = String(hookData.cell.raw ?? '');
          hookData.cell.styles.textColor =
            txt === 'Instagram' ? [190, 24, 93] : [15, 23, 42];
        }
        if (hookData.column.index === 5 || hookData.column.index === 6) {
          const text = String(hookData.cell.raw ?? '');
          if (text.startsWith('+')) {
            hookData.cell.styles.textColor = [5, 150, 105];
            hookData.cell.styles.fontStyle = 'bold';
          } else if (text.startsWith('-')) {
            hookData.cell.styles.textColor = [225, 29, 72];
            hookData.cell.styles.fontStyle = 'bold';
          }
        }
      }
    },
  });

  y = getLastAutoTableY(doc, y + 25) + 8;

  // ── Section 3: Posting Optimization Insights ─────────────────────────────────
  if (y > pageHeight - 62) {
    doc.addPage();
    y = 18;
  }

  const colGap = 8;
  const halfWidth = (contentWidth - colGap) / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Duration Performance (Videos & Reels)', margin, y);
  doc.text(
    '3. Best Day to Post (Avg Video/Reel Views)',
    margin + halfWidth + colGap,
    y,
  );

  const section3StartY = y + 3;

  autoTable(doc, {
    startY: section3StartY,
    margin: { left: margin, right: pageWidth - margin - halfWidth },
    head: [['Duration Bucket', 'Videos/Reels', 'Avg Views', 'Avg ER%']],
    body: compare.aggregateDuration.map((d) => [
      d.label,
      String(d.videoCount),
      formatCompactNumber(d.avgViews),
      formatPercent(d.avgEr, 2),
    ]),
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [109, 40, 217],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right', fontStyle: 'bold' },
      3: { halign: 'right', textColor: [29, 78, 216], fontStyle: 'bold' },
    },
  });
  const leftEndY = getLastAutoTableY(doc, section3StartY + 28);

  const rightX = margin + halfWidth + colGap;
  const maxDayViews = Math.max(
    1,
    ...compare.aggregateDayOfWeek.map((d) => d.avgViews),
  );
  const barBoxHeight = 46;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rightX, section3StartY, halfWidth, barBoxHeight, 2, 2, 'FD');

  const bestDay = [...compare.aggregateDayOfWeek].sort(
    (a, b) => b.avgViews - a.avgViews,
  )[0];

  compare.aggregateDayOfWeek.forEach((day, i) => {
    const rowY = section3StartY + 5.5 + i * 5.8;
    const isBest = bestDay && day.dayIndex === bestDay.dayIndex && day.avgViews > 0;
    doc.setFont('helvetica', isBest ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(isBest ? 15 : 71, isBest ? 118 : 85, isBest ? 110 : 105);
    doc.text(day.dayName, rightX + 4, rowY + 2.6);

    const barTrackX = rightX + 16;
    const barMaxW = halfWidth - 52;
    const barW =
      day.avgViews > 0 ? Math.max(2, (day.avgViews / maxDayViews) * barMaxW) : 0;

    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barTrackX, rowY, barMaxW, 3.2, 1, 1, 'F');

    if (barW > 0) {
      if (isBest) {
        doc.setFillColor(13, 148, 136);
      } else {
        doc.setFillColor(59, 130, 246);
      }
      doc.roundedRect(barTrackX, rowY, barW, 3.2, 1, 1, 'F');
    }

    doc.setFont('helvetica', isBest ? 'bold' : 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `${formatCompactNumber(day.avgViews)} (${day.videoCount}p)`,
      rightX + halfWidth - 3.5,
      rowY + 2.6,
      { align: 'right' },
    );
  });

  y = Math.max(leftEndY, section3StartY + barBoxHeight) + 9;

  // ── Section 4: Top Performing Content Spotlight (Top 10 by ER%) ──────────────
  if (y > pageHeight - 55) {
    doc.addPage();
    y = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('4. Top Engagement Content Spotlight (Top 10 by ER%)', margin, y);
  y += 3;

  const videoRows = topVideos.slice(0, 10).map((v, idx) => {
    const isIg = v.platform === 'instagram';
    const isStatic = v.content_type === 'image' || v.content_type === 'carousel';
    return [
      String(idx + 1),
      sanitizePdfText(v.brand_name, 16),
      `${isIg ? 'IG' : 'TT'} · ${v.content_type}`,
      sanitizePdfText(v.caption, 56),
      formatDateShort(v.published_at),
      isStatic ? '—' : formatDuration(v.duration_sec),
      isStatic ? '—' : formatCompactNumber(v.latest_views),
      formatCompactNumber(v.latest_likes),
      formatCompactNumber(v.latest_comments),
      isIg ? '—' : formatCompactNumber(v.latest_saves),
      `${formatPercent(v.latest_er, 2)}${v.erBasis === 'followers' ? ' (F)' : ''}`,
      v.performanceTier === 'outperformer'
        ? 'Outperformer'
        : v.performanceTier === 'underperformer'
          ? 'Underperformer'
          : 'Normal',
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 16 },
    head: [
      [
        '#',
        'Brand',
        'Platform',
        'Caption',
        'Published',
        'Dur',
        'Views',
        'Likes',
        'Cmts',
        'Saves',
        'ER%',
        'Tier',
      ],
    ],
    body:
      videoRows.length > 0
        ? videoRows
        : [['—', '', '', 'No content published in the active date range', '', '', '', '', '', '', '', '']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.1,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.6,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 25, fontStyle: 'bold' },
      2: { cellWidth: 22, fontStyle: 'bold' },
      3: { cellWidth: 66 },
      4: { cellWidth: 22 },
      5: { halign: 'center', cellWidth: 12 },
      6: { halign: 'right', fontStyle: 'bold', cellWidth: 18 },
      7: { halign: 'right', cellWidth: 16 },
      8: { halign: 'right', cellWidth: 14 },
      9: { halign: 'right', cellWidth: 15 },
      10: { halign: 'right', fontStyle: 'bold', textColor: [29, 78, 216], cellWidth: 21 },
      11: { halign: 'center', cellWidth: 26 },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 11) {
        const val = String(hookData.cell.raw ?? '');
        if (val === 'Outperformer') {
          hookData.cell.styles.textColor = [5, 150, 105];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'Underperformer') {
          hookData.cell.styles.textColor = [225, 29, 72];
        }
      }
    },
  });

  // ── Footer on Every Page ─────────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Brand Social Pulse · Multi-Platform Analytics Snapshot (TikTok + Instagram · Cloudflare D1)',
      margin,
      pageHeight - 6.5,
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 6.5,
      { align: 'right' },
    );
  }

  const brandSlug =
    filters.brandIds.length === 1 && selectedBrands[0]
      ? `${selectedBrands[0].tiktok_username}_`
      : '';
  const platSlug = filters.platform !== 'all' ? `${filters.platform}_` : '';
  const filename = `social-snapshot_${platSlug}${brandSlug}${filters.from}_to_${filters.to}.pdf`;
  doc.save(filename);
  return filename;
}

export interface ContentSnapshotFilterMeta {
  contentType: string;
  duration: string;
  tier: string;
  search: string;
  sortBy: string;
  order: 'asc' | 'desc';
}

interface ExportContentPdfParams {
  filters: GlobalFilterQuery;
  tableMeta: ContentSnapshotFilterMeta;
  brands: BrandWithStats[];
  items: VideoWithAnalytics[];
  totalMatching: number;
}

function getRelativeRatio(v: VideoWithAnalytics): number | null {
  if (!v.brandAvgViews || v.brandAvgViews <= 0) return null;
  const isStaticIg =
    v.platform === 'instagram' &&
    (v.content_type === 'image' || v.content_type === 'carousel');
  const metric = isStaticIg
    ? v.latest_likes + v.latest_comments
    : v.latest_views;
  return metric / v.brandAvgViews;
}

function formatRatio(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  return `${ratio.toFixed(1)}x`;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function drawClickableLinkButton(
  doc: jsPDF,
  cell: { x: number; y: number; width: number; height: number },
  url: string,
) {
  if (!url) return;
  const btnW = Math.min(cell.width - 2.2, 20.5);
  const btnH = Math.min(cell.height - 2.0, 5.6);
  const btnX = cell.x + (cell.width - btnW) / 2;
  const btnY = cell.y + (cell.height - btnH) / 2;

  doc.setFillColor(37, 99, 235); // blue-600
  doc.roundedRect(btnX, btnY, btnW, btnH, 1.3, 1.3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Go To Link', btnX + btnW / 2, btnY + btnH / 2 + 0.3, {
    align: 'center',
    baseline: 'middle',
  });

  // Native clickable PDF URI annotation covering the pill button
  doc.link(btnX, btnY, btnW, btnH, { url });
}

export function generateContentSnapshotPdf({
  filters,
  tableMeta,
  brands,
  items,
  totalMatching,
}: ExportContentPdfParams): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;

  const selectedBrands =
    filters.brandIds.length > 0
      ? brands.filter((b) => filters.brandIds.includes(b.id))
      : brands.filter((b) => b.is_active === 1);

  const scopeLabel =
    filters.brandIds.length === 0
      ? `All Active Brands (${selectedBrands.length})`
      : selectedBrands.map((b) => b.brand_name).join(', ');

  const platformLabel =
    filters.platform === 'tiktok'
      ? 'TikTok'
      : filters.platform === 'instagram'
        ? 'Instagram'
        : 'All Platforms (TT + IG)';

  const trafficLabel =
    filters.adFilter === 'organic'
      ? 'Organic Only'
      : filters.adFilter === 'ads'
        ? 'Ads / Iklan Only'
        : 'All Traffic';

  const subFilters: string[] = [`Traffic: ${trafficLabel}`];
  if (tableMeta.contentType !== 'all') subFilters.push(`Type: ${tableMeta.contentType}`);
  if (tableMeta.duration !== 'all') subFilters.push(`Duration: ${tableMeta.duration}`);
  if (tableMeta.tier !== 'all') subFilters.push(`Tier: ${tableMeta.tier}`);
  if (tableMeta.search.trim()) subFilters.push(`Search: "${tableMeta.search.trim()}"`);
  const subFilterStr =
    subFilters.length > 0 ? `   |   ${subFilters.join(' · ')}` : '';

  // ── Header Banner ────────────────────────────────────────────────────────────
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 25, 'F');
  doc.setFillColor(16, 185, 129); // emerald-500 left half
  doc.rect(0, 25, pageWidth / 2, 1.4, 'F');
  doc.setFillColor(244, 63, 94); // rose-500 right half
  doc.rect(pageWidth / 2, 25, pageWidth / 2, 1.4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Content Performance Snapshot — Win vs Bad Audit', margin, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Platform: ${platformLabel}   |   Scope: ${sanitizePdfText(scopeLabel, 55)}   |   Period: ${filters.from} to ${filters.to}${sanitizePdfText(subFilterStr, 50)}`,
    margin,
    17,
  );

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated: ${formatDateTime(new Date().toISOString())}   |   Analyzed: ${items.length} of ${totalMatching} matching posts   |   Sorted by: ${tableMeta.sortBy} (${tableMeta.order})`,
    margin,
    22,
  );

  // ── Content-Oriented Summary Calculations ────────────────────────────────────
  const outperformers = items
    .filter((v) => v.performanceTier === 'outperformer')
    .sort((a, b) => {
      const ra = getRelativeRatio(a) ?? 0;
      const rb = getRelativeRatio(b) ?? 0;
      if (rb !== ra) return rb - ra;
      return b.latest_er - a.latest_er;
    });

  const underperformers = items
    .filter((v) => v.performanceTier === 'underperformer')
    .sort((a, b) => {
      const ra = getRelativeRatio(a) ?? 999;
      const rb = getRelativeRatio(b) ?? 999;
      if (ra !== rb) return ra - rb;
      return a.latest_er - b.latest_er;
    });

  const winCount = outperformers.length;
  const badCount = underperformers.length;
  const winRate = items.length > 0 ? (winCount / items.length) * 100 : 0;
  const badRate = items.length > 0 ? (badCount / items.length) * 100 : 0;

  const avgEr =
    items.length > 0
      ? items.reduce((s, v) => s + v.latest_er, 0) / items.length
      : 0;
  const viewItems = items.filter(
    (v) => v.content_type === 'video' || v.content_type === 'reel',
  );
  const medianViews = computeMedian(viewItems.map((v) => v.latest_views));
  const avgViews =
    viewItems.length > 0
      ? Math.round(
          viewItems.reduce((s, v) => s + v.latest_views, 0) / viewItems.length,
        )
      : 0;

  // Determine Best Content Type by avg ER
  const byType = new Map<string, { sumEr: number; count: number }>();
  for (const v of items) {
    const key = `${v.platform === 'instagram' ? 'IG' : 'TT'} ${v.content_type}`;
    const entry = byType.get(key) ?? { sumEr: 0, count: 0 };
    entry.sumEr += v.latest_er;
    entry.count += 1;
    byType.set(key, entry);
  }
  let topFormat = '—';
  let topFormatEr = -1;
  for (const [k, stat] of byType.entries()) {
    const avg = stat.sumEr / stat.count;
    if (avg > topFormatEr) {
      topFormatEr = avg;
      topFormat = `${k} (${avg.toFixed(1)}% ER)`;
    }
  }

  // Fallback lists if strictly 0 outperformers/underperformers exist in narrow filter
  const winList =
    outperformers.length > 0
      ? outperformers.slice(0, 5)
      : [...items].sort((a, b) => b.latest_er - a.latest_er).slice(0, 3);
  const winIsFallback = outperformers.length === 0 && winList.length > 0;

  const winIdSet = new Set(winList.map((v) => v.video_id));
  const badList =
    underperformers.length > 0
      ? underperformers.slice(0, 5)
      : [...items]
          .filter((v) => !winIdSet.has(v.video_id))
          .sort((a, b) => a.latest_er - b.latest_er)
          .slice(0, 3);
  const badIsFallback = underperformers.length === 0 && badList.length > 0;

  // ── 4 Content-Oriented KPI Cards (Compact for Page 1 Priority) ───────────────
  let y = 30.5;
  const cardGap = 3.5;
  const cardWidth = (contentWidth - cardGap * 3) / 4;
  const cardHeight = 19.5;

  const contentKpis = [
    {
      label: 'WINNING CONTENT (OUTPERFORMER)',
      value: `${winCount} Posts (${winRate.toFixed(0)}%)`,
      sub: '>= 1.5x brand platform average',
      accent: [5, 150, 105] as [number, number, number],
      valueColor: [5, 150, 105] as [number, number, number],
    },
    {
      label: 'BAD / UNDERPERFORMER',
      value: `${badCount} Posts (${badRate.toFixed(0)}%)`,
      sub: '< 0.5x brand platform average',
      accent: [225, 29, 72] as [number, number, number],
      valueColor: [225, 29, 72] as [number, number, number],
    },
    {
      label: 'AVG ER% & MEDIAN VIEWS',
      value: `${formatPercent(avgEr, 2)} ER`,
      sub: `Median ${formatCompactNumber(medianViews)} · Avg ${formatCompactNumber(avgViews)} views`,
      accent: [37, 99, 235] as [number, number, number],
      valueColor: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'TOP WINNING FORMAT',
      value: sanitizePdfText(topFormat, 24),
      sub: `Total ${items.length} posts evaluated in scope`,
      accent: [124, 58, 237] as [number, number, number],
      valueColor: [15, 23, 42] as [number, number, number],
    },
  ];

  contentKpis.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFillColor(...card.accent);
    doc.roundedRect(x, y, cardWidth, 1.3, 0.6, 0.6, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 3.5, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...card.valueColor);
    doc.text(card.value, x + 3.5, y + 12.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(card.sub, 40), x + 3.5, y + 17);
  });

  y += cardHeight + 6;

  // Helper to render Win or Bad table with clickable Go To Link pill
  const renderAuditTable = (
    title: string,
    list: VideoWithAnalytics[],
    headColor: [number, number, number],
    emptyMessage: string,
    startY: number,
  ): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...headColor);
    doc.text(title, margin, startY);

    const rows = list.map((v, idx) => {
      const isIg = v.platform === 'instagram';
      const isStatic = v.content_type === 'image' || v.content_type === 'carousel';
      const ratio = getRelativeRatio(v);
      const captionWithTag = v.is_ad
        ? `[ADS] ${sanitizePdfText(v.caption, 60)}`
        : sanitizePdfText(v.caption, 66);
      return [
        String(idx + 1),
        sanitizePdfText(v.brand_name, 16),
        `${isIg ? 'IG' : 'TT'} · ${v.content_type}`,
        captionWithTag,
        formatDateShort(v.published_at),
        isStatic ? '—' : formatCompactNumber(v.latest_views),
        formatCompactNumber(v.latest_likes),
        formatCompactNumber(v.latest_comments),
        isIg
          ? '—'
          : `${formatCompactNumber(v.latest_saves)} / ${formatCompactNumber(v.latest_shares)}`,
        `${formatPercent(v.latest_er, 2)}${v.erBasis === 'followers' ? ' (F)' : ''}`,
        formatRatio(ratio),
        '', // Rendered as clickable pill button in didDrawCell
      ];
    });

    const LINK_COL_INDEX = 11;

    autoTable(doc, {
      startY: startY + 2.5,
      margin: { left: margin, right: margin, bottom: 14 },
      head: [
        [
          '#',
          'Brand',
          'Format',
          'Caption / Hook',
          'Date',
          'Views',
          'Likes',
          'Cmts',
          'Save / Share',
          'ER%',
          'vs Avg',
          'Link',
        ],
      ],
      body:
        rows.length > 0
          ? rows
          : [['—', '', '', emptyMessage, '', '', '', '', '', '', '', '']],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: 2,
        minCellHeight: 8.2,
        valign: 'middle',
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: headColor,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.4,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 7.5 },
        1: { cellWidth: 25, fontStyle: 'bold' },
        2: { cellWidth: 20 },
        3: { cellWidth: 78 },
        4: { cellWidth: 20 },
        5: { halign: 'right', fontStyle: 'bold', cellWidth: 17 },
        6: { halign: 'right', cellWidth: 15 },
        7: { halign: 'right', cellWidth: 13 },
        8: { halign: 'right', cellWidth: 20 },
        9: { halign: 'right', fontStyle: 'bold', textColor: [29, 78, 216], cellWidth: 19 },
        10: { halign: 'center', fontStyle: 'bold', textColor: headColor, cellWidth: 14.5 },
        11: { halign: 'center', cellWidth: 24 },
      },
      didDrawCell: (hookData) => {
        if (
          hookData.section === 'body' &&
          hookData.column.index === LINK_COL_INDEX &&
          rows.length > 0
        ) {
          const item = list[hookData.row.index];
          if (item?.video_url) {
            drawClickableLinkButton(doc, hookData.cell, item.video_url);
          }
        }
      },
    });

    return getLastAutoTableY(doc, startY + 35);
  };

  // ── Page 1 Priority Section 1: WINNING CONTENT ───────────────────────────────
  const winTitle = winIsFallback
    ? `1. WINNING CONTENT — Top ${winList.length} Highest ER% Posts (No >=1.5x Outperformer in Filter)`
    : `1. WINNING CONTENT (WIN · Outperformers >= 1.5x Brand Avg — Top ${winList.length} of ${winCount})`;
  y = renderAuditTable(
    winTitle,
    winList,
    [5, 150, 105], // emerald-600
    'No winning content in selected filters',
    y,
  );

  y += 6.5;

  // ── Page 1 Priority Section 2: BAD / UNDERPERFORMING CONTENT ─────────────────
  if (y > pageHeight - 46) {
    doc.addPage();
    y = 16;
  }

  const badTitle = badIsFallback
    ? `2. BAD / LOWEST PERFORMING CONTENT — Bottom ${badList.length} Posts to Review`
    : `2. BAD CONTENT (UNDERPERFORMER < 0.5x Brand Avg — Bottom ${badList.length} of ${badCount})`;
  renderAuditTable(
    badTitle,
    badList,
    [225, 29, 72], // rose-600
    'No underperforming content in selected filters',
    y,
  );

  // ── Page 2+: FULL CONTENT DIRECTORY WITH CLICKABLE GO TO LINK BUTTONS ────────
  doc.addPage();
  const dirStartY = 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `3. Full Content Directory (${items.length} Posts) — Click "Go To Link" to Open Original Post`,
    margin,
    dirStartY,
  );

  const fullRows = items.map((v, idx) => {
    const isIg = v.platform === 'instagram';
    const isStatic = v.content_type === 'image' || v.content_type === 'carousel';
    const baseVerdict =
      v.performanceTier === 'outperformer'
        ? 'WIN'
        : v.performanceTier === 'underperformer'
          ? 'BAD'
          : 'NORMAL';
    const verdict = v.is_ad ? `${baseVerdict} · ADS` : baseVerdict;
    return [
      String(idx + 1),
      verdict,
      sanitizePdfText(v.brand_name, 16),
      `${isIg ? 'IG' : 'TT'} · ${v.content_type}`,
      sanitizePdfText(v.caption, 56),
      formatDateShort(v.published_at),
      isStatic ? '—' : formatDuration(v.duration_sec),
      isStatic ? '—' : formatCompactNumber(v.latest_views),
      isStatic || v.views_delta === null || v.views_delta === undefined
        ? '—'
        : formatSignedNumber(v.views_delta),
      formatCompactNumber(v.latest_likes),
      formatCompactNumber(v.latest_comments),
      isIg ? '—' : formatCompactNumber(v.latest_saves),
      isIg ? '—' : formatCompactNumber(v.latest_shares),
      `${formatPercent(v.latest_er, 2)}${v.erBasis === 'followers' ? ' (F)' : ''}`,
      '', // Clickable Go To Link button
    ];
  });

  const FULL_LINK_COL_INDEX = 14;

  autoTable(doc, {
    startY: dirStartY + 3.5,
    margin: { left: margin, right: margin, bottom: 15 },
    head: [
      [
        '#',
        'Status',
        'Brand',
        'Format',
        'Caption',
        'Date',
        'Dur',
        'Views',
        'Delta',
        'Likes',
        'Cmts',
        'Saves',
        'Shares',
        'ER%',
        'Link',
      ],
    ],
    body:
      fullRows.length > 0
        ? fullRows
        : [['—', '', '', '', 'No content matched the active filters', '', '', '', '', '', '', '', '', '', '']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: 1.8,
      minCellHeight: 8,
      valign: 'middle',
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 7 },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 14.5 },
      2: { cellWidth: 22, fontStyle: 'bold' },
      3: { cellWidth: 18 },
      4: { cellWidth: 55 },
      5: { cellWidth: 18 },
      6: { halign: 'center', cellWidth: 10 },
      7: { halign: 'right', fontStyle: 'bold', cellWidth: 15.5 },
      8: { halign: 'right', cellWidth: 14 },
      9: { halign: 'right', cellWidth: 13.5 },
      10: { halign: 'right', cellWidth: 11.5 },
      11: { halign: 'right', cellWidth: 12.5 },
      12: { halign: 'right', cellWidth: 12.5 },
      13: { halign: 'right', fontStyle: 'bold', textColor: [29, 78, 216], cellWidth: 17 },
      14: { halign: 'center', cellWidth: 23 },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 1) {
        const val = String(hookData.cell.raw ?? '');
        if (val.startsWith('WIN')) {
          hookData.cell.styles.textColor = [5, 150, 105];
          hookData.cell.styles.fillColor = [236, 253, 245];
        } else if (val.startsWith('BAD')) {
          hookData.cell.styles.textColor = [225, 29, 72];
          hookData.cell.styles.fillColor = [255, 241, 242];
        } else if (val.includes('ADS')) {
          hookData.cell.styles.textColor = [180, 83, 9];
          hookData.cell.styles.fillColor = [254, 243, 199];
        } else {
          hookData.cell.styles.textColor = [100, 116, 139];
        }
      }
      if (hookData.section === 'body' && hookData.column.index === 8) {
        const val = String(hookData.cell.raw ?? '');
        if (val.startsWith('+')) {
          hookData.cell.styles.textColor = [5, 150, 105];
        }
      }
    },
    didDrawCell: (hookData) => {
      if (
        hookData.section === 'body' &&
        hookData.column.index === FULL_LINK_COL_INDEX &&
        fullRows.length > 0
      ) {
        const item = items[hookData.row.index];
        if (item?.video_url) {
          drawClickableLinkButton(doc, hookData.cell, item.video_url);
        }
      }
    },
  });

  // ── Footer on Every Page ─────────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Brand Social Pulse · Content Performance Snapshot (WIN >= 1.5x avg · BAD < 0.5x avg · Clickable Links Enabled)',
      margin,
      pageHeight - 5.5,
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 5.5,
      { align: 'right' },
    );
  }

  const brandSlug =
    filters.brandIds.length === 1 && selectedBrands[0]
      ? `${selectedBrands[0].tiktok_username}_`
      : '';
  const platSlug = filters.platform !== 'all' ? `${filters.platform}_` : '';
  const filename = `content-snapshot_${platSlug}${brandSlug}${filters.from}_to_${filters.to}.pdf`;
  doc.save(filename);
  return filename;
}
