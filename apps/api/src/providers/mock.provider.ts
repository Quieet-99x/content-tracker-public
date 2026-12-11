import type { ContentType } from '@tiktok-workspace/shared';
import type {
  ITikTokDataProvider,
  NormalizedProfileData,
  NormalizedSyncPayload,
  NormalizedVideoData,
} from './provider.interface';

export interface MockBrandSeed {
  brand_name: string;
  tiktok_username: string;
  instagram_username: string;
  bio: string;
  verified: boolean;
  accentFrom: string;
  accentTo: string;
  baseFollowers: number;
  followerStep: number;
  baseTotalLikes: number;
  likesStep: number;
  baseTotalVideos: number;
  following: number;
  igBaseFollowers: number;
  igFollowerStep: number;
  igBasePosts: number;
  igFollowing: number;
  videoTemplates: Array<{
    slug: string;
    caption: string;
    duration_sec: number;
    music_name: string;
    music_author: string;
    hashtags: string[];
    daysAgoPublished: number;
    baseViews: number;
    erFactor: number;
    saveRatio: number;
    shareRatio: number;
  }>;
  igPostTemplates: Array<{
    slug: string;
    content_type: Exclude<ContentType, 'video'>;
    caption: string;
    duration_sec: number;
    hashtags: string[];
    daysAgoPublished: number;
    baseViews: number;
    baseLikes: number;
    baseComments: number;
  }>;
}

function makeSvgDataUrl(label: string, from: string, to: string, sub: string): string {
  const safeLabel = label.replace(/[<>&"]/g, '');
  const safeSub = sub.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480" viewBox="0 0 360 480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="360" height="480" fill="url(#g)"/><circle cx="290" cy="95" r="72" fill="rgba(255,255,255,0.12)"/><circle cx="70" cy="390" r="95" fill="rgba(255,255,255,0.09)"/><text x="28" y="210" fill="#ffffff" font-family="system-ui,sans-serif" font-size="26" font-weight="700">${safeLabel}</text><text x="28" y="246" fill="rgba(255,255,255,0.85)" font-family="system-ui,sans-serif" font-size="16">${safeSub}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeAvatarSvg(initials: string, from: string, to: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="128" height="128" rx="64" fill="url(#a)"/><text x="64" y="75" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-size="44" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const MOCK_BRAND_SEEDS: MockBrandSeed[] = [
  {
    brand_name: 'Kopi Nusantara',
    tiktok_username: 'kopinusantara.id',
    instagram_username: 'kopinusantara.official',
    bio: 'Fresh roasted Indonesian specialty coffee daily. Grab your morning boost!',
    verified: true,
    accentFrom: '#7c2d12',
    accentTo: '#d97706',
    baseFollowers: 184200,
    followerStep: 6850,
    baseTotalLikes: 2840000,
    likesStep: 145000,
    baseTotalVideos: 312,
    following: 48,
    igBaseFollowers: 142500,
    igFollowerStep: 4250,
    igBasePosts: 684,
    igFollowing: 92,
    videoTemplates: [
      {
        slug: 'kn-01',
        caption: 'POV: Barista shift pagi bikin 100 cup Oat Aren Latte dalam 20 menit #kopinusantara #baristalife #fyp',
        duration_sec: 28,
        music_name: 'Morning Brew Lofi',
        music_author: 'LoFi Jakarta',
        hashtags: ['kopinusantara', 'baristalife', 'fyp'],
        daysAgoPublished: 1,
        baseViews: 198000,
        erFactor: 0.118,
        saveRatio: 0.024,
        shareRatio: 0.015,
      },
      {
        slug: 'kn-02',
        caption: 'Menu rahasia yang cuma anak kantor tau: Espresso Matcha Fusion #secretmenu #coffeehack',
        duration_sec: 14,
        music_name: 'Espresso Speed Up',
        music_author: 'Viral Audio Lab',
        hashtags: ['secretmenu', 'coffeehack', 'matcha'],
        daysAgoPublished: 2,
        baseViews: 312000,
        erFactor: 0.142,
        saveRatio: 0.036,
        shareRatio: 0.021,
      },
      {
        slug: 'kn-03',
        caption: 'ASMR tuang es batu & cold brew 18 jam extraction #asmrcoffee #coldbrew',
        duration_sec: 12,
        music_name: 'Original Sound - Kopi Nusantara',
        music_author: 'kopinusantara.id',
        hashtags: ['asmrcoffee', 'coldbrew', 'satisfying'],
        daysAgoPublished: 4,
        baseViews: 145000,
        erFactor: 0.095,
        saveRatio: 0.018,
        shareRatio: 0.009,
      },
      {
        slug: 'kn-04',
        caption: 'Behind the scenes roasting beans Gayo Aceh batch baru minggu ini #specialtycoffee #gayo',
        duration_sec: 68,
        music_name: 'Warm Acoustic Groove',
        music_author: 'Indie Folk ID',
        hashtags: ['specialtycoffee', 'gayo', 'roastery'],
        daysAgoPublished: 5,
        baseViews: 62000,
        erFactor: 0.064,
        saveRatio: 0.011,
        shareRatio: 0.006,
      },
      {
        slug: 'kn-05',
        caption: 'Challenge tebak harga kopi blind test bareng customer random di SCBD! #blindtest #scbd',
        duration_sec: 47,
        music_name: 'Upbeat Funk Pop',
        music_author: 'Studio Beat',
        hashtags: ['blindtest', 'scbd', 'challenge'],
        daysAgoPublished: 7,
        baseViews: 254000,
        erFactor: 0.129,
        saveRatio: 0.019,
        shareRatio: 0.024,
      },
      {
        slug: 'kn-06',
        caption: 'Promo Payday Buy 1 Get 1 khusus jam 2-5 sore hari ini aja! #promokopi #payday',
        duration_sec: 11,
        music_name: 'Payday Vibe',
        music_author: 'DJ Sunset',
        hashtags: ['promokopi', 'payday', 'diskon'],
        daysAgoPublished: 8,
        baseViews: 89000,
        erFactor: 0.072,
        saveRatio: 0.022,
        shareRatio: 0.018,
      },
      {
        slug: 'kn-07',
        caption: '3 kesalahan bikin V60 di rumah yang bikin kopi jadi terlalu pahit #manualbrew #tips',
        duration_sec: 54,
        music_name: 'Chill Jazz Piano',
        music_author: 'Cafe Trio',
        hashtags: ['manualbrew', 'tips', 'v60'],
        daysAgoPublished: 10,
        baseViews: 168000,
        erFactor: 0.135,
        saveRatio: 0.044,
        shareRatio: 0.016,
      },
      {
        slug: 'kn-08',
        caption: 'Unboxing cup tumbler edisi kolaborasi lokal yang langsung sold out #merch #tumbler',
        duration_sec: 32,
        music_name: 'Aesthetic Pop Loop',
        music_author: 'Creator Sounds',
        hashtags: ['merch', 'tumbler', 'unboxing'],
        daysAgoPublished: 12,
        baseViews: 119000,
        erFactor: 0.088,
        saveRatio: 0.017,
        shareRatio: 0.011,
      },
      {
        slug: 'kn-09',
        caption: 'Tour outlet baru di Bandung yang estetik banget buat WFC seharian #wfcbandung #cafehopping',
        duration_sec: 41,
        music_name: 'Sunday Stroll',
        music_author: 'Lofi Beats',
        hashtags: ['wfcbandung', 'cafehopping', 'bandung'],
        daysAgoPublished: 14,
        baseViews: 176000,
        erFactor: 0.112,
        saveRatio: 0.031,
        shareRatio: 0.019,
      },
      {
        slug: 'kn-10',
        caption: 'Kenapa susu oat bikin rasa espresso makin creamy? Ini penjelasannya #oatmilk #edukasi',
        duration_sec: 74,
        music_name: 'Soft Corporate Lo-Fi',
        music_author: 'Audio Works',
        hashtags: ['oatmilk', 'edukasi', 'barista'],
        daysAgoPublished: 16,
        baseViews: 48000,
        erFactor: 0.059,
        saveRatio: 0.014,
        shareRatio: 0.005,
      },
      {
        slug: 'kn-11',
        caption: 'Rating 5 menu paling best seller dari yang paling manis sampai strong #tierlist #kopi',
        duration_sec: 36,
        music_name: 'Trending Pop Hook',
        music_author: 'Hit Factory',
        hashtags: ['tierlist', 'kopi', 'rekomendasi'],
        daysAgoPublished: 18,
        baseViews: 221000,
        erFactor: 0.121,
        saveRatio: 0.029,
        shareRatio: 0.017,
      },
      {
        slug: 'kn-12',
        caption: 'Cerita petani kopi Flores di balik biji single origin bulan ini #petanikopi #flores',
        duration_sec: 82,
        music_name: 'Acoustic Documentary',
        music_author: 'Nusantara Strings',
        hashtags: ['petanikopi', 'flores', 'singleorigin'],
        daysAgoPublished: 21,
        baseViews: 53000,
        erFactor: 0.078,
        saveRatio: 0.013,
        shareRatio: 0.009,
      },
    ],
    igPostTemplates: [
      { slug: 'kn-ig-01', content_type: 'reel', caption: 'Latte art tulip 15 detik buat nemenin pagi kamu #kopinusantara #reels', duration_sec: 15, hashtags: ['kopinusantara', 'reels'], daysAgoPublished: 1, baseViews: 128000, baseLikes: 11200, baseComments: 310 },
      { slug: 'kn-ig-02', content_type: 'carousel', caption: 'Swipe untuk panduan pairing pastry + kopi sesuai mood kerja hari ini #coffeejournal #carousel', duration_sec: 0, hashtags: ['coffeejournal', 'carousel'], daysAgoPublished: 2, baseViews: 0, baseLikes: 9400, baseComments: 280 },
      { slug: 'kn-ig-03', content_type: 'image', caption: 'New seasonal cup: Salted Caramel Oat Cold Brew resmi hadir di seluruh outlet! #newmenu', duration_sec: 0, hashtags: ['newmenu', 'coldbrew'], daysAgoPublished: 4, baseViews: 0, baseLikes: 6850, baseComments: 190 },
      { slug: 'kn-ig-04', content_type: 'reel', caption: 'Tour Roastery Kopi Nusantara Jakarta — aroma fresh roast tiap Selasa #roastery #igreels', duration_sec: 32, hashtags: ['roastery', 'igreels'], daysAgoPublished: 6, baseViews: 95000, baseLikes: 7400, baseComments: 210 },
      { slug: 'kn-ig-05', content_type: 'carousel', caption: '5 Spot WFC paling nyaman di outlet Bandung & Kemang (Slide 4 ada colokan tiap meja!) #wfc', duration_sec: 0, hashtags: ['wfc', 'coffeeshop'], daysAgoPublished: 8, baseViews: 0, baseLikes: 12400, baseComments: 420 },
      { slug: 'kn-ig-06', content_type: 'reel', caption: 'Behind the recipe: kenapa gula aren organik bikin aftertaste lebih clean #barista #aren', duration_sec: 24, hashtags: ['barista', 'aren'], daysAgoPublished: 10, baseViews: 164000, baseLikes: 15800, baseComments: 460 },
      { slug: 'kn-ig-07', content_type: 'image', caption: 'Weekend Mood: Es Kopi Susu + Croissant Almond hangat #weekendvibes', duration_sec: 0, hashtags: ['weekendvibes', 'pastry'], daysAgoPublished: 12, baseViews: 0, baseLikes: 4200, baseComments: 95 },
      { slug: 'kn-ig-08', content_type: 'carousel', caption: 'Infografis: Perbedaan Arabika Gayo, Toraja, dan Flores Bajawa #singleorigin #edukasi', duration_sec: 0, hashtags: ['singleorigin', 'edukasi'], daysAgoPublished: 14, baseViews: 0, baseLikes: 10900, baseComments: 330 },
      { slug: 'kn-ig-09', content_type: 'reel', caption: 'ASMR Espresso Extraction naked portafilter 9 bar pressure #espresso #coffeeasmr', duration_sec: 13, hashtags: ['espresso', 'coffeeasmr'], daysAgoPublished: 16, baseViews: 142000, baseLikes: 13100, baseComments: 290 },
      { slug: 'kn-ig-10', content_type: 'image', caption: 'Promo Member App: Kumpulkan 5 stamp gratis 1 minuman favoritmu #loyalty', duration_sec: 0, hashtags: ['loyalty', 'promo'], daysAgoPublished: 18, baseViews: 0, baseLikes: 3100, baseComments: 72 },
      { slug: 'kn-ig-11', content_type: 'carousel', caption: 'Recap Community Cupping Session bersama 40 coffee enthusiasts #cupping', duration_sec: 0, hashtags: ['cupping', 'community'], daysAgoPublished: 20, baseViews: 0, baseLikes: 7600, baseComments: 205 },
      { slug: 'kn-ig-12', content_type: 'reel', caption: 'Quick tutorial bikin Iced Matcha Oat tanpa menggumpal di rumah #matchahack', duration_sec: 41, hashtags: ['matchahack', 'reels'], daysAgoPublished: 22, baseViews: 84000, baseLikes: 6900, baseComments: 185 },
    ],
  },
  {
    brand_name: 'Aura Skin Lab',
    tiktok_username: 'auraskinlab',
    instagram_username: 'auraskinlab.id',
    bio: 'Dermatologist-tested barrier skincare for tropical humidity. Glow without grease.',
    verified: true,
    accentFrom: '#be185d',
    accentTo: '#ec4899',
    baseFollowers: 92400,
    followerStep: 8420,
    baseTotalLikes: 1620000,
    likesStep: 210000,
    baseTotalVideos: 198,
    following: 32,
    igBaseFollowers: 168400,
    igFollowerStep: 9650,
    igBasePosts: 520,
    igFollowing: 54,
    videoTemplates: [
      {
        slug: 'as-01',
        caption: 'Test UV Camera: bedanya reapply sunscreen gel vs stick setelah 4 jam outdoor #sunscreen #uvtest #skincare',
        duration_sec: 34,
        music_name: 'Clean Girl Glow',
        music_author: 'Beauty Sounds',
        hashtags: ['sunscreen', 'uvtest', 'skincare'],
        daysAgoPublished: 1,
        baseViews: 428000,
        erFactor: 0.168,
        saveRatio: 0.052,
        shareRatio: 0.026,
      },
      {
        slug: 'as-02',
        caption: 'Skin barrier rusak gara-gara over-exfoliate? Cukup 3 step ini selama 7 hari #skinbarrier #skincaretips',
        duration_sec: 44,
        music_name: 'Soft Pink Aesthetic',
        music_author: 'Dreamy Synth',
        hashtags: ['skinbarrier', 'skincaretips', 'ceramide'],
        daysAgoPublished: 3,
        baseViews: 285000,
        erFactor: 0.154,
        saveRatio: 0.049,
        shareRatio: 0.019,
      },
      {
        slug: 'as-03',
        caption: 'Texture shot Gel Moisturizer yang langsung melt dalam 3 detik #texturetuesday #moisturizer',
        duration_sec: 11,
        music_name: 'Sparkle Pop',
        music_author: 'K-Pop Instrumental',
        hashtags: ['texturetuesday', 'moisturizer', 'glowingskin'],
        daysAgoPublished: 4,
        baseViews: 194000,
        erFactor: 0.125,
        saveRatio: 0.028,
        shareRatio: 0.012,
      },
      {
        slug: 'as-04',
        caption: 'GRWM 60 detik sebelum meeting pagi pakai tinted sunscreen SPF 50 #grwm #tintedsunscreen',
        duration_sec: 56,
        music_name: 'Morning Routine Vibe',
        music_author: 'Aura Studio',
        hashtags: ['grwm', 'tintedsunscreen', 'makeup'],
        daysAgoPublished: 6,
        baseViews: 162000,
        erFactor: 0.109,
        saveRatio: 0.026,
        shareRatio: 0.013,
      },
      {
        slug: 'as-05',
        caption: 'Q&A bareng dr. Nadia: Boleh gak layer Niacinamide + Retinol sekaligus? #edukasiskincare #retinol',
        duration_sec: 72,
        music_name: 'Calm Clinic LoFi',
        music_author: 'MedAudio',
        hashtags: ['edukasiskincare', 'retinol', 'niacinamide'],
        daysAgoPublished: 7,
        baseViews: 215000,
        erFactor: 0.141,
        saveRatio: 0.047,
        shareRatio: 0.018,
      },
      {
        slug: 'as-06',
        caption: 'Before-After 14 hari pemakaian Dark Spot Serum di kulit acne-prone #acnecare #darkspot',
        duration_sec: 22,
        music_name: 'Transformation Beat',
        music_author: 'Trend Lab',
        hashtags: ['acnecare', 'darkspot', 'beforeafter'],
        daysAgoPublished: 9,
        baseViews: 348000,
        erFactor: 0.161,
        saveRatio: 0.045,
        shareRatio: 0.022,
      },
      {
        slug: 'as-07',
        caption: 'Live Lab Tour: lihat proses formulasi serum bebas fragrance & alkohol #skincarelab #cleanbeauty',
        duration_sec: 65,
        music_name: 'Modern Science Beat',
        music_author: 'Synth Studio',
        hashtags: ['skincarelab', 'cleanbeauty', 'bts'],
        daysAgoPublished: 11,
        baseViews: 78000,
        erFactor: 0.081,
        saveRatio: 0.015,
        shareRatio: 0.008,
      },
      {
        slug: 'as-08',
        caption: 'Stop pakai facial wash yang bikin kulit ketarik! Cek pH kulitmu sekarang #facialwash #phtest',
        duration_sec: 14,
        music_name: 'Alert Hook Remix',
        music_author: 'TikTok Viral',
        hashtags: ['facialwash', 'phtest', 'skincarecheck'],
        daysAgoPublished: 13,
        baseViews: 239000,
        erFactor: 0.138,
        saveRatio: 0.035,
        shareRatio: 0.021,
      },
      {
        slug: 'as-09',
        caption: 'Packing 500 bundle twin-pack flash sale bareng tim warehouse #packanorder #flashsale',
        duration_sec: 19,
        music_name: 'Fast Energetic Pop',
        music_author: 'Shop Beats',
        hashtags: ['packanorder', 'flashsale', 'smallbiz'],
        daysAgoPublished: 15,
        baseViews: 94000,
        erFactor: 0.076,
        saveRatio: 0.011,
        shareRatio: 0.007,
      },
      {
        slug: 'as-10',
        caption: 'Skincare routine malam buat kulit berminyak & pori besar cuma 4 produk #nightroutine #oilyskin',
        duration_sec: 39,
        music_name: 'Night Chill R&B',
        music_author: 'Velvet Audio',
        hashtags: ['nightroutine', 'oilyskin', 'poribesar'],
        daysAgoPublished: 17,
        baseViews: 267000,
        erFactor: 0.149,
        saveRatio: 0.046,
        shareRatio: 0.017,
      },
      {
        slug: 'as-11',
        caption: 'Review jujur 30 hari dari customer kulit sensitif #testimoni #sensitiveskin',
        duration_sec: 48,
        music_name: 'Honest Talk Guitar',
        music_author: 'Acoustic Soul',
        hashtags: ['testimoni', 'sensitiveskin', 'review'],
        daysAgoPublished: 19,
        baseViews: 112000,
        erFactor: 0.094,
        saveRatio: 0.019,
        shareRatio: 0.011,
      },
      {
        slug: 'as-12',
        caption: 'Teaser produk baru Vitamin C Glow Mist — tebak harganya di kolom komen! #newlaunch #vitaminc',
        duration_sec: 13,
        music_name: 'Hype Teaser Drop',
        music_author: 'Aura Studio',
        hashtags: ['newlaunch', 'vitaminc', 'teaser'],
        daysAgoPublished: 22,
        baseViews: 156000,
        erFactor: 0.122,
        saveRatio: 0.021,
        shareRatio: 0.014,
      },
    ],
    igPostTemplates: [
      { slug: 'as-ig-01', content_type: 'carousel', caption: 'Cheat Sheet Layering Active Ingredients: Retinol, AHA/BHA, Vitamin C & Ceramide #skincareguide', duration_sec: 0, hashtags: ['skincareguide', 'ceramide'], daysAgoPublished: 1, baseViews: 0, baseLikes: 24500, baseComments: 890 },
      { slug: 'as-ig-02', content_type: 'reel', caption: 'No whitecast test di 4 skin tone berbeda pakai Aura UV Gel SPF 50+ #sunscreen #igreels', duration_sec: 28, hashtags: ['sunscreen', 'igreels'], daysAgoPublished: 2, baseViews: 318000, baseLikes: 34200, baseComments: 920 },
      { slug: 'as-ig-03', content_type: 'image', caption: 'Minimalist shelfie: 3 produk esensial untuk skin barrier sehat di cuaca lembap #shelfie', duration_sec: 0, hashtags: ['shelfie', 'skinbarrier'], daysAgoPublished: 4, baseViews: 0, baseLikes: 11800, baseComments: 310 },
      { slug: 'as-ig-04', content_type: 'carousel', caption: 'Clinical Trial Results: 94% peserta merasakan kulit lebih calm dalam 7 hari #clinicalskincare', duration_sec: 0, hashtags: ['clinicalskincare', 'results'], daysAgoPublished: 6, baseViews: 0, baseLikes: 16200, baseComments: 470 },
      { slug: 'as-ig-05', content_type: 'reel', caption: 'POV: Tekstur moisturizer gel-cream yang langsung menyerap tanpa rasa lengket #texture', duration_sec: 12, hashtags: ['texture', 'moisturizer'], daysAgoPublished: 8, baseViews: 192000, baseLikes: 21400, baseComments: 540 },
      { slug: 'as-ig-06', content_type: 'carousel', caption: 'Mitos vs Fakta Sunscreen: Perlu reapply gak kalau seharian di kantor? #mitosfakta', duration_sec: 0, hashtags: ['mitosfakta', 'sunscreen'], daysAgoPublished: 10, baseViews: 0, baseLikes: 19800, baseComments: 630 },
      { slug: 'as-ig-07', content_type: 'image', caption: 'Giveaway Alert! Menangkan 10 full-size Barrier Kit — tag 2 bestie kamu #giveaway', duration_sec: 0, hashtags: ['giveaway', 'auraskinlab'], daysAgoPublished: 12, baseViews: 0, baseLikes: 28900, baseComments: 4120 },
      { slug: 'as-ig-08', content_type: 'reel', caption: 'Dermatologist Myth Busting bersama dr. Nadia: Pori besar bisa mengecil? #dermtips', duration_sec: 46, hashtags: ['dermtips', 'skincare'], daysAgoPublished: 14, baseViews: 245000, baseLikes: 26400, baseComments: 780 },
      { slug: 'as-ig-09', content_type: 'image', caption: 'Restock Alert! Dark Spot Serum 30ml sudah tersedia lagi di Official Store #restock', duration_sec: 0, hashtags: ['restock', 'serum'], daysAgoPublished: 16, baseViews: 0, baseLikes: 8400, baseComments: 220 },
      { slug: 'as-ig-10', content_type: 'carousel', caption: 'Panduan Skin Cycling 4 Malam untuk pemula kulit sensitif #skincycling', duration_sec: 0, hashtags: ['skincycling', 'sensitiveskin'], daysAgoPublished: 18, baseViews: 0, baseLikes: 21300, baseComments: 590 },
      { slug: 'as-ig-11', content_type: 'reel', caption: 'Night routine 30 detik anti ribet setelah seharian pakai makeup #nightroutine', duration_sec: 30, hashtags: ['nightroutine', 'reels'], daysAgoPublished: 20, baseViews: 148000, baseLikes: 14900, baseComments: 380 },
      { slug: 'as-ig-12', content_type: 'image', caption: 'Thank you for 180K+ glowing community on Instagram! #community', duration_sec: 0, hashtags: ['community', 'milestone'], daysAgoPublished: 22, baseViews: 0, baseLikes: 13200, baseComments: 410 },
    ],
  },
  {
    brand_name: 'Velo Activewear',
    tiktok_username: 'veloactive.co',
    instagram_username: 'veloactive.official',
    bio: 'Performance athleisure built for runners, lifters, and everyday movement.',
    verified: false,
    accentFrom: '#0f766e',
    accentTo: '#0284c7',
    baseFollowers: 48600,
    followerStep: 3920,
    baseTotalLikes: 780000,
    likesStep: 94000,
    baseTotalVideos: 144,
    following: 61,
    igBaseFollowers: 64200,
    igFollowerStep: 3180,
    igBasePosts: 315,
    igFollowing: 118,
    videoTemplates: [
      {
        slug: 'va-01',
        caption: 'Squat-proof test legging seamless di cahaya terang — lolos gak ya? #activewear #gymgirl #squatproof',
        duration_sec: 26,
        music_name: 'Gym Phonk Light',
        music_author: 'FitMix',
        hashtags: ['activewear', 'gymgirl', 'squatproof'],
        daysAgoPublished: 1,
        baseViews: 174000,
        erFactor: 0.132,
        saveRatio: 0.033,
        shareRatio: 0.018,
      },
      {
        slug: 'va-02',
        caption: '5K Run Club GBK Minggu pagi: outfit check bareng 80 runners! #runningclub #gbk #ootd',
        duration_sec: 35,
        music_name: 'Runners High House',
        music_author: 'Tempo DJ',
        hashtags: ['runningclub', 'gbk', 'ootd'],
        daysAgoPublished: 2,
        baseViews: 138000,
        erFactor: 0.116,
        saveRatio: 0.021,
        shareRatio: 0.022,
      },
      {
        slug: 'va-03',
        caption: 'Baju lari quick-dry diuji semprot air langsung kering dalam 10 menit #quickdry #runninggear',
        duration_sec: 14,
        music_name: 'Tech Demo Beat',
        music_author: 'Velo Audio',
        hashtags: ['quickdry', 'runninggear', 'producttest'],
        daysAgoPublished: 4,
        baseViews: 218000,
        erFactor: 0.144,
        saveRatio: 0.039,
        shareRatio: 0.021,
      },
      {
        slug: 'va-04',
        caption: 'Cara pilih sports bra sesuai intensitas olahraga: Yoga vs HIIT vs Lari #sportsbra #workouttips',
        duration_sec: 52,
        music_name: 'Clean Fitness Pop',
        music_author: 'Move Sounds',
        hashtags: ['sportsbra', 'workouttips', 'pilates'],
        daysAgoPublished: 6,
        baseViews: 164000,
        erFactor: 0.139,
        saveRatio: 0.048,
        shareRatio: 0.017,
      },
      {
        slug: 'va-05',
        caption: 'Lookbook koleksi Earth Tone Pilates yang paling ditunggu #pilatesoutfit #lookbook',
        duration_sec: 18,
        music_name: 'Minimal House Chic',
        music_author: 'Studio Vibe',
        hashtags: ['pilatesoutfit', 'lookbook', 'athleisure'],
        daysAgoPublished: 8,
        baseViews: 112000,
        erFactor: 0.104,
        saveRatio: 0.027,
        shareRatio: 0.012,
      },
      {
        slug: 'va-06',
        caption: 'Podcast pendek bareng Coach Raka: persiapan half marathon pertama dalam 8 minggu #halfmarathon #coach',
        duration_sec: 79,
        music_name: 'Ambient Focus',
        music_author: 'RunCast',
        hashtags: ['halfmarathon', 'coach', 'runningtips'],
        daysAgoPublished: 9,
        baseViews: 41000,
        erFactor: 0.071,
        saveRatio: 0.024,
        shareRatio: 0.008,
      },
      {
        slug: 'va-07',
        caption: 'Size guide jujur XS sampai XXL di 4 bentuk tubuh berbeda #sizeinclusive #tryonhaul',
        duration_sec: 43,
        music_name: 'Feel Good Indie Pop',
        music_author: 'Sunny Beats',
        hashtags: ['sizeinclusive', 'tryonhaul', 'activewear'],
        daysAgoPublished: 11,
        baseViews: 249000,
        erFactor: 0.156,
        saveRatio: 0.043,
        shareRatio: 0.025,
      },
      {
        slug: 'va-08',
        caption: 'Detail kantong HP anti-goyang di celana lari 5-inch terbaru #runningshorts #detail',
        duration_sec: 12,
        music_name: 'Snap Transition',
        music_author: 'Creator Beat',
        hashtags: ['runningshorts', 'detail', 'marathon'],
        daysAgoPublished: 13,
        baseViews: 126000,
        erFactor: 0.111,
        saveRatio: 0.026,
        shareRatio: 0.013,
      },
      {
        slug: 'va-09',
        caption: 'Tips cuci baju olahraga biar elastisitas kain awet sampai 3 tahun #laundrytips #careguide',
        duration_sec: 31,
        music_name: 'Clean Home Vibe',
        music_author: 'Life Hacks Audio',
        hashtags: ['laundrytips', 'careguide', 'athleisure'],
        daysAgoPublished: 15,
        baseViews: 187000,
        erFactor: 0.147,
        saveRatio: 0.055,
        shareRatio: 0.023,
      },
      {
        slug: 'va-10',
        caption: 'Behind the shoot campaign outdoor di Lembang jam 5 pagi #bts #photoshoot',
        duration_sec: 64,
        music_name: 'Cinematic Rise',
        music_author: 'Velo Film',
        hashtags: ['bts', 'photoshoot', 'lembang'],
        daysAgoPublished: 17,
        baseViews: 36000,
        erFactor: 0.062,
        saveRatio: 0.01,
        shareRatio: 0.006,
      },
      {
        slug: 'va-11',
        caption: '1 jaket windbreaker dipakai untuk 3 look: Gym, Coffee Run, Travel #stylingtips #windbreaker',
        duration_sec: 29,
        music_name: 'Fashion Edit Beat',
        music_author: 'Style Loops',
        hashtags: ['stylingtips', 'windbreaker', 'capsulewardrobe'],
        daysAgoPublished: 19,
        baseViews: 149000,
        erFactor: 0.124,
        saveRatio: 0.037,
        shareRatio: 0.016,
      },
      {
        slug: 'va-12',
        caption: 'Recap Pop-Up Booth Velo di Car Free Day Sudirman — terima kasih semua! #cfdjakarta #community',
        duration_sec: 38,
        music_name: 'Weekend Celebration',
        music_author: 'Jakarta House',
        hashtags: ['cfdjakarta', 'community', 'recap'],
        daysAgoPublished: 21,
        baseViews: 84000,
        erFactor: 0.089,
        saveRatio: 0.015,
        shareRatio: 0.012,
      },
    ],
    igPostTemplates: [
      { slug: 'va-ig-01', content_type: 'reel', caption: 'Sunday 10K Pace Group Recap — see you next week at GBK Gate 5! #runclub #igreels', duration_sec: 22, hashtags: ['runclub', 'igreels'], daysAgoPublished: 1, baseViews: 98000, baseLikes: 8400, baseComments: 230 },
      { slug: 'va-ig-02', content_type: 'carousel', caption: 'Earth Tone Pilates Drop: 6 warna baru resmi meluncur jam 12.00 WIB #lookbook #pilates', duration_sec: 0, hashtags: ['lookbook', 'pilates'], daysAgoPublished: 3, baseViews: 0, baseLikes: 7200, baseComments: 290 },
      { slug: 'va-ig-03', content_type: 'image', caption: 'Built for sweat, styled for coffee runs. Windbreaker Ultralight V2 #athleisure', duration_sec: 0, hashtags: ['athleisure', 'running'], daysAgoPublished: 5, baseViews: 0, baseLikes: 4300, baseComments: 112 },
      { slug: 'va-ig-04', content_type: 'carousel', caption: 'Size & Fit Comparison: Compression Shorts 5-inch vs 7-inch #sizeguide', duration_sec: 0, hashtags: ['sizeguide', 'runningshorts'], daysAgoPublished: 7, baseViews: 0, baseLikes: 6150, baseComments: 185 },
      { slug: 'va-ig-05', content_type: 'reel', caption: 'Quick-dry fabric lab demo: ringan 110gsm tetap breathable #runninggear', duration_sec: 14, hashtags: ['runninggear', 'demo'], daysAgoPublished: 9, baseViews: 132000, baseLikes: 11600, baseComments: 310 },
      { slug: 'va-ig-06', content_type: 'image', caption: 'Schedule Velo Run Club Bulan Ini — Jakarta, Bandung & Surabaya #community', duration_sec: 0, hashtags: ['community', 'runningclub'], daysAgoPublished: 11, baseViews: 0, baseLikes: 5100, baseComments: 198 },
      { slug: 'va-ig-07', content_type: 'carousel', caption: '5 Stretching wajib setelah long run biar betis gak tegang #recovery #runningtips', duration_sec: 0, hashtags: ['recovery', 'runningtips'], daysAgoPublished: 13, baseViews: 0, baseLikes: 8900, baseComments: 264 },
      { slug: 'va-ig-08', content_type: 'reel', caption: '3 cara styling oversized gym tee dari studio ke brunch #styling #reels', duration_sec: 27, hashtags: ['styling', 'reels'], daysAgoPublished: 15, baseViews: 87000, baseLikes: 7300, baseComments: 176 },
      { slug: 'va-ig-09', content_type: 'image', caption: 'Detail reflective logo untuk lari malam lebih aman #nightrun', duration_sec: 0, hashtags: ['nightrun', 'detail'], daysAgoPublished: 17, baseViews: 0, baseLikes: 3200, baseComments: 74 },
      { slug: 'va-ig-10', content_type: 'carousel', caption: 'Meet Our Pace Leaders untuk Jakarta Half Marathon #pacers', duration_sec: 0, hashtags: ['pacers', 'marathon'], daysAgoPublished: 19, baseViews: 0, baseLikes: 5400, baseComments: 162 },
      { slug: 'va-ig-11', content_type: 'reel', caption: 'Behind the shoot: Lembang Dawn Trail Campaign #trailrun #bts', duration_sec: 35, hashtags: ['trailrun', 'bts'], daysAgoPublished: 21, baseViews: 62000, baseLikes: 4950, baseComments: 128 },
      { slug: 'va-ig-12', content_type: 'image', caption: 'Bundle Running Starter Pack hemat 20% khusus akhir pekan #bundle', duration_sec: 0, hashtags: ['bundle', 'activewear'], daysAgoPublished: 23, baseViews: 0, baseLikes: 2800, baseComments: 68 },
    ],
  },
];

export class MockProvider implements ITikTokDataProvider {
  readonly name = 'mock' as const;

  getBrandSeeds() {
    return MOCK_BRAND_SEEDS.map((b) => {
      const initials = b.brand_name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
      return {
        brand_name: b.brand_name,
        tiktok_username: b.tiktok_username,
        instagram_username: b.instagram_username,
        avatar_url: makeAvatarSvg(initials, b.accentFrom, b.accentTo),
        instagram_avatar_url: makeAvatarSvg(initials, '#db2777', '#7c3aed'),
      };
    });
  }

  generateSnapshotPeriods(now = new Date()): Array<{
    syncedAt: string;
    payload: NormalizedSyncPayload;
  }> {
    const periodOffsetsDays = [10, 5, 0];

    return periodOffsetsDays.map((daysAgo, periodIndex) => {
      const syncedDate = new Date(
        now.getTime() - daysAgo * 24 * 60 * 60 * 1000,
      );
      syncedDate.setUTCHours(23, 0, 0, 0);
      if (daysAgo === 0) {
        syncedDate.setTime(now.getTime());
      }
      const syncedAt = syncedDate.toISOString();

      const profiles: NormalizedProfileData[] = [];
      const videos: NormalizedVideoData[] = [];

      for (const brand of MOCK_BRAND_SEEDS) {
        const avatarUrl = makeAvatarSvg(
          brand.brand_name
            .split(' ')
            .map((w) => w[0])
            .slice(0, 2)
            .join('')
            .toUpperCase(),
          brand.accentFrom,
          brand.accentTo,
        );

        const followers =
          brand.baseFollowers +
          Math.round(brand.followerStep * periodIndex * (1 + periodIndex * 0.06));
        const totalLikes =
          brand.baseTotalLikes +
          Math.round(brand.likesStep * periodIndex * (1 + periodIndex * 0.08));
        const totalVideos = brand.baseTotalVideos + periodIndex * 3;

        profiles.push({
          platform: 'tiktok',
          username: brand.tiktok_username,
          followers,
          following: brand.following,
          total_likes: totalLikes,
          total_videos: totalVideos,
          avatar_url: avatarUrl,
          verified: brand.verified,
          bio: brand.bio,
        });

        for (let vIdx = 0; vIdx < brand.videoTemplates.length; vIdx++) {
          const tpl = brand.videoTemplates[vIdx];
          if (tpl.daysAgoPublished < daysAgo) continue;

          const pubDate = new Date(
            now.getTime() - tpl.daysAgoPublished * 24 * 60 * 60 * 1000,
          );
          pubDate.setUTCHours(10 + (vIdx % 9), (vIdx * 17) % 60, 0, 0);

          const ageAtSnapshot = Math.max(0, tpl.daysAgoPublished - daysAgo);
          const maturityFactor =
            periodIndex === 2
              ? 1
              : Math.min(0.92, 0.58 + (ageAtSnapshot / 25) * 0.34);

          const views = Math.max(1200, Math.round(tpl.baseViews * maturityFactor));
          const saves = Math.round(views * tpl.saveRatio);
          const shares = Math.round(views * tpl.shareRatio);
          const totalInteractions = Math.round(views * tpl.erFactor);
          const comments = Math.max(12, Math.round(totalInteractions * 0.055));
          const likes = Math.max(50, totalInteractions - saves - shares - comments);

          videos.push({
            video_id: `mock_${tpl.slug}`,
            platform: 'tiktok',
            content_type: 'video',
            username: brand.tiktok_username,
            caption: tpl.caption,
            video_url: `https://www.tiktok.com/@${brand.tiktok_username}/video/740000000000${vIdx + 10}`,
            cover_url: makeSvgDataUrl(
              brand.brand_name,
              brand.accentFrom,
              brand.accentTo,
              `TikTok • #${tpl.hashtags[0] ?? 'tiktok'} • ${tpl.duration_sec}s`,
            ),
            duration_sec: tpl.duration_sec,
            music_name: tpl.music_name,
            music_author: tpl.music_author,
            hashtags: tpl.hashtags,
            published_at: pubDate.toISOString(),
            views,
            likes,
            comments,
            shares,
            saves,
          });
        }
      }

      return {
        syncedAt,
        payload: {
          platform: 'tiktok',
          profiles,
          videos,
          rawItemCount: videos.length,
          profilesFetchedCount: profiles.length,
        },
      };
    });
  }

  generateInstagramSnapshotPeriods(now = new Date()): Array<{
    syncedAt: string;
    payload: NormalizedSyncPayload;
  }> {
    const periodOffsetsDays = [10, 5, 0];

    return periodOffsetsDays.map((daysAgo, periodIndex) => {
      const syncedDate = new Date(
        now.getTime() - daysAgo * 24 * 60 * 60 * 1000,
      );
      syncedDate.setUTCHours(23, 5, 0, 0);
      if (daysAgo === 0) {
        syncedDate.setTime(now.getTime());
      }
      const syncedAt = syncedDate.toISOString();

      const profiles: NormalizedProfileData[] = [];
      const videos: NormalizedVideoData[] = [];

      for (const brand of MOCK_BRAND_SEEDS) {
        const initials = brand.brand_name
          .split(' ')
          .map((w) => w[0])
          .slice(0, 2)
          .join('')
          .toUpperCase();
        const igAvatarUrl = makeAvatarSvg(initials, '#db2777', '#7c3aed');

        const followers =
          brand.igBaseFollowers +
          Math.round(brand.igFollowerStep * periodIndex * (1 + periodIndex * 0.05));
        const totalPosts = brand.igBasePosts + periodIndex * 4;

        let latestLikesSum = 0;

        for (let pIdx = 0; pIdx < brand.igPostTemplates.length; pIdx++) {
          const tpl = brand.igPostTemplates[pIdx];
          if (tpl.daysAgoPublished < daysAgo) continue;

          const pubDate = new Date(
            now.getTime() - tpl.daysAgoPublished * 24 * 60 * 60 * 1000,
          );
          pubDate.setUTCHours(9 + (pIdx % 10), (pIdx * 13) % 60, 0, 0);

          const ageAtSnapshot = Math.max(0, tpl.daysAgoPublished - daysAgo);
          const maturityFactor =
            periodIndex === 2
              ? 1
              : Math.min(0.9, 0.62 + (ageAtSnapshot / 25) * 0.28);

          const views =
            tpl.content_type === 'reel'
              ? Math.max(1500, Math.round(tpl.baseViews * maturityFactor))
              : 0;
          const likes = Math.max(100, Math.round(tpl.baseLikes * maturityFactor));
          const comments = Math.max(8, Math.round(tpl.baseComments * maturityFactor));
          latestLikesSum += likes;

          const typeLabel =
            tpl.content_type === 'reel'
              ? `IG Reel • ${tpl.duration_sec}s`
              : tpl.content_type === 'carousel'
                ? 'IG Carousel'
                : 'IG Photo';

          videos.push({
            video_id: `ig_mock_${tpl.slug}`,
            platform: 'instagram',
            content_type: tpl.content_type,
            username: brand.instagram_username,
            caption: tpl.caption,
            video_url: `https://www.instagram.com/p/MOCK${tpl.slug.replace(/-/g, '').toUpperCase()}/`,
            cover_url: makeSvgDataUrl(
              brand.brand_name,
              '#be185d',
              '#6d28d9',
              typeLabel,
            ),
            duration_sec: tpl.duration_sec,
            music_name: null,
            music_author: null,
            hashtags: tpl.hashtags,
            published_at: pubDate.toISOString(),
            views,
            likes,
            comments,
            shares: 0,
            saves: 0,
          });
        }

        profiles.push({
          platform: 'instagram',
          username: brand.instagram_username,
          followers,
          following: brand.igFollowing,
          total_likes: latestLikesSum,
          total_videos: totalPosts,
          avatar_url: igAvatarUrl,
          verified: brand.verified,
          bio: brand.bio,
        });
      }

      return {
        syncedAt,
        payload: {
          platform: 'instagram',
          profiles,
          videos,
          rawItemCount: videos.length,
          profilesFetchedCount: profiles.length,
        },
      };
    });
  }
}
