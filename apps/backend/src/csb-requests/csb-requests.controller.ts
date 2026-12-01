import {
  Controller,
  Get,
  Post,
  Query,
  ParseIntPipe,
  DefaultValuePipe,
  HttpCode,
  BadRequestException,
} from '@nestjs/common';
import { CsbRequestsService } from './csb-requests.service';
import { CsbSyncService } from '../csb-api/csb-sync.service';
import type { CsbRequestSearchParams } from '@org/types';

@Controller('csb-requests')
export class CsbRequestsController {
  constructor(
    private readonly csbRequestsService: CsbRequestsService,
    private readonly syncService: CsbSyncService,
  ) {}

  /**
   * GET /api/csb-requests
   * Search and filter CSB requests with optional pagination.
   */
  @Get()
  search(
    @Query('keyword') keyword?: string,
    @Query('neighborhood') neighborhood?: string,
    @Query('ward') ward?: string,
    @Query('status') status?: string,
    @Query('group') group?: string,
    @Query('problemCode') problemCode?: string,
    @Query('year', new DefaultValuePipe(0), ParseIntPipe) yearRaw = 0,
    @Query('month', new DefaultValuePipe(0), ParseIntPipe) monthRaw = 0,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('pageSize', new DefaultValuePipe(25), ParseIntPipe) pageSize = 25,
  ) {
    const params: CsbRequestSearchParams = {
      keyword,
      neighborhood,
      ward,
      status,
      group,
      problemCode,
      year: yearRaw || undefined,
      month: monthRaw || undefined,
      dateFrom,
      dateTo,
      page,
      pageSize: Math.min(pageSize, 100),
    };
    return this.csbRequestsService.search(params);
  }

  /**
   * GET /api/csb-requests/stats/monthly
   * Returns request counts grouped by year and month.
   */
  @Get('stats/monthly')
  getMonthlyStats(@Query('neighborhood') neighborhood?: string) {
    return this.csbRequestsService.getMonthlyStats(neighborhood);
  }

  /**
   * GET /api/csb-requests/filters
   * Returns unique values for each filterable field.
   */
  @Get('filters')
  getFilterOptions() {
    return this.csbRequestsService.getFilterOptions();
  }

  /**
   * GET /api/csb-requests/map-points
   * Returns request locations as WGS84 lat/lng points for the map view,
   * with optional filters. Rows with unrecoverable coordinates are excluded.
   * Always scoped to one month: omitted (or 0) year/month default to the
   * current UTC year/month (decision-008).
   */
  @Get('map-points')
  getMapPoints(
    @Query('neighborhood') neighborhood?: string,
    @Query('ward') ward?: string,
    @Query('status') status?: string,
    @Query('group') group?: string,
    @Query('problemCode') problemCode?: string,
    @Query('year', new DefaultValuePipe(0), ParseIntPipe) yearRaw = 0,
    @Query('month', new DefaultValuePipe(0), ParseIntPipe) monthRaw = 0,
  ) {
    return this.csbRequestsService.getMapPoints({
      neighborhood,
      ward,
      status,
      group,
      problemCode,
      year: yearRaw || undefined,
      month: monthRaw || undefined,
    });
  }

  /**
   * GET /api/csb-requests/stats/by-group
   * Returns request counts grouped by problem group, with optional filters.
   */
  @Get('stats/by-group')
  getGroupStats(
    @Query('neighborhood') neighborhood?: string,
    @Query('year', new DefaultValuePipe(0), ParseIntPipe) yearRaw = 0,
    @Query('month', new DefaultValuePipe(0), ParseIntPipe) monthRaw = 0,
  ) {
    return this.csbRequestsService.getGroupStats(
      neighborhood,
      yearRaw || undefined,
      monthRaw || undefined,
    );
  }

  /**
   * POST /api/csb-requests/sync
   * Triggers a manual sync from the St. Louis CSB API into SQLite.
   * Optional `from` (ISO date, e.g. 2026-10-19) re-syncs from that date instead
   * of from the newest record — used to backfill gaps.
   */
  @Post('sync')
  @HttpCode(200)
  async sync(@Query('from') from?: string) {
    if (from === undefined || from === '') {
      return this.syncService.sync();
    }
    const fromDate = new Date(from);
    if (Number.isNaN(fromDate.getTime())) {
      throw new BadRequestException(
        `Invalid "from" query parameter "${from}": expected an ISO date such as 2026-10-19`,
      );
    }
    if (fromDate.getTime() > Date.now()) {
      throw new BadRequestException(
        `Invalid "from" query parameter "${from}": date is in the future`,
      );
    }
    return this.syncService.sync(fromDate);
  }

  /**
   * POST /api/csb-requests/backfill-neighborhoods
   * Fills in missing neighborhood codes for records that have srx/sry coordinates.
   */
  @Post('backfill-neighborhoods')
  @HttpCode(200)
  backfillNeighborhoods() {
    const updated = this.csbRequestsService.backfillNeighborhoods();
    return { updated };
  }
}
