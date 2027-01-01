import { ComponentFixture, TestBed, fakeAsync, tick, flush } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import {
  FILTER_DEBOUNCE_MS,
  MAP_CENTER_LAT,
  MAP_CENTER_LNG,
  MAP_INITIAL_ZOOM,
  MARKER_COLOR,
  MapViewComponent,
  UNKNOWN_ADDRESS,
  UNKNOWN_DATE,
  UNKNOWN_PROBLEM,
  UNKNOWN_STATUS,
  WARD_DATA_GAP_START,
  buildEmptyStateMessage,
  buildPopupContent,
  isWardDataGapMonth,
} from './map-view.component';
import { CsbRequestsService } from '../../services/csb-requests.service';
import { environment } from '../../../environments/environment';
import type { CsbFilterOptions, MapPoint } from '@org/types';

// __esModule makes `import * as L from 'leaflet'` in the component resolve to
// this object as-is under any TS interop setting.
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

// Typed handle to the mocked module (the same object the component imports).
const leaflet = jest.requireMock('leaflet') as LeafletMock;

const mockFilterOptions: CsbFilterOptions = {
  neighborhoods: ['Downtown', 'The Hill'],
  wards: ['01', '07'],
  statuses: ['Open', 'Closed'],
  groups: ['Streets', 'Trash'],
  problemCodes: ['Pothole', 'Litter'],
  years: [2025, 2026],
};

const mockService = {
  getMapPoints: jest.fn(),
  getFilterOptions: jest.fn(),
};

function makePoint(overrides: Partial<MapPoint> = {}): MapPoint {
  return {
    requestId: 'r1',
    lat: 38.63,
    lng: -90.24,
    neighborhood: 'Downtown',
    ward: '07',
    problemName: 'Pothole',
    address: '100 Main St',
    status: 'Open',
    dateTimeInit: '2026-11-15T12:00:00.000Z',
    ...overrides,
  };
}

function fieldText(element: HTMLElement, field: string): string | null | undefined {
  return element.querySelector(`[data-field="${field}"]`)?.textContent;
}

describe('buildPopupContent', () => {
  it('shows all fields when present', () => {
    const content = buildPopupContent(makePoint());

    expect(fieldText(content, 'address')).toBe('100 Main St');
    expect(fieldText(content, 'problem')).toBe('Pothole');
    expect(fieldText(content, 'status')).toBe('Open');
    expect(fieldText(content, 'opened')).toBe('11/15/2026');
    expect(content.textContent).toContain('Address:');
    expect(content.textContent).toContain('Problem:');
    expect(content.textContent).toContain('Status:');
    expect(content.textContent).toContain('Opened:');
  });

  it.each([
    ['just after midnight UTC stays on that UTC day', '2026-12-01T00:30:00.000Z', '12/1/2026'],
    ['just before midnight UTC stays on that UTC day', '2026-11-30T23:59:00.000Z', '11/30/2026'],
    ['the first instant of a UTC month', '2026-01-01T00:00:00.000Z', '1/1/2026'],
  ])('formats the opened date in UTC regardless of local timezone: %s', (_name, iso, expected) => {
    const content = buildPopupContent(makePoint({ dateTimeInit: iso }));

    expect(fieldText(content, 'opened')).toBe(expected);
  });

  it.each([
    ['address', { address: null }, UNKNOWN_ADDRESS],
    ['problem', { problemName: null }, UNKNOWN_PROBLEM],
    ['status', { status: null }, UNKNOWN_STATUS],
    ['opened', { dateTimeInit: null }, UNKNOWN_DATE],
  ])('falls back when %s is null', (field, override, fallback) => {
    const content = buildPopupContent(makePoint(override as Partial<MapPoint>));

    expect(fieldText(content, field)).toBe(fallback);
    expect(content.textContent).not.toContain('null');
  });

  it('falls back for every field when all are null', () => {
    const content = buildPopupContent(
      makePoint({ address: null, problemName: null, status: null, dateTimeInit: null }),
    );

    expect(fieldText(content, 'address')).toBe(UNKNOWN_ADDRESS);
    expect(fieldText(content, 'problem')).toBe(UNKNOWN_PROBLEM);
    expect(fieldText(content, 'status')).toBe(UNKNOWN_STATUS);
    expect(fieldText(content, 'opened')).toBe(UNKNOWN_DATE);
    expect(content.textContent).not.toContain('null');
    expect(content.textContent).not.toContain('undefined');
  });

  it('treats empty and whitespace-only text as missing', () => {
    const content = buildPopupContent(
      makePoint({ address: '', problemName: '   ', status: '\t\n', dateTimeInit: '  ' }),
    );

    expect(fieldText(content, 'address')).toBe(UNKNOWN_ADDRESS);
    expect(fieldText(content, 'problem')).toBe(UNKNOWN_PROBLEM);
    expect(fieldText(content, 'status')).toBe(UNKNOWN_STATUS);
    expect(fieldText(content, 'opened')).toBe(UNKNOWN_DATE);
  });

  it('shows the date fallback for an unparseable date, never "Invalid Date"', () => {
    const content = buildPopupContent(makePoint({ dateTimeInit: 'not-a-date' }));

    expect(fieldText(content, 'opened')).toBe(UNKNOWN_DATE);
    expect(content.textContent).not.toContain('Invalid Date');
  });

  it('renders HTML in values as literal text with no child elements', () => {
    const payload = '<img src=x onerror=alert(1)>';
    const content = buildPopupContent(
      makePoint({ address: payload, problemName: payload, status: payload }),
    );

    for (const field of ['address', 'problem', 'status']) {
      const valueElement = content.querySelector(`[data-field="${field}"]`) as HTMLElement;
      expect(valueElement.textContent).toBe(payload);
      expect(valueElement.children.length).toBe(0);
    }
    expect(content.querySelector('img')).toBeNull();
  });
});

describe('buildEmptyStateMessage', () => {
  it('names the selected month and year plainly', () => {
    expect(buildEmptyStateMessage(2026, 11)).toBe('No requests with locations for November 2026');
  });

  it('works for every month in the fixed list', () => {
    expect(buildEmptyStateMessage(2025, 1)).toBe('No requests with locations for January 2025');
    expect(buildEmptyStateMessage(2025, 12)).toBe('No requests with locations for December 2025');
  });
});

describe('isWardDataGapMonth', () => {
  it('is false before the gap start', () => {
    expect(isWardDataGapMonth(2026, 2)).toBe(false);
    expect(isWardDataGapMonth(2025, 12)).toBe(false);
  });

  it('is true at and after the gap start', () => {
    expect(isWardDataGapMonth(WARD_DATA_GAP_START.year, WARD_DATA_GAP_START.month)).toBe(true);
    expect(isWardDataGapMonth(2026, 4)).toBe(true);
    expect(isWardDataGapMonth(2027, 1)).toBe(true);
  });
});

describe('MapViewComponent', () => {
  let fixture: ComponentFixture<MapViewComponent>;
  let component: MapViewComponent;
  let consoleError: jest.SpyInstance;

  let mapInstance: { remove: jest.Mock };
  let tileLayerInstance: { addTo: jest.Mock };
  let layerGroupInstance: { addTo: jest.Mock; clearLayers: jest.Mock; addLayer: jest.Mock };
  let canvasRenderer: { id: string };
  let markers: Array<{ bindPopup: jest.Mock }>;

  function createComponent(): void {
    fixture = TestBed.createComponent(MapViewComponent);
    component = fixture.componentInstance;
  }

  /**
   * First change detection runs ngAfterViewInit, which updates the `state`
   * signal; the second pass makes sure the DOM reflects the final state.
   */
  function render(): void {
    fixture.detectChanges();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function query(testId: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  }

  /** Trimmed text of the persistent live region (null if the region is missing). */
  function statusText(): string | null {
    const region = query('map-status');
    return region === null ? null : (region.textContent ?? '').trim();
  }

  beforeEach(async () => {
    // mockReset clears calls and implementations, so nothing leaks between tests.
    for (const fn of Object.values(leaflet)) {
      if (typeof fn === 'function' && 'mockReset' in fn) {
        (fn as jest.Mock).mockReset();
      }
    }
    mockService.getMapPoints.mockReset();
    mockService.getFilterOptions.mockReset();
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mapInstance = { remove: jest.fn() };
    tileLayerInstance = { addTo: jest.fn() };
    layerGroupInstance = { addTo: jest.fn(), clearLayers: jest.fn(), addLayer: jest.fn() };
    canvasRenderer = { id: 'canvas-renderer' };
    markers = [];

    leaflet.map.mockReturnValue(mapInstance);
    leaflet.tileLayer.mockReturnValue(tileLayerInstance);
    leaflet.canvas.mockReturnValue(canvasRenderer);
    leaflet.layerGroup.mockReturnValue(layerGroupInstance);
    leaflet.circleMarker.mockImplementation(() => {
      const marker = { bindPopup: jest.fn() };
      markers.push(marker);
      return marker;
    });

    mockService.getMapPoints.mockReturnValue(of([makePoint()]));
    mockService.getFilterOptions.mockReturnValue(of(mockFilterOptions));

    await TestBed.configureTestingModule({
      imports: [MapViewComponent],
      providers: [{ provide: CsbRequestsService, useValue: mockService }],
    }).compileComponents();
  });

  afterEach(() => {
    // Restores the console.error spy (Jest 30 restoreAllMocks only affects spies).
    jest.restoreAllMocks();
  });

  describe('map creation', () => {
    beforeEach(() => {
      createComponent();
      render();
    });

    it('creates the map in the container with the configured center and zoom', () => {
      const container = query('map-container');

      expect(leaflet.map).toHaveBeenCalledTimes(1);
      expect(leaflet.map).toHaveBeenCalledWith(container, {
        center: [MAP_CENTER_LAT, MAP_CENTER_LNG],
        zoom: MAP_INITIAL_ZOOM,
      });
      expect(MAP_CENTER_LAT).toBe(38.63);
      expect(MAP_CENTER_LNG).toBe(-90.24);
      expect(MAP_INITIAL_ZOOM).toBe(12);
    });

    it('adds the tile layer with the configured URL and attribution', () => {
      expect(leaflet.tileLayer).toHaveBeenCalledWith(environment.mapTileUrl, {
        attribution: environment.mapAttribution,
      });
      expect(tileLayerInstance.addTo).toHaveBeenCalledWith(mapInstance);
    });

    it('adds a layer group to the map and uses a canvas renderer', () => {
      expect(leaflet.canvas).toHaveBeenCalledTimes(1);
      expect(leaflet.layerGroup).toHaveBeenCalledTimes(1);
      expect(layerGroupInstance.addTo).toHaveBeenCalledWith(mapInstance);
    });

    it('requests map points exactly once on init with the seeded default params', () => {
      expect(mockService.getMapPoints).toHaveBeenCalledTimes(1);
      expect(mockService.getMapPoints).toHaveBeenCalledWith(
        expect.objectContaining({
          year: new Date().getUTCFullYear(),
          month: new Date().getUTCMonth() + 1,
        }),
      );
    });

    it('keeps the map container in the DOM in every state', () => {
      expect(query('map-container')).not.toBeNull();
    });

    it('labels the map container for assistive technology', () => {
      expect(query('map-container')?.getAttribute('aria-label')).toBe('Map of CSB requests');
    });

    it('gives the labelled map container a region role', () => {
      expect(query('map-container')?.getAttribute('role')).toBe('region');
    });
  });

  describe('map creation failures', () => {
    it.each(['map', 'tileLayer', 'canvas', 'layerGroup'] as const)(
      'shows the error state and logs when L.%s throws',
      (name) => {
        const failure = new Error(`${name} exploded`);
        leaflet[name].mockImplementation(() => {
          throw failure;
        });
        createComponent();

        expect(() => render()).not.toThrow();

        expect(component.state()).toBe('error');
        expect(consoleError).toHaveBeenCalledWith(
          expect.stringContaining('failed to create the Leaflet map'),
          failure,
        );
        expect(mockService.getMapPoints).not.toHaveBeenCalled();
        expect(query('map-error')).not.toBeNull();
        expect(query('map-loading')).toBeNull();
      },
    );

    it('removes a partially created map when a later step throws', () => {
      leaflet.canvas.mockImplementation(() => {
        throw new Error('canvas unavailable');
      });
      createComponent();
      render();

      expect(mapInstance.remove).toHaveBeenCalledTimes(1);
      expect(component.state()).toBe('error');
    });

    it('does not remove the map a second time on destroy after a creation failure', () => {
      leaflet.tileLayer.mockImplementation(() => {
        throw new Error('tiles unavailable');
      });
      createComponent();
      render();

      expect(() => fixture.destroy()).not.toThrow();

      expect(mapInstance.remove).toHaveBeenCalledTimes(1);
    });

    it('shows the error state and logs when the map container is missing', () => {
      createComponent();
      // Before the first change detection the view query has not resolved.
      component.mapContainer = undefined;

      component.ngAfterViewInit();

      expect(component.state()).toBe('error');
      expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('map container element was not found'));
      expect(leaflet.map).not.toHaveBeenCalled();
      expect(mockService.getMapPoints).not.toHaveBeenCalled();
    });
  });

  describe('markers', () => {
    it('creates one circleMarker per point with the canvas renderer and marker color', () => {
      mockService.getMapPoints.mockReturnValue(
        of([
          makePoint({ requestId: 'a', lat: 38.6, lng: -90.2 }),
          makePoint({ requestId: 'b', lat: 38.7, lng: -90.3 }),
          makePoint({ requestId: 'c', lat: 38.5, lng: -90.1 }),
        ]),
      );
      createComponent();
      render();

      expect(leaflet.circleMarker).toHaveBeenCalledTimes(3);
      expect(leaflet.circleMarker).toHaveBeenNthCalledWith(
        1,
        [38.6, -90.2],
        expect.objectContaining({ renderer: canvasRenderer, color: MARKER_COLOR }),
      );
      expect(layerGroupInstance.addLayer).toHaveBeenCalledTimes(3);
      expect(markers).toHaveLength(3);
    });

    it('clears the layer group before filling it', () => {
      createComponent();
      render();

      expect(layerGroupInstance.clearLayers).toHaveBeenCalledTimes(1);
      const clearOrder = layerGroupInstance.clearLayers.mock.invocationCallOrder[0];
      const addOrder = layerGroupInstance.addLayer.mock.invocationCallOrder[0];
      expect(clearOrder).toBeLessThan(addOrder);
    });

    it('clears the layer group again before each refill', fakeAsync(() => {
      const responses: Array<Subject<MapPoint[]>> = [];
      mockService.getMapPoints.mockImplementation(() => {
        const subject = new Subject<MapPoint[]>();
        responses.push(subject);
        return subject;
      });
      createComponent();
      render();
      tick(FILTER_DEBOUNCE_MS);

      responses[0].next([makePoint({ requestId: 'a' })]);

      component.selectedParams.month = 10;
      component.onFilterChange();
      tick(FILTER_DEBOUNCE_MS);
      responses[1].next([makePoint({ requestId: 'b' }), makePoint({ requestId: 'c' })]);

      expect(layerGroupInstance.clearLayers).toHaveBeenCalledTimes(2);
      expect(layerGroupInstance.addLayer).toHaveBeenCalledTimes(3);
      flush();
    }));

    it('skips points with non-finite or missing coordinates', () => {
      mockService.getMapPoints.mockReturnValue(
        of([
          makePoint({ requestId: 'nan', lat: NaN }),
          makePoint({ requestId: 'inf', lng: Infinity }),
          makePoint({ requestId: 'null', lat: null as unknown as number }),
          makePoint({ requestId: 'undef', lng: undefined as unknown as number }),
          makePoint({ requestId: 'ok', lat: 38.6, lng: -90.2 }),
        ]),
      );
      createComponent();
      render();

      expect(leaflet.circleMarker).toHaveBeenCalledTimes(1);
      expect(leaflet.circleMarker).toHaveBeenCalledWith([38.6, -90.2], expect.any(Object));
      expect(component.state()).toBe('ready');
    });

    it('shows the empty state when every point has unusable coordinates', () => {
      mockService.getMapPoints.mockReturnValue(of([makePoint({ lat: NaN })]));
      createComponent();
      render();

      expect(leaflet.circleMarker).not.toHaveBeenCalled();
      expect(component.state()).toBe('empty');
    });
  });

  describe('popups', () => {
    it('binds popup content lazily through a function', () => {
      createComponent();
      render();

      const bindArgument = markers[0].bindPopup.mock.calls[0][0];
      expect(typeof bindArgument).toBe('function');

      const content = bindArgument({}) as HTMLElement;
      expect(content).toBeInstanceOf(HTMLElement);
      expect(fieldText(content, 'address')).toBe('100 Main St');
      expect(fieldText(content, 'problem')).toBe('Pothole');
      expect(fieldText(content, 'status')).toBe('Open');
    });

    it('builds a popup per point from that point', () => {
      mockService.getMapPoints.mockReturnValue(
        of([makePoint({ address: 'First St' }), makePoint({ address: 'Second St' })]),
      );
      createComponent();
      render();

      const first = markers[0].bindPopup.mock.calls[0][0]({}) as HTMLElement;
      const second = markers[1].bindPopup.mock.calls[0][0]({}) as HTMLElement;
      expect(fieldText(first, 'address')).toBe('First St');
      expect(fieldText(second, 'address')).toBe('Second St');
    });

    it('falls back for null fields and never shows "null"', () => {
      mockService.getMapPoints.mockReturnValue(
        of([makePoint({ address: null, problemName: null, status: null, dateTimeInit: null })]),
      );
      createComponent();
      render();

      const content = markers[0].bindPopup.mock.calls[0][0]({}) as HTMLElement;
      expect(fieldText(content, 'address')).toBe(UNKNOWN_ADDRESS);
      expect(fieldText(content, 'problem')).toBe(UNKNOWN_PROBLEM);
      expect(fieldText(content, 'status')).toBe(UNKNOWN_STATUS);
      expect(fieldText(content, 'opened')).toBe(UNKNOWN_DATE);
      expect(content.textContent).not.toContain('null');
    });

    it('escapes HTML in values from the API', () => {
      const payload = '<img src=x onerror=alert(1)>';
      mockService.getMapPoints.mockReturnValue(of([makePoint({ address: payload })]));
      createComponent();
      render();

      const content = markers[0].bindPopup.mock.calls[0][0]({}) as HTMLElement;
      expect(fieldText(content, 'address')).toBe(payload);
      expect(content.querySelector('img')).toBeNull();
    });
  });

  describe('states', () => {
    it('shows loading while the request is in flight', () => {
      mockService.getMapPoints.mockReturnValue(new Subject<MapPoint[]>());
      createComponent();
      render();

      expect(component.state()).toBe('loading');
      expect(text()).toContain('Loading...');
      expect(query('map-loading')).not.toBeNull();
      // The visual overlay is hidden from assistive tech; the live region announces it.
      expect(query('map-loading')?.getAttribute('aria-hidden')).toBe('true');
      expect(query('map-loading')?.getAttribute('role')).toBeNull();
      expect(query('map-status')?.getAttribute('role')).toBe('status');
      expect(statusText()).toBe('Loading...');
      expect(query('map-container')).not.toBeNull();
    });

    it('shows ready with no overlay message when points arrive', () => {
      createComponent();
      render();

      expect(component.state()).toBe('ready');
      expect(text()).not.toContain('Loading...');
      expect(query('map-loading')).toBeNull();
      expect(query('map-empty')).toBeNull();
      expect(statusText()).toBe('');
      expect(query('map-container')).not.toBeNull();
    });

    it('shows the empty state for an empty response, naming the selected month/year', () => {
      mockService.getMapPoints.mockReturnValue(of([]));
      createComponent();
      render();

      const now = new Date();
      const expectedMessage = `No requests with locations for ${new Intl.DateTimeFormat('en-US', {
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)))} ${now.getUTCFullYear()}`;

      expect(component.state()).toBe('empty');
      expect(text()).toContain(expectedMessage);
      expect(query('map-empty')).not.toBeNull();
      expect(query('map-empty')?.getAttribute('aria-hidden')).toBe('true');
      expect(query('map-empty')?.getAttribute('role')).toBeNull();
      expect(query('map-status')?.getAttribute('role')).toBe('status');
      expect(statusText()).toBe(expectedMessage);
      expect(query('map-container')).not.toBeNull();
    });

    it('names a specific selected month/year in the empty-state message', () => {
      mockService.getMapPoints.mockReturnValue(of([]));
      createComponent();
      component.selectedParams.year = 2026;
      component.selectedParams.month = 11;
      render();

      expect(text()).toContain('No requests with locations for November 2026');
    });

    it('treats a null response as empty', () => {
      mockService.getMapPoints.mockReturnValue(of(null));
      createComponent();
      render();

      expect(component.state()).toBe('empty');
      expect(leaflet.circleMarker).not.toHaveBeenCalled();
    });

    it('treats an undefined response as empty', () => {
      mockService.getMapPoints.mockReturnValue(of(undefined));
      createComponent();
      render();

      expect(component.state()).toBe('empty');
    });

    it('shows a descriptive error and logs it when the request fails', () => {
      const failure = new Error('network down');
      mockService.getMapPoints.mockReturnValue(throwError(() => failure));
      createComponent();
      render();

      expect(component.state()).toBe('error');
      expect(text()).toContain('Unable to load map points');
      expect(query('map-error')?.getAttribute('role')).toBe('alert');
      // The error is announced by the alert, not duplicated in the status region.
      expect(query('map-status')).not.toBeNull();
      expect(statusText()).toBe('');
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('failed to load map points'),
        failure,
      );
      expect(query('map-container')).not.toBeNull();
    });

    it('moves from loading to ready when the response arrives later', () => {
      const responses = new Subject<MapPoint[]>();
      mockService.getMapPoints.mockReturnValue(responses);
      createComponent();
      render();
      expect(component.state()).toBe('loading');

      responses.next([makePoint()]);
      fixture.detectChanges();

      expect(component.state()).toBe('ready');
      expect(text()).not.toContain('Loading...');
    });
  });

  describe('live region', () => {
    it('is the same element in the DOM across loading, empty and ready, with changing text', fakeAsync(() => {
      const responses: Array<Subject<MapPoint[]>> = [];
      mockService.getMapPoints.mockImplementation(() => {
        const subject = new Subject<MapPoint[]>();
        responses.push(subject);
        return subject;
      });
      createComponent();
      render();

      const region = query('map-status');
      expect(region).not.toBeNull();
      expect(region?.getAttribute('role')).toBe('status');
      expect(component.state()).toBe('loading');
      expect(statusText()).toBe('Loading...');

      responses[0].next([]);
      fixture.detectChanges();
      expect(component.state()).toBe('empty');
      expect(query('map-status')).toBe(region);

      responses[0].next([makePoint()]);
      fixture.detectChanges();
      expect(component.state()).toBe('ready');
      expect(query('map-status')).toBe(region);
      expect(statusText()).toBe('');
      flush();
    }));

    it('stays in the DOM, with empty text, when the state becomes error', () => {
      const responses = new Subject<MapPoint[]>();
      mockService.getMapPoints.mockReturnValue(responses);
      createComponent();
      render();
      const region = query('map-status');
      expect(statusText()).toBe('Loading...');

      responses.error(new Error('boom'));
      fixture.detectChanges();

      expect(component.state()).toBe('error');
      expect(query('map-status')).toBe(region);
      expect(statusText()).toBe('');
      expect(query('map-error')?.getAttribute('role')).toBe('alert');
    });

    it('is present before any request resolves and exactly once', () => {
      mockService.getMapPoints.mockReturnValue(new Subject<MapPoint[]>());
      createComponent();
      render();

      const regions = (fixture.nativeElement as HTMLElement).querySelectorAll('[role="status"]');
      expect(regions).toHaveLength(1);
      expect(regions[0]).toBe(query('map-status'));
    });
  });

  describe('destroy', () => {
    it('removes the map on destroy', () => {
      createComponent();
      render();

      fixture.destroy();

      expect(mapInstance.remove).toHaveBeenCalledTimes(1);
    });

    it('unsubscribes the in-flight request on destroy', () => {
      const responses = new Subject<MapPoint[]>();
      mockService.getMapPoints.mockReturnValue(responses);
      createComponent();
      render();
      expect(responses.observed).toBe(true);

      fixture.destroy();

      expect(responses.observed).toBe(false);
    });

    it('does not throw when destroyed before the view was initialized', () => {
      createComponent();

      expect(() => component.ngOnDestroy()).not.toThrow();
      expect(mapInstance.remove).not.toHaveBeenCalled();
    });

    it('does not throw when destroyed twice', () => {
      createComponent();
      render();

      component.ngOnDestroy();

      expect(() => component.ngOnDestroy()).not.toThrow();
      expect(mapInstance.remove).toHaveBeenCalledTimes(1);
    });
  });

  describe('filter options', () => {
    it('loads options from getFilterOptions on init and populates filters', () => {
      createComponent();
      render();

      expect(mockService.getFilterOptions).toHaveBeenCalledTimes(1);
      expect(component.filters).toEqual(mockFilterOptions);
    });

    it('renders filter select options from the loaded filters', () => {
      createComponent();
      render();

      const wardOptions = query('filter-ward')?.querySelectorAll('option');
      // "All" plus the two mock wards.
      expect(wardOptions?.length).toBe(3);

      const yearOptions = query('filter-year')?.querySelectorAll('option');
      // No "All" option for year.
      expect(yearOptions?.length).toBe(mockFilterOptions.years.length);

      const monthOptions = query('filter-month')?.querySelectorAll('option');
      // No "All" option for month; fixed 1-12 list.
      expect(monthOptions?.length).toBe(12);
    });

    it('logs an error and leaves default filters when getFilterOptions fails', () => {
      mockService.getFilterOptions.mockReturnValue(throwError(() => new Error('options down')));
      createComponent();
      render();

      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('failed to load filter options'),
        expect.any(Error),
      );
      expect(component.filters.wards).toEqual([]);
    });
  });

  describe('default params', () => {
    it('seeds selectedParams with the current UTC year and month', () => {
      createComponent();

      expect(component.selectedParams.year).toBe(new Date().getUTCFullYear());
      expect(component.selectedParams.month).toBe(new Date().getUTCMonth() + 1);
    });

    it('seeds the remaining filters as empty ("All")', () => {
      createComponent();

      expect(component.selectedParams.neighborhood).toBe('');
      expect(component.selectedParams.ward).toBe('');
      expect(component.selectedParams.status).toBe('');
      expect(component.selectedParams.group).toBe('');
      expect(component.selectedParams.problemCode).toBe('');
    });
  });

  describe('filter changes and the reactive pipeline', () => {
    it('triggers exactly one getMapPoints call per filter change with the updated params', fakeAsync(() => {
      createComponent();
      render();
      expect(mockService.getMapPoints).toHaveBeenCalledTimes(1);

      component.selectedParams.ward = '07';
      component.onFilterChange();
      tick(FILTER_DEBOUNCE_MS);

      expect(mockService.getMapPoints).toHaveBeenCalledTimes(2);
      expect(mockService.getMapPoints).toHaveBeenLastCalledWith(
        expect.objectContaining({ ward: '07' }),
      );
      flush();
    }));

    it('debounces rapid-fire filter changes into a single call', fakeAsync(() => {
      createComponent();
      render();
      expect(mockService.getMapPoints).toHaveBeenCalledTimes(1);

      component.selectedParams.ward = '01';
      component.onFilterChange();
      tick(FILTER_DEBOUNCE_MS / 2);
      component.selectedParams.ward = '07';
      component.onFilterChange();
      tick(FILTER_DEBOUNCE_MS / 2);
      component.selectedParams.ward = '14';
      component.onFilterChange();
      tick(FILTER_DEBOUNCE_MS);

      // One call for the initial load, one for the settled rapid-fire burst.
      expect(mockService.getMapPoints).toHaveBeenCalledTimes(2);
      expect(mockService.getMapPoints).toHaveBeenLastCalledWith(
        expect.objectContaining({ ward: '14' }),
      );
      flush();
    }));

    it('cancels an older in-flight request when a newer filter change arrives (switchMap)', fakeAsync(() => {
      const responses: Array<Subject<MapPoint[]>> = [];
      mockService.getMapPoints.mockImplementation(() => {
        const subject = new Subject<MapPoint[]>();
        responses.push(subject);
        return subject;
      });
      createComponent();
      render();
      tick(FILTER_DEBOUNCE_MS);
      expect(responses).toHaveLength(1);
      expect(responses[0].observed).toBe(true);

      component.selectedParams.status = 'Open';
      component.onFilterChange();
      tick(FILTER_DEBOUNCE_MS);

      expect(responses).toHaveLength(2);
      // switchMap unsubscribes from the first inner observable once the
      // second one is subscribed to.
      expect(responses[0].observed).toBe(false);
      expect(responses[1].observed).toBe(true);

      // The stale first response, if it arrived late, must not overwrite state.
      responses[0].next([makePoint({ requestId: 'stale' })]);
      responses[1].next([makePoint({ requestId: 'fresh-a' }), makePoint({ requestId: 'fresh-b' })]);
      fixture.detectChanges();

      expect(component.requestCount).toBe(2);
      flush();
    }));

    it('sets loading state immediately on a new filter change', fakeAsync(() => {
      const responses: Array<Subject<MapPoint[]>> = [];
      mockService.getMapPoints.mockImplementation(() => {
        const subject = new Subject<MapPoint[]>();
        responses.push(subject);
        return subject;
      });
      createComponent();
      render();
      tick(FILTER_DEBOUNCE_MS);
      responses[0].next([makePoint()]);
      fixture.detectChanges();
      expect(component.state()).toBe('ready');

      component.selectedParams.group = 'Streets';
      component.onFilterChange();
      tick(FILTER_DEBOUNCE_MS);
      fixture.detectChanges();

      expect(component.state()).toBe('loading');
      flush();
    }));
  });

  describe('summary line', () => {
    it('shows "Showing <Month> <Year> · N requests" using the raw response length', () => {
      mockService.getMapPoints.mockReturnValue(of([makePoint(), makePoint(), makePoint()]));
      createComponent();
      component.selectedParams.year = 2026;
      component.selectedParams.month = 11;
      render();

      expect(query('map-summary')?.textContent?.trim()).toBe('Showing November 2026 · 3 requests');
    });

    it('uses the raw response length, not the post-coordinate-filter plotted count', () => {
      mockService.getMapPoints.mockReturnValue(
        of([
          makePoint({ requestId: 'ok', lat: 38.6, lng: -90.2 }),
          makePoint({ requestId: 'bad', lat: NaN }),
        ]),
      );
      createComponent();
      component.selectedParams.year = 2026;
      component.selectedParams.month = 11;
      render();

      expect(query('map-summary')?.textContent).toContain('2 requests');
      expect(leaflet.circleMarker).toHaveBeenCalledTimes(1);
    });

    it('does not show the summary line while loading', () => {
      mockService.getMapPoints.mockReturnValue(new Subject<MapPoint[]>());
      createComponent();
      render();

      expect(query('map-summary')).toBeNull();
    });
  });

  describe('ward data gap note', () => {
    it('is shown when the selected month is on or after the gap start', () => {
      createComponent();
      component.selectedParams.year = WARD_DATA_GAP_START.year;
      component.selectedParams.month = WARD_DATA_GAP_START.month;
      render();

      expect(query('ward-data-gap-note')).not.toBeNull();
    });

    it('is shown for a later post-cutoff month', () => {
      createComponent();
      component.selectedParams.year = 2026;
      component.selectedParams.month = 11;
      render();

      expect(query('ward-data-gap-note')).not.toBeNull();
    });

    it('is not shown for a month before the gap start', () => {
      createComponent();
      component.selectedParams.year = 2026;
      component.selectedParams.month = 1;
      render();

      expect(query('ward-data-gap-note')).toBeNull();
    });

    it('is not shown for an earlier year entirely', () => {
      createComponent();
      component.selectedParams.year = 2025;
      component.selectedParams.month = 12;
      render();

      expect(query('ward-data-gap-note')).toBeNull();
    });

    it('still renders the ward filter control when the note is shown', () => {
      createComponent();
      component.selectedParams.year = 2026;
      component.selectedParams.month = 11;
      render();

      expect(query('filter-ward')).not.toBeNull();
    });
  });
});
