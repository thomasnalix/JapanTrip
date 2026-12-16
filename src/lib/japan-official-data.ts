/**
 * Fetches and parses REAL official Japanese government datasets (no API keys required):
 * 1. JMA (Japan Meteorological Agency) Sakura Kaika & Mankai (2021-2026 + normals):
 *    https://www.data.jma.go.jp/sakura/data/sakura003_07.html & sakura004_07.html
 * 2. JMA Kaede (Momiji) observed dates (2025-2026):
 *    https://www.data.jma.go.jp/sakura/data/phn_014.html
 * 3. Japan Tourism Agency (JTA) via e-Stat Dashboard API — Monthly overnight guest nights by prefecture:
 *    https://dashboard.e-stat.go.jp/api/1.0/Json/getData?IndicatorCode=1003010201000010000
 */

export interface JmaPhenologyStationData {
  /** Average recent observed Kaika (opening) day-of-year */
  sakuraKaikaDoy?: number;
  /** Average recent observed Mankai (full bloom) day-of-year */
  sakuraMankaiDoy?: number;
  /** Average recent observed Momiji (kaede turning) day-of-year */
  momijiDoy?: number;
}

export interface OfficialJapanDatasets {
  /** Keyed by our JAPAN_STATIONS id (tokyo, kyoto, sapporo, ...) */
  phenologyByStationId: Record<string, JmaPhenologyStationData>;
  /** Keyed by prefecture base name (e.g. "Kyoto", "Hokkai Do", "Tokyo") -> month ("01".."12") -> guest nights */
  guestNightsByPrefectureMonth: Record<string, Record<string, number>>;
  fetchedAt: string;
}

/** Map JMA Japanese station names to our station IDs */
const JMA_NAME_TO_STATION_ID: Record<string, string> = {
  石垣島: 'ishigaki',
  那覇: 'naha',
  鹿児島: 'kagoshima',
  熊本: 'kumamoto',
  長崎: 'nagasaki',
  福岡: 'fukuoka',
  広島: 'hiroshima',
  松山: 'matsuyama',
  高松: 'takamatsu',
  大阪: 'osaka',
  京都: 'kyoto',
  奈良: 'nara',
  名古屋: 'nagoya',
  静岡: 'shizuoka',
  甲府: 'fuji',
  河口湖: 'fuji',
  東京: 'tokyo',
  宇都宮: 'nikko',
  長野: 'nagano',
  高山: 'takayama',
  金沢: 'kanazawa',
  新潟: 'niigata',
  仙台: 'sendai',
  山形: 'zao',
  盛岡: 'morioka',
  青森: 'aomori',
  函館: 'hakodate',
  室蘭: 'niseko',
  札幌: 'sapporo',
  旭川: 'asahikawa',
  帯広: 'daisetsuzan',
  釧路: 'kushiro',
  稚内: 'wakkanai',
  富山: 'tateyama',
  高田: 'yuzawa',
  前橋: 'hakuba',
};

/** Standard JIS X 0401 prefecture code (01000..47000) -> GeoJSON prefecture base name */
const JIS_TO_PREFECTURE_NAME: Record<string, string> = {
  '01000': 'Hokkai Do',
  '02000': 'Aomori',
  '03000': 'Iwate',
  '04000': 'Miyagi',
  '05000': 'Akita',
  '06000': 'Yamagata',
  '07000': 'Fukushima',
  '08000': 'Ibaraki',
  '09000': 'Tochigi',
  '10000': 'Gunma',
  '11000': 'Saitama',
  '12000': 'Chiba',
  '13000': 'Tokyo',
  '14000': 'Kanagawa',
  '15000': 'Niigata',
  '16000': 'Toyama',
  '17000': 'Ishikawa',
  '18000': 'Fukui',
  '19000': 'Yamanashi',
  '20000': 'Nagano',
  '21000': 'Gifu',
  '22000': 'Shizuoka',
  '23000': 'Aichi',
  '24000': 'Mie',
  '25000': 'Shiga',
  '26000': 'Kyoto',
  '27000': 'Osaka',
  '28000': 'Hyogo',
  '29000': 'Nara',
  '30000': 'Wakayama',
  '31000': 'Tottori',
  '32000': 'Shimane',
  '33000': 'Okayama',
  '34000': 'Hiroshima',
  '35000': 'Yamaguchi',
  '36000': 'Tokushima',
  '37000': 'Kagawa',
  '38000': 'Ehime',
  '39000': 'Kochi',
  '40000': 'Fukuoka',
  '41000': 'Saga',
  '42000': 'Nagasaki',
  '43000': 'Kumamoto',
  '44000': 'Oita',
  '45000': 'Miyazaki',
  '46000': 'Kagoshima',
  '47000': 'Okinawa',
};

function monthDayToDoy(month: number, day: number): number {
  const d = new Date(Date.UTC(2025, month - 1, day));
  const start = Date.UTC(2025, 0, 0);
  return Math.floor((d.getTime() - start) / 86_400_000);
}

/** Parse JMA <pre> table (sakura003_07.html / sakura004_07.html) into stationId -> average DOY. */
function parseJmaSakuraPreTable(html: string): Record<string, number> {
  const pre = html.match(/<pre>([\s\S]*?)<\/pre>/i)?.[1] ?? '';
  const out: Record<string, number> = {};

  for (const line of pre.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const stationName = trimmed.split(/\s+/)[0];
    const stationId = JMA_NAME_TO_STATION_ID[stationName];
    if (!stationId) continue;

    // Extract all "MM DD" pairs on the line (columns: 2021..2026 + normal)
    const pairs = [...trimmed.matchAll(/\b(\d{1,2})\s+(\d{1,2})\b/g)].map(
      (m) => ({
        month: Number(m[1]),
        day: Number(m[2]),
      })
    );
    const validDoys = pairs
      .filter((p) => p.month >= 1 && p.month <= 6 && p.day >= 1 && p.day <= 31)
      .map((p) => monthDayToDoy(p.month, p.day));

    if (validDoys.length === 0) continue;
    // Prefer average of recent observed years (all except last column when >1 entries), or the normal
    const recent = validDoys.length > 1 ? validDoys.slice(0, -1) : validDoys;
    const avg = Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
    out[stationId] = avg;
  }

  return out;
}

/** Parse JMA phn_014.html (kaede momiji) HTML table into stationId -> average DOY. */
function parseJmaKaedeHtml(html: string): Record<string, number> {
  const out: Record<string, number> = {};
  const rows = [...html.matchAll(/<TR[^>]*>([\s\S]*?)<\/TR>/gi)];

  for (const match of rows) {
    const text = match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const stationName = text.split(' ')[0];
    const stationId = JMA_NAME_TO_STATION_ID[stationName];
    if (!stationId) continue;

    const dates = [...text.matchAll(/(\d{1,2})月\s*(\d{1,2})日/g)].map((m) =>
      monthDayToDoy(Number(m[1]), Number(m[2]))
    );
    if (dates.length > 0) {
      out[stationId] = Math.round(
        dates.reduce((a, b) => a + b, 0) / dates.length
      );
    }
  }

  return out;
}

interface EStatResponse {
  GET_STATS?: {
    STATISTICAL_DATA?: {
      DATA_INF?: {
        DATA_OBJ?: {
          VALUE?: {
            '@regionCode'?: string;
            '@time'?: string;
            '$'?: string;
          };
        }[];
      };
    };
  };
}

export async function fetchOfficialJapanDatasets(): Promise<OfficialJapanDatasets> {
  const phenologyByStationId: Record<string, JmaPhenologyStationData> = {};
  const guestNightsByPrefectureMonth: Record<string, Record<string, number>> =
    {};

  const targetYear = new Date().getUTCFullYear() - 1;
  const prevYear = targetYear - 1;

  const [kaikaHtml, mankaiHtml, kaedeHtml, estatPrimary, estatFallback] =
    await Promise.all([
      fetch('https://www.data.jma.go.jp/sakura/data/sakura003_07.html', {
        signal: AbortSignal.timeout(8000),
      })
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => ''),
      fetch('https://www.data.jma.go.jp/sakura/data/sakura004_07.html', {
        signal: AbortSignal.timeout(8000),
      })
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => ''),
      fetch('https://www.data.jma.go.jp/sakura/data/phn_014.html', {
        signal: AbortSignal.timeout(8000),
      })
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => ''),
      fetch(
        `https://dashboard.e-stat.go.jp/api/1.0/Json/getData?Lang=EN&IndicatorCode=1003010201000010000&Cycle=1&IsSeasonalAdjustment=1&TimeFrom=${targetYear}0100&TimeTo=${targetYear}1200`,
        { signal: AbortSignal.timeout(9000) }
      )
        .then((r) => (r.ok ? (r.json() as Promise<EStatResponse>) : null))
        .catch(() => null),
      fetch(
        `https://dashboard.e-stat.go.jp/api/1.0/Json/getData?Lang=EN&IndicatorCode=1003010201000010000&Cycle=1&IsSeasonalAdjustment=1&TimeFrom=${prevYear}0100&TimeTo=${prevYear}1200`,
        { signal: AbortSignal.timeout(9000) }
      )
        .then((r) => (r.ok ? (r.json() as Promise<EStatResponse>) : null))
        .catch(() => null),
    ]);

  if (kaikaHtml) {
    const kaika = parseJmaSakuraPreTable(kaikaHtml);
    for (const [id, doy] of Object.entries(kaika)) {
      phenologyByStationId[id] = {
        ...phenologyByStationId[id],
        sakuraKaikaDoy: doy,
      };
    }
  }

  if (mankaiHtml) {
    const mankai = parseJmaSakuraPreTable(mankaiHtml);
    for (const [id, doy] of Object.entries(mankai)) {
      phenologyByStationId[id] = {
        ...phenologyByStationId[id],
        sakuraMankaiDoy: doy,
      };
    }
  }

  if (kaedeHtml) {
    const kaede = parseJmaKaedeHtml(kaedeHtml);
    for (const [id, doy] of Object.entries(kaede)) {
      phenologyByStationId[id] = {
        ...phenologyByStationId[id],
        momijiDoy: doy,
      };
    }
  }

  const fillFromEstat = (res: EStatResponse | null, overwrite: boolean) => {
    const rows = res?.GET_STATS?.STATISTICAL_DATA?.DATA_INF?.DATA_OBJ ?? [];
    for (const row of rows) {
      const v = row.VALUE;
      if (!v) continue;
      const region = v['@regionCode'];
      const time = v['@time'];
      const num = Number(v['$']);
      if (!region || !time || !Number.isFinite(num)) continue;
      const prefName = JIS_TO_PREFECTURE_NAME[region];
      if (!prefName) continue;
      const month = time.slice(4, 6);
      if (!guestNightsByPrefectureMonth[prefName]) {
        guestNightsByPrefectureMonth[prefName] = {};
      }
      if (overwrite || guestNightsByPrefectureMonth[prefName][month] === undefined) {
        guestNightsByPrefectureMonth[prefName][month] = num;
      }
    }
  };

  // Fill N-2 first as fallback for unpublished late months, then overwrite with N-1
  fillFromEstat(estatFallback, true);
  fillFromEstat(estatPrimary, true);

  return {
    phenologyByStationId,
    guestNightsByPrefectureMonth,
    fetchedAt: new Date().toISOString(),
  };
}
