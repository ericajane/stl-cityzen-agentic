import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { CsbRequestsController } from './csb-requests.controller';
import { CsbRequestsService } from './csb-requests.service';
import { CsbSyncService } from '../csb-api/csb-sync.service';

const mockSearch = jest.fn();
const mockGetMonthlyStats = jest.fn();
const mockGetFilterOptions = jest.fn();
const mockGetGroupStats = jest.fn();
const mockGetMapPoints = jest.fn();
const mockSync = jest.fn();

describe('CsbRequestsController', () => {
  let controller: CsbRequestsController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module = await Test.createTestingModule({
      controllers: [CsbRequestsController],
      providers: [
        { provide: CsbRequestsService, useValue: { search: mockSearch, getMonthlyStats: mockGetMonthlyStats, getFilterOptions: mockGetFilterOptions, getGroupStats: mockGetGroupStats, getMapPoints: mockGetMapPoints } },
        { provide: CsbSyncService, useValue: { sync: mockSync } },
      ],
    }).compile();

    controller = module.get(CsbRequestsController);
  });

  describe('search', () => {
    it('passes string params to service', () => {
      mockSearch.mockReturnValue({ data: [], total: 0, page: 1, pageSize: 25 });

      controller.search('pothole', 'Shaw', '6', 'OPEN', 'Streets', 'POT', 0, 0, undefined, undefined, 1, 25);

      expect(mockSearch).toHaveBeenCalledWith(expect.objectContaining({
        keyword: 'pothole',
        neighborhood: 'Shaw',
        ward: '6',
        status: 'OPEN',
        group: 'Streets',
        problemCode: 'POT',
      }));
    });

    it('converts year=0 to undefined', () => {
      mockSearch.mockReturnValue({ data: [], total: 0, page: 1, pageSize: 25 });

      controller.search(undefined, undefined, undefined, undefined, undefined, undefined, 0, 0, undefined, undefined, 1, 25);

      expect(mockSearch).toHaveBeenCalledWith(expect.objectContaining({
        year: undefined,
        month: undefined,
      }));
    });

    it('passes non-zero year and month through', () => {
      mockSearch.mockReturnValue({ data: [], total: 0, page: 1, pageSize: 25 });

      controller.search(undefined, undefined, undefined, undefined, undefined, undefined, 2025, 6, undefined, undefined, 1, 25);

      expect(mockSearch).toHaveBeenCalledWith(expect.objectContaining({
        year: 2025,
        month: 6,
      }));
    });

    it('caps pageSize at 100', () => {
      mockSearch.mockReturnValue({ data: [], total: 0, page: 1, pageSize: 100 });

      controller.search(undefined, undefined, undefined, undefined, undefined, undefined, 0, 0, undefined, undefined, 1, 9999);

      expect(mockSearch).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 100 }));
    });

    it('returns the service result directly', () => {
      const mockResult = { data: [{ requestId: 'r1' }], total: 1, page: 1, pageSize: 25 };
      mockSearch.mockReturnValue(mockResult);

      const result = controller.search(undefined, undefined, undefined, undefined, undefined, undefined, 0, 0, undefined, undefined, 1, 25);

      expect(result).toBe(mockResult);
    });
  });

  describe('getMonthlyStats', () => {
    it('delegates to service without neighborhood', () => {
      const stats = [{ year: 2025, month: 3, label: 'Mar 2025', count: 42 }];
      mockGetMonthlyStats.mockReturnValue(stats);

      expect(controller.getMonthlyStats(undefined)).toBe(stats);
      expect(mockGetMonthlyStats).toHaveBeenCalledWith(undefined);
    });

    it('passes neighborhood param to service', () => {
      const stats = [{ year: 2025, month: 3, label: 'Mar 2025', count: 10 }];
      mockGetMonthlyStats.mockReturnValue(stats);

      expect(controller.getMonthlyStats('27')).toBe(stats);
      expect(mockGetMonthlyStats).toHaveBeenCalledWith('27');
    });
  });

  describe('getFilterOptions', () => {
    it('delegates to service', () => {
      const options = { neighborhoods: ['27'], wards: ['6'], statuses: ['OPEN'], groups: [], problemCodes: [], years: [2025] };
      mockGetFilterOptions.mockReturnValue(options);

      expect(controller.getFilterOptions()).toBe(options);
    });
  });

  describe('getGroupStats', () => {
    it('delegates to service with no filters', () => {
      const data = [{ group: 'Streets', count: 10 }];
      mockGetGroupStats.mockReturnValue(data);

      expect(controller.getGroupStats(undefined, 0, 0)).toBe(data);
      expect(mockGetGroupStats).toHaveBeenCalledWith(undefined, undefined, undefined);
    });

    it('passes neighborhood, year, and month to service', () => {
      mockGetGroupStats.mockReturnValue([]);
      controller.getGroupStats('27', 2025, 1);
      expect(mockGetGroupStats).toHaveBeenCalledWith('27', 2025, 1);
    });

    it('converts year=0 and month=0 to undefined', () => {
      mockGetGroupStats.mockReturnValue([]);
      controller.getGroupStats(undefined, 0, 0);
      expect(mockGetGroupStats).toHaveBeenCalledWith(undefined, undefined, undefined);
    });
  });

  describe('getMapPoints', () => {
    it('passes all string filters through to the service', () => {
      mockGetMapPoints.mockReturnValue([]);

      controller.getMapPoints('27', '6', 'OPEN', 'Streets', 'POT', 2025, 6);

      expect(mockGetMapPoints).toHaveBeenCalledWith({
        neighborhood: '27',
        ward: '6',
        status: 'OPEN',
        group: 'Streets',
        problemCode: 'POT',
        year: 2025,
        month: 6,
      });
    });

    it('converts year=0 and month=0 to undefined so the service applies its current-month default', () => {
      mockGetMapPoints.mockReturnValue([]);

      controller.getMapPoints(undefined, undefined, undefined, undefined, undefined, 0, 0);

      expect(mockGetMapPoints).toHaveBeenCalledWith({
        neighborhood: undefined,
        ward: undefined,
        status: undefined,
        group: undefined,
        problemCode: undefined,
        year: undefined,
        month: undefined,
      });
    });

    it('returns the service result directly', () => {
      const points = [{ requestId: 'r1', lat: 38.6, lng: -90.2 }];
      mockGetMapPoints.mockReturnValue(points);

      expect(controller.getMapPoints(undefined, undefined, undefined, undefined, undefined, 0, 0)).toBe(points);
    });

    // The ParseIntPipe/DefaultValuePipe behavior only runs over real HTTP, so these
    // tests boot the controller on a random port and call it with Node's fetch.
    describe('over HTTP (query parsing)', () => {
      let app: INestApplication;
      let baseUrl: string;

      beforeEach(async () => {
        const module = await Test.createTestingModule({
          controllers: [CsbRequestsController],
          providers: [
            { provide: CsbRequestsService, useValue: { getMapPoints: mockGetMapPoints } },
            { provide: CsbSyncService, useValue: { sync: mockSync } },
          ],
        }).compile();

        app = module.createNestApplication({ logger: false });
        await app.listen(0);
        baseUrl = `${await app.getUrl()}/csb-requests/map-points`.replace('[::1]', 'localhost');
        mockGetMapPoints.mockReturnValue([]);
      });

      afterEach(async () => {
        await app.close();
      });

      it('returns 200 and leaves year/month undefined when they are omitted', async () => {
        const response = await fetch(baseUrl);

        expect(response.status).toBe(200);
        expect(mockGetMapPoints).toHaveBeenCalledWith(expect.objectContaining({ year: undefined, month: undefined }));
      });

      it('parses numeric year and month query strings to numbers', async () => {
        const response = await fetch(`${baseUrl}?year=2025&month=6&ward=6`);

        expect(response.status).toBe(200);
        expect(mockGetMapPoints).toHaveBeenCalledWith(expect.objectContaining({ year: 2025, month: 6, ward: '6' }));
      });

      it('returns 400 for a non-numeric year', async () => {
        const response = await fetch(`${baseUrl}?year=abc`);

        expect(response.status).toBe(400);
        expect(mockGetMapPoints).not.toHaveBeenCalled();
      });

      it('returns 400 for a non-numeric month', async () => {
        const response = await fetch(`${baseUrl}?month=june`);

        expect(response.status).toBe(400);
        expect(mockGetMapPoints).not.toHaveBeenCalled();
      });
    });
  });

  describe('sync', () => {
    it('delegates to sync service and returns result', async () => {
      const syncResult = { fetched: 10, upserted: 8, from: '', to: '', durationMs: 200 };
      mockSync.mockResolvedValue(syncResult);

      const result = await controller.sync();
      expect(result).toBe(syncResult);
      expect(mockSync).toHaveBeenCalledWith();
    });

    it('treats an empty from as no override', async () => {
      mockSync.mockResolvedValue({});
      await controller.sync('');
      expect(mockSync).toHaveBeenCalledWith();
    });

    it('passes a valid from date to the sync service', async () => {
      mockSync.mockResolvedValue({});
      await controller.sync('2026-10-19');
      expect(mockSync).toHaveBeenCalledWith(new Date('2026-10-19'));
    });

    it('rejects an unparseable from date with a descriptive 400', async () => {
      await expect(controller.sync('not-a-date')).rejects.toThrow(
        'Invalid "from" query parameter "not-a-date"',
      );
      expect(mockSync).not.toHaveBeenCalled();
    });

    it('rejects a from date in the future', async () => {
      const nextYear = `${new Date().getUTCFullYear() + 1}-01-01`;
      await expect(controller.sync(nextYear)).rejects.toThrow('date is in the future');
      expect(mockSync).not.toHaveBeenCalled();
    });
  });
});
