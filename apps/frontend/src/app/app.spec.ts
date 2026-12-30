import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { CsbRequestsService } from './services/csb-requests.service';
import type { CsbRequestSearchResult, CsbFilterOptions, MonthlyCount, MapPoint } from '@org/types';

// __esModule makes `import * as L from 'leaflet'` in MapViewComponent resolve
// to this object as-is under any TS interop setting. jsdom has no canvas, so
// the real Leaflet must never run here; mirrors the mock in
// map-view.component.spec.ts (there's no shared Jest setup file for mocks —
// see test-setup.ts, which only configures Zone.js).
jest.mock('leaflet', () => ({
  __esModule: true,
  map: jest.fn(),
  tileLayer: jest.fn(),
  canvas: jest.fn(),
  layerGroup: jest.fn(),
  circleMarker: jest.fn(),
}));

type LeafletMock = {
  map: jest.Mock;
  tileLayer: jest.Mock;
  canvas: jest.Mock;
  layerGroup: jest.Mock;
  circleMarker: jest.Mock;
};

const leaflet = jest.requireMock('leaflet') as LeafletMock;

const emptyResult: CsbRequestSearchResult = { data: [], total: 0, page: 1, pageSize: 25 };
const emptyFilters: CsbFilterOptions = { neighborhoods: [], wards: [], statuses: [], groups: [], problemCodes: [], years: [] };

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let component: App;
  let mockService: jest.Mocked<CsbRequestsService>;
  // Hoisted so tab-navigation tests can assert on the mock map instance's
  // `remove` call, the same way map-view.component.spec.ts does.
  let mapInstance: { remove: jest.Mock };

  beforeEach(async () => {
    // mockReset clears calls and implementations, so nothing leaks between tests.
    for (const fn of Object.values(leaflet)) {
      if (typeof fn === 'function' && 'mockReset' in fn) {
        (fn as jest.Mock).mockReset();
      }
    }
    mapInstance = { remove: jest.fn() };
    leaflet.map.mockReturnValue(mapInstance);
    leaflet.tileLayer.mockReturnValue({ addTo: jest.fn() });
    leaflet.canvas.mockReturnValue({});
    leaflet.layerGroup.mockReturnValue({ addTo: jest.fn(), clearLayers: jest.fn(), addLayer: jest.fn() });
    leaflet.circleMarker.mockReturnValue({ bindPopup: jest.fn() });

    mockService = {
      search: jest.fn().mockReturnValue(of(emptyResult)),
      getFilterOptions: jest.fn().mockReturnValue(of(emptyFilters)),
      getMonthlyStats: jest.fn().mockReturnValue(of([] as MonthlyCount[])),
      getMapPoints: jest.fn().mockReturnValue(of([] as MapPoint[])),
    } as unknown as jest.Mocked<CsbRequestsService>;

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: CsbRequestsService, useValue: mockService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('tab navigation', () => {
    it('defaults to the search tab', () => {
      expect(component.activeTab).toBe('search');
    });

    it('switches to charts tab', () => {
      component.setTab('charts');
      expect(component.activeTab).toBe('charts');
    });

    it('switches back to search tab', () => {
      component.setTab('charts');
      component.setTab('search');
      expect(component.activeTab).toBe('search');
    });

    it('switches to the map tab and renders the map view', () => {
      component.setTab('map');
      fixture.detectChanges();

      expect(component.activeTab).toBe('map');
      expect((fixture.nativeElement as HTMLElement).querySelector('app-map-view')).not.toBeNull();
    });

    it('removes the map view when switching away from the map tab', () => {
      component.setTab('map');
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('app-map-view')).not.toBeNull();

      component.setTab('search');
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).querySelector('app-map-view')).toBeNull();
      // DOM absence alone doesn't prove Leaflet cleanup ran — assert the
      // underlying map instance's remove() was actually invoked, so this
      // test still fails if MapViewComponent's ngOnDestroy/releaseMap ever
      // stops being called when the component is torn down.
      expect(mapInstance.remove).toHaveBeenCalledTimes(1);
    });
  });

  describe('onSearch()', () => {
    it('calls the service with the provided params', () => {
      component.onSearch({ keyword: 'pothole', page: 1, pageSize: 25 });
      expect(mockService.search).toHaveBeenCalledWith(expect.objectContaining({ keyword: 'pothole' }));
    });

    it('sets loading to true then false after response', async () => {
      expect(component.loading).toBe(false);
      component.onSearch({ page: 1, pageSize: 25 });
      // loading starts true, then service immediately resolves (of()), so it ends false
      expect(component.loading).toBe(false);
      expect(component.result).toEqual(emptyResult);
    });

    it('stores the search result', () => {
      const mockResult: CsbRequestSearchResult = { data: [], total: 99, page: 1, pageSize: 25 };
      mockService.search.mockReturnValue(of(mockResult));

      component.onSearch({ page: 1, pageSize: 25 });

      expect(component.result).toEqual(mockResult);
    });
  });

  describe('onPageChange()', () => {
    it('updates the page and re-fetches', () => {
      component.currentParams = { keyword: 'test', page: 1, pageSize: 25 };
      component.onPageChange(3);

      expect(mockService.search).toHaveBeenCalledWith(expect.objectContaining({ keyword: 'test', page: 3 }));
    });
  });
});
