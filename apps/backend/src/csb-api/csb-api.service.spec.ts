import { Test } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { AxiosResponse } from 'axios';
import { API_RECORD_CAP, CsbApiService, Open311Request } from './csb-api.service';

const mockRecord = (id: string): Open311Request => ({
  SERVICE_REQUEST_ID: id,
  STATUS: 'OPEN',
  REQUESTED_DATETIME: '2025-06-01T00:00:00.000Z',
});

function axiosResponse<T>(data: T): AxiosResponse<T> {
  return { data, status: 200, statusText: 'OK', headers: {}, config: {} as never };
}

describe('CsbApiService', () => {
  let service: CsbApiService;
  let httpGet: jest.Mock;

  beforeEach(async () => {
    httpGet = jest.fn();

    const module = await Test.createTestingModule({
      providers: [
        CsbApiService,
        { provide: HttpService, useValue: { get: httpGet } },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) =>
              key === 'CSB_API_BASE_URL' ? 'https://api.example.com' : 'test-key',
          },
        },
      ],
    }).compile();

    service = module.get(CsbApiService);
  });

  describe('fetchSince', () => {
    it('returns records from a single window when range is under 89 days', async () => {
      const records = [mockRecord('1'), mockRecord('2')];
      httpGet.mockReturnValue(of(axiosResponse(records)));

      const from = new Date('2025-06-01');
      const to = new Date('2025-06-30');
      const result = await service.fetchSince(from, to);

      expect(result).toEqual(records);
      expect(httpGet).toHaveBeenCalledTimes(1);
    });

    it('paginates across multiple 89-day windows', async () => {
      const batch1 = [mockRecord('1')];
      const batch2 = [mockRecord('2')];
      httpGet
        .mockReturnValueOnce(of(axiosResponse(batch1)))
        .mockReturnValueOnce(of(axiosResponse(batch2)));

      const from = new Date('2025-01-01');
      const to = new Date('2025-05-01'); // ~120 days — needs 2 windows

      const result = await service.fetchSince(from, to);

      expect(result).toEqual([...batch1, ...batch2]);
      expect(httpGet).toHaveBeenCalledTimes(2);
    });

    it('returns empty array when range is zero (from === to)', async () => {
      const now = new Date('2025-06-01');
      const result = await service.fetchSince(now, now);
      expect(result).toEqual([]);
      expect(httpGet).not.toHaveBeenCalled();
    });

    it('calls the correct endpoint with api_key, start_date, end_date', async () => {
      httpGet.mockReturnValue(of(axiosResponse([])));

      const from = new Date('2025-06-01T00:00:00.000Z');
      const to = new Date('2025-06-10T00:00:00.000Z');
      await service.fetchSince(from, to);

      expect(httpGet).toHaveBeenCalledWith(
        'https://api.example.com/requests.json',
        expect.objectContaining({
          params: expect.objectContaining({
            api_key: 'test-key',
            start_date: from.toISOString(),
          }),
        }),
      );
    });

    it('returns empty array and continues on HTTP error', async () => {
      httpGet
        .mockReturnValueOnce(throwError(() => new Error('Network error')))
        .mockReturnValueOnce(of(axiosResponse([mockRecord('99')])));

      const from = new Date('2025-01-01');
      const to = new Date('2025-05-01');
      const result = await service.fetchSince(from, to);

      // First window failed (returns []), second window succeeded
      expect(result).toEqual([mockRecord('99')]);
    });

    it('returns empty array when API returns non-array', async () => {
      httpGet.mockReturnValue(of(axiosResponse(null as never)));

      const result = await service.fetchSince(new Date('2025-06-01'), new Date('2025-06-10'));
      expect(result).toEqual([]);
    });

    it('starts each window exactly where the previous one ended (no skipped day)', async () => {
      httpGet.mockReturnValue(of(axiosResponse([])));

      const from = new Date('2025-01-01T00:00:00.000Z');
      const to = new Date('2025-05-01T00:00:00.000Z');
      await service.fetchSince(from, to);

      const [firstCall, secondCall] = httpGet.mock.calls;
      expect(secondCall[1].params.start_date).toBe(firstCall[1].params.end_date);
    });

    it('de-duplicates records that appear in two adjacent windows', async () => {
      httpGet
        .mockReturnValueOnce(of(axiosResponse([mockRecord('1'), mockRecord('2')])))
        .mockReturnValueOnce(of(axiosResponse([mockRecord('2'), mockRecord('3')])));

      const result = await service.fetchSince(new Date('2025-01-01'), new Date('2025-05-01'));

      expect(result.map((r) => r.SERVICE_REQUEST_ID)).toEqual(['1', '2', '3']);
    });

    it('keeps records with a null or empty SERVICE_REQUEST_ID rather than dropping them', async () => {
      const noId = { ...mockRecord('x'), SERVICE_REQUEST_ID: '' };
      httpGet.mockReturnValue(of(axiosResponse([noId, mockRecord('1')])));

      const result = await service.fetchSince(new Date('2025-06-01'), new Date('2025-06-10'));

      expect(result).toHaveLength(2);
    });

    describe('API record cap', () => {
      const cappedBatch = (prefix: string) =>
        Array.from({ length: API_RECORD_CAP }, (_, i) => mockRecord(`${prefix}-${i}`));

      it('splits a window that hits the cap into halves and re-fetches each', async () => {
        httpGet
          .mockReturnValueOnce(of(axiosResponse(cappedBatch('full'))))
          .mockReturnValueOnce(of(axiosResponse([mockRecord('a')])))
          .mockReturnValueOnce(of(axiosResponse([mockRecord('b')])));

        const from = new Date('2025-06-01T00:00:00.000Z');
        const to = new Date('2025-06-11T00:00:00.000Z');
        const result = await service.fetchSince(from, to);

        expect(result.map((r) => r.SERVICE_REQUEST_ID)).toEqual(['a', 'b']);
        expect(httpGet).toHaveBeenCalledTimes(3);
        const [, firstHalf, secondHalf] = httpGet.mock.calls.map((call) => call[1].params);
        expect(firstHalf.start_date).toBe(from.toISOString());
        expect(firstHalf.end_date).toBe('2025-06-06T00:00:00.000Z');
        expect(secondHalf.start_date).toBe('2025-06-06T00:00:00.000Z');
        expect(secondHalf.end_date).toBe(to.toISOString());
      });

      it('keeps splitting recursively until every piece is under the cap', async () => {
        httpGet
          .mockReturnValueOnce(of(axiosResponse(cappedBatch('full'))))
          .mockReturnValueOnce(of(axiosResponse(cappedBatch('firstHalf'))))
          .mockReturnValueOnce(of(axiosResponse([mockRecord('q1')])))
          .mockReturnValueOnce(of(axiosResponse([mockRecord('q2')])))
          .mockReturnValueOnce(of(axiosResponse([mockRecord('secondHalf')])));

        const result = await service.fetchSince(
          new Date('2025-06-01T00:00:00.000Z'),
          new Date('2025-06-11T00:00:00.000Z'),
        );

        expect(result.map((r) => r.SERVICE_REQUEST_ID)).toEqual(['q1', 'q2', 'secondHalf']);
        expect(httpGet).toHaveBeenCalledTimes(5);
      });

      it('does not split a window that returns fewer than the cap', async () => {
        httpGet.mockReturnValue(of(axiosResponse(cappedBatch('almost').slice(1))));

        const result = await service.fetchSince(new Date('2025-06-01'), new Date('2025-06-11'));

        expect(result).toHaveLength(API_RECORD_CAP - 1);
        expect(httpGet).toHaveBeenCalledTimes(1);
      });

      it('stops splitting at the minimum span and returns the capped batch', async () => {
        httpGet.mockReturnValue(of(axiosResponse(cappedBatch('dense'))));

        const from = new Date('2025-06-01T00:00:00.000Z');
        const to = new Date('2025-06-01T00:30:00.000Z'); // 30 min, under the 1-hour minimum
        const result = await service.fetchSince(from, to);

        expect(result).toHaveLength(API_RECORD_CAP);
        expect(httpGet).toHaveBeenCalledTimes(1);
      });
    });
  });
});
