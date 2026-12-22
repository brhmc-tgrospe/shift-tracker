import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { format, addMonths, subMonths } from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  UserX,
  TrendingDown,
  Search,
  X,
  Plus,
  LayoutGrid,
  List
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth, User } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { isDayAbsent, isDayLate } from '../types';
import { calculateRenderedHours, formatHours, getMonthlyHolidayDates } from '../utils/hours';
import { ScheduleGrid } from './ScheduleGrid';
import { AttendanceTagModal, AttendanceShiftMapEntry } from './AttendanceTagModal';
import { AttendanceRecordsTable, AttendanceRecordRow } from './AttendanceRecordsTable';

export function AdminAttendanceView() {
  const { token } = useAuth();
  const modal = useModal();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [users, setUsers] = useState<User[]>([]);
  const [shifts, setShifts] = useState<Record<string, AttendanceShiftMapEntry>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState('All');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [modalTarget, setModalTarget] = useState<{ userId?: number; dateStr?: string } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const monthParam = format(currentDate, 'yyyy-MM');
      const [usersRes, shiftsRes] = await Promise.all([
        fetch('/api/users?sortBy=lastName', { headers: { 'Authorization': `Bearer ${token}` } }),
        fetch(`/api/shifts/all?month=${monthParam}`, { headers: { 'Authorization': `Bearer ${token}` } })
      ]);

      if (!usersRes.ok || !shiftsRes.ok) {
        throw new Error('Failed to load attendance data');
      }

      const [usersData, shiftsData] = (await Promise.all([
        usersRes.json(),
        shiftsRes.json()
      ])) as [User[], AttendanceShiftMapEntry[]];

      setUsers(usersData.filter(u => u.role === 'User'));
      const map: Record<string, AttendanceShiftMapEntry> = {};
      shiftsData.forEach(s => {
        if (s.user_id !== undefined) {
          map[`${s.user_id}-${s.date}`] = s;
        }
      });
      setShifts(map);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance data');
    } finally {
      setIsLoading(false);
    }
  }, [currentDate, token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const holidayDates = useMemo(
    () => getMonthlyHolidayDates(currentDate.getFullYear(), currentDate.getMonth(), shifts),
    [currentDate, shifts]
  );

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(users.map(u => u.department_name || 'No Department')))].sort(),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    return users.filter(u => {
      const dept = u.department_name || 'No Department';
      const matchesDept = departmentFilter === 'All' || dept === departmentFilter;
      const matchesGender = genderFilter === 'All' || u.gender === genderFilter;
      const fullName = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
      const matchesSearch =
        !query ||
        fullName.includes(query) ||
        (u.username && u.username.toLowerCase().includes(query));
      return matchesDept && matchesGender && matchesSearch;
    });
  }, [users, departmentFilter, genderFilter, debouncedSearch]);

  const groupedUsers = useMemo(() => {
    return filteredUsers.reduce((acc, u) => {
      const dept = u.department_name || 'No Department';
      if (!acc[dept]) acc[dept] = [];
      acc[dept].push(u);
      return acc;
    }, {} as Record<string, User[]>);
  }, [filteredUsers]);

  const { records, lateCount, totalLateMinutes, absentCount, totalHoursDeducted } = useMemo(() => {
    const monthPrefix = format(currentDate, 'yyyy-MM');
    const userMap = new Map<number, User>(filteredUsers.map(u => [u.id, u]));
    const rows: AttendanceRecordRow[] = [];
    let lCount = 0;
    let lMins = 0;
    let aCount = 0;
    let deducted = 0;

    (Object.entries(shifts) as [string, AttendanceShiftMapEntry][]).forEach(([key, entry]) => {
      if (!entry.date.startsWith(monthPrefix) || entry.user_id === undefined) return;
      const emp = userMap.get(entry.user_id);
      if (!emp) return;

      const late = isDayLate(entry);
      const absent = isDayAbsent(entry);
      if (!late && !absent) return;

      const isHoliday = holidayDates.has(entry.date);
      const mins = Number(entry.late_minutes) || 0;
      const scheduledHours =
        entry.shift === 'absent'
          ? 0
          : calculateRenderedHours(entry.shift, entry.date, isHoliday);
      const creditedHours = calculateRenderedHours(entry.shift, entry.date, isHoliday, entry.hours, {
        attendanceStatus: entry.attendance_status,
        lateMinutes: mins
      });

      if (late) {
        lCount++;
        lMins += mins;
        deducted += Math.max(0, scheduledHours - creditedHours);
      } else if (absent) {
        aCount++;
        deducted += scheduledHours;
      }

      rows.push({
        key,
        userId: entry.user_id,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        departmentName: emp.department_name || 'No Department',
        date: entry.date,
        scheduledShift: entry.shift,
        status: late ? 'late' : 'absent',
        lateMinutes: late ? mins : 0,
        creditedHours
      });
    });

    return {
      records: rows,
      lateCount: lCount,
      totalLateMinutes: lMins,
      absentCount: aCount,
      totalHoursDeducted: deducted
    };
  }, [shifts, filteredUsers, currentDate, holidayDates]);

  const handleSaved = (updated: AttendanceShiftMapEntry) => {
    if (updated.user_id === undefined) {
      fetchData();
      return;
    }
    const key = `${updated.user_id}-${updated.date}`;
    setShifts(prev => {
      const next = { ...prev };
      const hasNotes = Boolean(updated.public_notes && updated.public_notes.trim());
      if (
        updated.shift === 'free' &&
        updated.hours === 0 &&
        !updated.attendance_status &&
        (Number(updated.late_minutes) || 0) === 0 &&
        !hasNotes
      ) {
        delete next[key];
      } else {
        next[key] = updated;
      }
      return next;
    });
  };

  const handleClearRecord = async (row: AttendanceRecordRow) => {
    const confirmed = await modal.confirm(
      `Clear ${row.status === 'late' ? 'Late' : 'Absent'} tag for ${row.employeeName} on ${row.date}?`
    );
    if (!confirmed) return;

    try {
      const res = await fetch('/api/attendance', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          userId: row.userId,
          date: row.date,
          status: 'clear'
        })
      });
      const payload = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: AttendanceShiftMapEntry;
      };
      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error || 'Failed to clear attendance tag');
      }
      handleSaved({ ...shifts[row.key], ...payload.data });
      toast.success(`Attendance tag cleared for ${row.employeeName}.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to clear attendance tag');
    }
  };

  return (
    <div className="p-2.5 sm:p-4 md:p-6 lg:p-8 flex flex-col min-h-0 sm:h-full gap-4">
      {/* Header & Month Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">
            Attendance Tracking
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            Tag employee Late (with minutes) or Absent without modifying planned schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white dark:bg-gray-800 rounded-lg p-1 border border-gray-200 dark:border-gray-700 shadow-xs">
            <button
              type="button"
              onClick={() => setCurrentDate(subMonths(currentDate, 1))}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-5 h-5 text-gray-600 dark:text-gray-300" />
            </button>
            <span className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white min-w-[115px] text-center">
              {format(currentDate, 'MMMM yyyy')}
            </span>
            <button
              type="button"
              onClick={() => setCurrentDate(addMonths(currentDate, 1))}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-5 h-5 text-gray-600 dark:text-gray-300" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setModalTarget({})}
            disabled={users.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 text-white shadow-xs transition-colors disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Tag Late / Absent
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 p-3 rounded-lg text-sm border border-red-200 dark:border-red-800">
          {error}
        </div>
      )}

      {/* Monthly KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-red-200 dark:border-red-900/60 p-4 flex items-center gap-3 shadow-xs">
          <div className="p-2.5 rounded-lg bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Late Occurrences</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white">
              {lateCount}{' '}
              <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                ({totalLateMinutes}m total)
              </span>
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex items-center gap-3 shadow-xs">
          <div className="p-2.5 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Absent Days</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white">{absentCount}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-amber-200 dark:border-amber-900/60 p-4 flex items-center gap-3 shadow-xs">
          <div className="p-2.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400">
            <TrendingDown className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Total Hours Deducted</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white">
              {formatHours(totalHoursDeducted)}h
            </p>
          </div>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 shadow-xs">
        <div className="flex items-center gap-2">
          <label className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300">Department:</label>
          <select
            value={departmentFilter}
            onChange={e => setDepartmentFilter(e.target.value)}
            className="bg-gray-50 border border-gray-300 text-gray-900 text-xs sm:text-sm rounded-lg p-1.5 dark:bg-gray-700 dark:border-gray-600 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {departments.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300">Gender:</label>
          <select
            value={genderFilter}
            onChange={e => setGenderFilter(e.target.value)}
            className="bg-gray-50 border border-gray-300 text-gray-900 text-xs sm:text-sm rounded-lg p-1.5 dark:bg-gray-700 dark:border-gray-600 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Genders</option>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search employee..."
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            className="w-full pl-8 pr-7 py-1.5 text-xs sm:text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg sm:ml-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
              viewMode === 'grid'
                ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Monthly Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
              viewMode === 'table'
                ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Records Table
          </button>
        </div>
      </div>

      {viewMode === 'grid' ? (
        <ScheduleGrid
          currentDate={currentDate}
          groupedUsers={groupedUsers}
          shifts={shifts}
          isLoading={isLoading}
          hideSignatories={true}
          hideCoverageSummary={true}
          showAttendanceOverlay={true}
          onCellClick={(userId, dateStr) => setModalTarget({ userId, dateStr })}
        />
      ) : (
        <AttendanceRecordsTable
          records={records}
          onEdit={row => setModalTarget({ userId: row.userId, dateStr: row.date })}
          onClear={handleClearRecord}
        />
      )}

      <AttendanceTagModal
        isOpen={modalTarget !== null}
        onClose={() => setModalTarget(null)}
        onSaved={handleSaved}
        users={users}
        initialUserId={modalTarget?.userId}
        initialDate={modalTarget?.dateStr}
        defaultMonthDate={currentDate}
        shiftsMap={shifts}
        holidayDates={holidayDates}
      />
    </div>
  );
}
