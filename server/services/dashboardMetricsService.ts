export interface DashboardMetricUserRow {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  department_id: number | null;
  department_name: string | null;
  shift: string | null;
  hours: number | null;
  public_notes: string | null;
}

export interface DashboardMetricGroup {
  count: number;
  users: DashboardMetricUserRow[];
}

export interface DashboardMetricsResponse {
  working: DashboardMetricGroup;
  dayOff: DashboardMetricGroup;
  onLeave: DashboardMetricGroup;
  onHoliday: DashboardMetricGroup;
}

/**
 * Categorizes employee shift rows for a single day into dashboard metric buckets.
 */
export function categorizeDashboardMetrics(
  rows: readonly DashboardMetricUserRow[]
): DashboardMetricsResponse {
  const working: DashboardMetricUserRow[] = [];
  const dayOff: DashboardMetricUserRow[] = [];
  const onLeave: DashboardMetricUserRow[] = [];
  const onHoliday: DashboardMetricUserRow[] = [];

  for (const row of rows) {
    const normalizedShift = (row.shift ?? '').trim().toLowerCase();

    if (!normalizedShift || normalizedShift === 'free' || normalizedShift === 'off') {
      dayOff.push(row);
    } else if (normalizedShift === 'on-leave') {
      onLeave.push(row);
    } else if (normalizedShift === 'holiday') {
      onHoliday.push(row);
    } else if (normalizedShift !== 'n/a' && normalizedShift !== 'absent') {
      working.push(row);
    }
  }

  return {
    working: { count: working.length, users: working },
    dayOff: { count: dayOff.length, users: dayOff },
    onLeave: { count: onLeave.length, users: onLeave },
    onHoliday: { count: onHoliday.length, users: onHoliday },
  };
}
