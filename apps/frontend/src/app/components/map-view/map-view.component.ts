import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { Subject, Subscription, merge, of } from 'rxjs';
import { debounceTime, switchMap } from 'rxjs/operators';
import { CsbRequestsService } from '../../services/csb-requests.service';
import { environment } from '../../../environments/environment';
import type { CsbFilterOptions, MapPoint, MapPointsParams } from '@org/types';

export type MapViewState = 'loading' | 'error' | 'empty' | 'ready';

/** Center of St. Louis, used as the initial map view. */
export const MAP_CENTER_LAT = 38.63;
export const MAP_CENTER_LNG = -90.24;
export const MAP_INITIAL_ZOOM = 12;

/**
 * Marker appearance: the app's existing blue. Same hex as the Tailwind
 * `stl-blue` color and the bar color in group-chart (and the other charts).
 */
export const MARKER_COLOR = '#003DA5';
export const MARKER_RADIUS = 4;

export const UNKNOWN_ADDRESS = 'Unknown address';
export const UNKNOWN_PROBLEM = 'Unknown problem';
export const UNKNOWN_STATUS = 'Unknown status';
export const UNKNOWN_DATE = 'Unknown date';

/** Debounce window for filter changes before a new request is sent. */
export const FILTER_DEBOUNCE_MS = 300;

/**
 * First year/month for which ward data is known to be unreliable: API-synced
 * requests from this point onward lack a real ward boundary lookup (no
 * production shapefile sourced yet, decision-017). Ward values before this
 * cutoff come from the historical CSV data and are not affected.
 */
export const WARD_DATA_GAP_START = { year: 2026, month: 3 };

/** Fixed 1-12 month list, used for the month filter and display labels. */
export const MONTHS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'January' }, { value: 2, label: 'February' },
  { value: 3, label: 'March' },   { value: 4, label: 'April' },
  { value: 5, label: 'May' },     { value: 6, label: 'June' },
  { value: 7, label: 'July' },    { value: 8, label: 'August' },
  { value: 9, label: 'September' }, { value: 10, label: 'October' },
  { value: 11, label: 'November' }, { value: 12, label: 'December' },
];

/** Returns the month's label (e.g. "November"), or the numeric value as a string if unrecognized. */
function monthLabel(month: number): string {
  return MONTHS.find((m) => m.value === month)?.label ?? String(month);
}

/**
 * True when the given year/month is on or after WARD_DATA_GAP_START, i.e.
 * ward filtering is not reliable for that month (decision-017 / decision-021).
 */
export function isWardDataGapMonth(year: number, month: number): boolean {
  if (year > WARD_DATA_GAP_START.year) return true;
  if (year < WARD_DATA_GAP_START.year) return false;
  return month >= WARD_DATA_GAP_START.month;
}

/**
 * Builds the empty-state message naming the selected month/year plainly,
 * e.g. "No requests with locations for November 2026".
 */
export function buildEmptyStateMessage(year: number, month: number): string {
  return `No requests with locations for ${monthLabel(month)} ${year}`;
}

/** Returns the trimmed text, or null when the value is null, undefined, empty or whitespace-only. */
function presentText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Formats an ISO date string as en-US in UTC (the backend scopes requests by
 * UTC month, decision-008), or returns null when missing or unparseable.
 */
function formatOpenedDate(value: string | null | undefined): string | null {
  const text = presentText(value);
  if (text === null) return null;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-US', { timeZone: 'UTC' });
}

function buildPopupRow(
  field: string,
  label: string,
  value: string,
): HTMLElement {
  const row = document.createElement('div');
  const labelElement = document.createElement('span');
  labelElement.className = 'font-semibold';
  labelElement.textContent = `${label}: `;
  const valueElement = document.createElement('span');
  valueElement.setAttribute('data-field', field);
  valueElement.textContent = value;
  row.appendChild(labelElement);
  row.appendChild(valueElement);
  return row;
}

/**
 * Builds the popup body for a map point using DOM nodes and textContent only,
 * so values from the public API can never be interpreted as HTML.
 */
export function buildPopupContent(point: MapPoint): HTMLElement {
  const container = document.createElement('div');
  container.appendChild(
    buildPopupRow('address', 'Address', presentText(point?.address) ?? UNKNOWN_ADDRESS),
  );
  container.appendChild(
    buildPopupRow('problem', 'Problem', presentText(point?.problemName) ?? UNKNOWN_PROBLEM),
  );
  container.appendChild(
    buildPopupRow('status', 'Status', presentText(point?.status) ?? UNKNOWN_STATUS),
  );
  container.appendChild(
    buildPopupRow('opened', 'Opened', formatOpenedDate(point?.dateTimeInit) ?? UNKNOWN_DATE),
  );
  return container;
}

@Component({
  selector: 'app-map-view',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './map-view.component.html',
})
export class MapViewComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly csbService = inject(CsbRequestsService);

  @ViewChild('mapContainer') mapContainer?: ElementRef<HTMLElement>;

  /**
   * A signal, so state changes made during ngAfterViewInit re-render the view
   * without an ExpressionChangedAfterItHasBeenChecked error (NG0100).
   */
  readonly state = signal<MapViewState>('loading');

  readonly months = MONTHS;

  filters: CsbFilterOptions = {
    neighborhoods: [],
    wards: [],
    statuses: [],
    groups: [],
    problemCodes: [],
    years: [],
  };

  /**
   * Currently selected filter params. Year and month are always populated
   * (seeded to the current UTC year/month, decision-008); the rest start
   * empty ("All").
   */
  selectedParams: MapPointsParams = {
    year: new Date().getUTCFullYear(),
    month: new Date().getUTCMonth() + 1,
    neighborhood: '',
    ward: '',
    status: '',
    group: '',
    problemCode: '',
  };

  /** Raw count from the last API response (before any coordinate filtering). */
  requestCount: number | null = null;

  private readonly filterChange$ = new Subject<MapPointsParams>();

  private map: L.Map | null = null;
  private layerGroup: L.LayerGroup | null = null;
  private canvasRenderer: L.Renderer | null = null;
  private subscription: Subscription | null = null;

  ngOnInit(): void {
    this.csbService.getFilterOptions().subscribe({
      next: (options) => {
        this.filters = options;
      },
      error: (error: unknown) => {
        console.error('MapViewComponent: failed to load filter options.', error);
      },
    });
  }

  ngAfterViewInit(): void {
    const container = this.mapContainer?.nativeElement;
    if (!container) {
      console.error('MapViewComponent: map container element was not found; the map cannot be created.');
      this.state.set('error');
      return;
    }

    try {
      this.map = L.map(container, {
        center: [MAP_CENTER_LAT, MAP_CENTER_LNG],
        zoom: MAP_INITIAL_ZOOM,
      });
      L.tileLayer(environment.mapTileUrl, {
        attribution: environment.mapAttribution,
      }).addTo(this.map);
      this.canvasRenderer = L.canvas();
      this.layerGroup = L.layerGroup();
      this.layerGroup.addTo(this.map);
    } catch (error: unknown) {
      console.error('MapViewComponent: failed to create the Leaflet map.', error);
      this.releaseMap();
      this.state.set('error');
      return;
    }

    // Every request (the initial load and every later filter change) is
    // funneled through this single switchMap, so an older in-flight request
    // -- including the initial one -- is always cancelled by a newer one
    // (decision-022). Only the *debounce* is skipped for the initial load:
    // `of(initialParams)` emits synchronously and is merged alongside the
    // debounced filterChange$ stream, so the very first request goes out
    // immediately on open while every later change still waits out
    // FILTER_DEBOUNCE_MS before triggering a request.
    const initialLoad$ = of({ ...this.selectedParams });
    const debouncedChanges$ = this.filterChange$.pipe(debounceTime(FILTER_DEBOUNCE_MS));

    this.subscription = merge(initialLoad$, debouncedChanges$)
      .pipe(
        switchMap((params) => {
          this.state.set('loading');
          this.requestCount = null;
          return this.csbService.getMapPoints(params);
        }),
      )
      .subscribe({
        next: (points) => this.showPoints(points ?? []),
        error: (error: unknown) => {
          console.error('MapViewComponent: failed to load map points.', error);
          this.requestCount = null;
          this.state.set('error');
        },
      });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.subscription = null;
    this.releaseMap();
  }

  /** Called by each filter control's change handler. */
  onFilterChange(): void {
    this.filterChange$.next({ ...this.selectedParams });
  }

  /** The display label for a given month number, e.g. 11 -> "November". */
  monthLabelFor(month: number | undefined): string {
    return monthLabel(month ?? 0);
  }

  /** Whether the currently selected year/month falls in the known ward-data gap. */
  isWardGapSelected(): boolean {
    const year = this.selectedParams.year;
    const month = this.selectedParams.month;
    if (year === undefined || month === undefined) return false;
    return isWardDataGapMonth(year, month);
  }

  /** The empty-state message for the currently selected year/month. */
  emptyStateMessage(): string {
    const year = this.selectedParams.year ?? new Date().getUTCFullYear();
    const month = this.selectedParams.month ?? new Date().getUTCMonth() + 1;
    return buildEmptyStateMessage(year, month);
  }

  /** Removes the map (if any) and drops all Leaflet references; safe to call repeatedly. */
  private releaseMap(): void {
    try {
      this.map?.remove();
    } catch (error: unknown) {
      console.error('MapViewComponent: failed to remove the Leaflet map.', error);
    }
    this.map = null;
    this.layerGroup = null;
    this.canvasRenderer = null;
  }

  private showPoints(points: MapPoint[]): void {
    this.requestCount = points.length;

    const layerGroup = this.layerGroup;
    if (!layerGroup) return;

    layerGroup.clearLayers();
    let plotted = 0;
    for (const point of points) {
      if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
      const marker = L.circleMarker([point.lat, point.lng], {
        renderer: this.canvasRenderer ?? undefined,
        radius: MARKER_RADIUS,
        color: MARKER_COLOR,
      });
      // Lazy: the popup DOM is only built when the popup is opened.
      marker.bindPopup(() => buildPopupContent(point));
      layerGroup.addLayer(marker);
      plotted++;
    }
    this.state.set(plotted === 0 ? 'empty' : 'ready');
  }
}
