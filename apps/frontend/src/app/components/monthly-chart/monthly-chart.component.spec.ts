import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { MonthlyChartComponent } from './monthly-chart.component';
import { CsbRequestsService } from '../../services/csb-requests.service';
import type { MonthlyCount } from '@org/types';

const mockService = {
  getMonthlyStats: jest.fn(),
};

describe('MonthlyChartComponent', () => {
  let component: MonthlyChartComponent;
  let fixture: ComponentFixture<MonthlyChartComponent>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  async function createComponent() {
    await TestBed.configureTestingModule({
      imports: [MonthlyChartComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CsbRequestsService, useValue: mockService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MonthlyChartComponent);
    component = fixture.componentInstance;
  }

  it('starts in a loading state before data arrives', async () => {
    mockService.getMonthlyStats.mockReturnValue(of([]));
    await createComponent();

    expect(component.loading).toBe(true);
  });

  it('fetches and renders chart data on init', async () => {
    const stats: MonthlyCount[] = [
      { year: 2025, month: 1, label: 'Jan 2025', count: 12 },
      { year: 2025, month: 2, label: 'Feb 2025', count: 7 },
    ];
    mockService.getMonthlyStats.mockReturnValue(of(stats));
    await createComponent();

    fixture.detectChanges();

    expect(mockService.getMonthlyStats).toHaveBeenCalled();
    expect(component.monthlyData).toEqual(stats);
    expect(component.chartData.labels).toEqual(['Jan 2025', 'Feb 2025']);
    expect((component.chartData.datasets[0] as { data: number[] }).data).toEqual([12, 7]);
    expect(component.loading).toBe(false);
  });

  it('handles an empty response without crashing', async () => {
    mockService.getMonthlyStats.mockReturnValue(of([]));
    await createComponent();

    fixture.detectChanges();

    expect(component.monthlyData).toEqual([]);
    expect(component.chartData.labels).toEqual([]);
    expect(component.chartData.datasets[0]).toEqual(
      expect.objectContaining({ data: [] })
    );
    expect(component.loading).toBe(false);
  });

  it('clears the loading state on error and leaves chart data empty', async () => {
    mockService.getMonthlyStats.mockReturnValue(throwError(() => new Error('Network error')));
    await createComponent();

    fixture.detectChanges();

    expect(component.loading).toBe(false);
    expect(component.monthlyData).toEqual([]);
    expect(component.chartData).toEqual({ labels: [], datasets: [] });
  });
});
