import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import * as L from 'leaflet';
import type { Subscription } from 'rxjs';
import { CsbRequestsService } from '../../services/csb-requests.service';
import { environment } from '../../../environments/environment';
import type { MapPoint } from '@org/types';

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
  templateUrl: './map-view.component.html',
})
export class MapViewComponent implements AfterViewInit, OnDestroy {
  private readonly csbService = inject(CsbRequestsService);

  @ViewChild('mapContainer') mapContainer?: ElementRef<HTMLElement>;

  /**
   * A signal, so state changes made during ngAfterViewInit re-render the view
   * without an ExpressionChangedAfterItHasBeenChecked error (NG0100).
   */
  readonly state = signal<MapViewState>('loading');

  private map: L.Map | null = null;
  private layerGroup: L.LayerGroup | null = null;
  private canvasRenderer: L.Renderer | null = null;
  private subscription: Subscription | null = null;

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

    this.loadPoints();
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.subscription = null;
    this.releaseMap();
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

  private loadPoints(): void {
    this.subscription?.unsubscribe();
    this.state.set('loading');
    // No year/month: the backend defaults to the current month (decision-008).
    this.subscription = this.csbService.getMapPoints({}).subscribe({
      next: (points) => this.showPoints(points ?? []),
      error: (error: unknown) => {
        console.error('MapViewComponent: failed to load map points for the current month.', error);
        this.state.set('error');
      },
    });
  }

  private showPoints(points: MapPoint[]): void {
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
