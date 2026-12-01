import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

/**
 * Open311 GeoReport v2 service request shape as returned by the St. Louis API.
 * Note: the API returns ALL-CAPS field names.
 */
export interface Open311Request {
  SERVICE_REQUEST_ID: number | string;
  STATUS: string;
  STATUS_NOTES?: string;
  SERVICE_NAME?: string;
  SERVICE_CODE?: number | string;
  DESCRIPTION?: string;
  AGENCY_RESPONSIBLE?: string;
  SERVICE_NOTICE?: string;
  REQUESTED_DATETIME?: string;
  UPDATED_DATETIME?: string;
  EXPECTED_DATETIME?: string;
  ADDRESS?: string;
  ADDRESS_ID?: string;
  ZIPCODE?: string;
  /** Web Mercator Easting (SRX) — mislabeled by the API */
  LAT?: number | string;
  /** Web Mercator Northing (SRY) — mislabeled by the API */
  LONG?: number | string;
}

const WINDOW_DAYS = 89; // stay under the 90-day API limit
/** The API silently truncates any response to this many records. */
export const API_RECORD_CAP = 1000;
/** Stop splitting a capped window once it's this short, to avoid unbounded recursion. */
const MIN_SPLIT_MS = 60 * 60 * 1000; // 1 hour

@Injectable()
export class CsbApiService {
  private readonly logger = new Logger(CsbApiService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {
    this.baseUrl = this.config.getOrThrow<string>('CSB_API_BASE_URL');
    this.apiKey = this.config.getOrThrow<string>('CSB_API_KEY');
  }

  /**
   * Fetch all service requests between two dates. The range is walked in
   * 89-day windows (the API's 90-day limit), and any window that comes back
   * at the API's 1,000-record cap is split in half and re-fetched until each
   * piece is under the cap. Records are de-duplicated by SERVICE_REQUEST_ID,
   * since adjacent windows share their boundary instant.
   */
  async fetchSince(from: Date, to: Date = new Date()): Promise<Open311Request[]> {
    const all: Open311Request[] = [];
    let windowStart = new Date(from);

    while (windowStart < to) {
      const windowEnd = new Date(windowStart);
      windowEnd.setDate(windowEnd.getDate() + WINDOW_DAYS);
      if (windowEnd > to) windowEnd.setTime(to.getTime());

      const batch = await this.fetchRangeUnderCap(windowStart, windowEnd);
      all.push(...batch);

      this.logger.log(
        `Fetched ${batch.length} records for ${fmtDate(windowStart)} → ${fmtDate(windowEnd)}`,
      );

      // Next window starts exactly where this one ended, so no time is skipped.
      windowStart = new Date(windowEnd);
    }

    return dedupeById(all);
  }

  /**
   * Fetches [start, end]. If the response hits API_RECORD_CAP it was truncated,
   * so the range is split in half and each half fetched recursively.
   */
  private async fetchRangeUnderCap(start: Date, end: Date): Promise<Open311Request[]> {
    const batch = await this.fetchWindow(start, end);
    if (batch.length < API_RECORD_CAP) return batch;

    const spanMs = end.getTime() - start.getTime();
    if (spanMs <= MIN_SPLIT_MS) {
      this.logger.warn(
        `Window ${start.toISOString()} → ${end.toISOString()} still returned ${batch.length} ` +
          `records (the API cap) at the minimum split size; some records in it may be missing`,
      );
      return batch;
    }

    const midpoint = new Date(start.getTime() + Math.floor(spanMs / 2));
    const firstHalf = await this.fetchRangeUnderCap(start, midpoint);
    const secondHalf = await this.fetchRangeUnderCap(midpoint, end);
    return [...firstHalf, ...secondHalf];
  }

  private async fetchWindow(start: Date, end: Date): Promise<Open311Request[]> {
    const url = `${this.baseUrl}/requests.json`;
    const params = {
      api_key: this.apiKey,
      start_date: start.toISOString(),
      end_date: end.toISOString(),
    };

    try {
      const response = await firstValueFrom(
        this.http.get<Open311Request[]>(url, { params }),
      );
      return Array.isArray(response.data) ? response.data : [];
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`API request failed (${fmtDate(start)}–${fmtDate(end)}): ${msg}`);
      return [];
    }
  }
}

/** Keeps the first occurrence of each SERVICE_REQUEST_ID; records without an ID pass through. */
function dedupeById(records: Open311Request[]): Open311Request[] {
  const seenIds = new Set<string>();
  return records.filter((record) => {
    if (record.SERVICE_REQUEST_ID == null || record.SERVICE_REQUEST_ID === '') return true;
    const id = String(record.SERVICE_REQUEST_ID);
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    return true;
  });
}

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
