import React, { useState, useMemo, useRef } from 'react';
import { format, getDaysInMonth, startOfMonth, addDays } from 'date-fns';
import { Copy, AlertCircle, Loader2, ArrowLeftRight } from 'lucide-react';
import { useAuth, User } from '../context/AuthContext';
import { SHIFTS, LATE_DISPLAY_CONFIG, isDayLate, isDayAbsent, formatShiftLabel } from '../types';
import { getMonthlyHolidayDates, calculateRenderedHours, toggleHolidayDate, formatHours } from '../utils/hours';

const AVAILABLE_SHIFTS = Object.values(SHIFTS);

interface ScheduleGridProps {
  currentDate: Date;
  groupedUsers: Record<string, User[]>;
  shifts: Record<string, any>;
  pendingChanges?: Record<string, any>;
  readOnly?: boolean;
  hideSignatories?: boolean;
  hideTotalHours?: boolean;
  isLoading?: boolean;
  onCellClick?: (userId: number, dateStr: string) => void;
  onCellMouseDown?: (userId: number, dateStr: string) => void;
  onCellMouseEnter?: (userId: number, dateStr: string) => void;
  onDuplicate?: (userId: number) => void;
  enableLegendFilter?: boolean;
  showAttendanceOverlay?: boolean;
  hideCoverageSummary?: boolean;
}

export function ScheduleGrid({
  currentDate,
  groupedUsers,
  shifts,
  pendingChanges = {},
  readOnly = false,
  hideSignatories = false,
  hideTotalHours = false,
  isLoading = false,
  onCellClick,
  onCellMouseDown,
  onCellMouseEnter,
  onDuplicate,
  enableLegendFilter = false,
  showAttendanceOverlay = false,
  hideCoverageSummary = false
}: ScheduleGridProps) {
  const { user } = useAuth();
  const isAdminOrDev = user?.role === 'Admin' || user?.role === 'Developer';

  const [activeShiftTypes, setActiveShiftTypes] = useState<Set<string>>(
    new Set(AVAILABLE_SHIFTS.map(s => s.type))
  );
  const [holidayVersion, setHolidayVersion] = useState(0);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const daysInMonth = getDaysInMonth(currentDate);
  const monthStart = startOfMonth(currentDate);
  const days = Array.from({ length: daysInMonth }, (_, i) => addDays(monthStart, i));

  const today = new Date();
  const isCurrentMonthViewing =
    currentDate.getFullYear() === today.getFullYear() &&
    currentDate.getMonth() === today.getMonth();

  const scrollToToday = () => {
    if (!tableContainerRef.current) return;
    const dayOfMonth = today.getDate();
    // Approximate column width is 42px on mobile + employee offset
    const targetScroll = Math.max(0, (dayOfMonth - 2) * 44);
    tableContainerRef.current.scrollTo({ left: targetScroll, behavior: 'smooth' });
  };

  const holidayDates = useMemo(
    () => getMonthlyHolidayDates(currentDate.getFullYear(), currentDate.getMonth(), { ...shifts, ...pendingChanges }),
    [currentDate, shifts, pendingChanges, holidayVersion]
  );

  return (
    <>
      <div className="flex-grow bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col relative select-none print:border-none print:shadow-none print:overflow-visible print:block print:h-auto print:static">
        {isLoading && (
          <div className="absolute inset-0 bg-white/50 dark:bg-gray-900/50 flex items-center justify-center z-10 print:hidden">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          </div>
        )}

        <div className="hidden print:block text-center mb-6">
          <h1 className="text-xl font-bold uppercase">
            IMISS-IT SCHEDULE {format(currentDate, 'MMMM yyyy')}
          </h1>
        </div>

        {/* Mobile Swipe Navigation & Jump Controls */}
        <div className="flex md:hidden items-center justify-between px-3 py-2 bg-gray-50/90 dark:bg-gray-800/90 border-b border-gray-200 dark:border-gray-700 text-xs print:hidden">
          <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-500 animate-pulse" />
            <span className="font-medium text-[11px]">Swipe to view days</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => tableContainerRef.current?.scrollTo({ left: 0, behavior: 'smooth' })}
              className="px-2 py-0.5 rounded bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600 font-medium hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-2xs"
            >
              Day 1
            </button>
            {isCurrentMonthViewing && (
              <button
                type="button"
                onClick={scrollToToday}
                className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition-colors shadow-2xs"
              >
                Today ({today.getDate()})
              </button>
            )}
            {!hideTotalHours && (
              <button
                type="button"
                onClick={() => {
                  if (tableContainerRef.current) {
                    tableContainerRef.current.scrollTo({ left: tableContainerRef.current.scrollWidth, behavior: 'smooth' });
                  }
                }}
                className="px-2 py-0.5 rounded bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600 font-medium hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-2xs"
              >
                Total
              </button>
            )}
          </div>
        </div>

        <div
          ref={tableContainerRef}
          className="overflow-auto flex-1 min-h-[360px] sm:min-h-0 print:overflow-visible print:max-h-none print:block print:h-auto overscroll-x-contain"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <table className="w-full border-collapse text-sm print:border-none">
            <thead className="bg-gray-50 dark:bg-gray-800/80 sticky top-0 z-20 shadow-sm print:static print:shadow-none print:bg-transparent">
              <tr>
                <th className="px-2 sm:px-4 py-2 print:px-1.5 print:py-1 text-left font-medium text-gray-500 dark:text-gray-400 border-b border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 sticky left-0 z-30 print:static w-[120px] min-w-[120px] sm:w-[160px] sm:min-w-[160px] md:min-w-[200px] print:w-[170px] print:min-w-[155px] print:max-w-[185px] print:text-[11px] print:text-gray-700 print:border-none print:bg-transparent shadow-[1px_0_0_0_rgba(0,0,0,0.05)]">
                  <div className="flex items-center justify-between">
                    <span>Employee</span>
                    <span className="text-[10px] text-gray-400 font-normal md:hidden print:hidden">Hrs</span>
                  </div>
                </th>
                {days.map(day => {
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const isWeekend = format(day, 'EEE') === 'Sun' || format(day, 'EEE') === 'Sat';
                  const isHoliday = holidayDates.has(dateStr);

                  const canToggleHoliday = !readOnly && isAdminOrDev && !showAttendanceOverlay;

                  return (
                    <th
                      key={day.toISOString()}
                      className={`px-1 sm:px-2 py-1.5 sm:py-2 print:px-0 print:py-1 text-center font-medium text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700 min-w-[42px] sm:min-w-[46px] md:min-w-[50px] print:min-w-[22px] print:border-none print:bg-transparent ${isWeekend ? 'bg-gray-100 dark:bg-gray-800/90 print:bg-transparent' : ''
                        } ${canToggleHoliday ? 'cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors' : ''}`}
                      title={
                        canToggleHoliday
                          ? isHoliday
                            ? 'Holiday: Click to remove holiday'
                            : 'Click to mark as holiday'
                          : isHoliday
                            ? 'Philippine Holiday'
                            : undefined
                      }
                      onClick={() => {
                        if (canToggleHoliday) {
                          toggleHolidayDate(
                            currentDate.getFullYear(),
                            currentDate.getMonth(),
                            dateStr,
                            { ...shifts, ...pendingChanges }
                          );
                          setHolidayVersion(v => v + 1);
                        }
                      }}
                    >
                      <div className="flex items-center justify-center gap-0.5 sm:gap-1">
                        <span className="text-[10px] sm:text-xs print:text-[9px] uppercase">{format(day, 'EEE')}</span>
                        {isHoliday && (
                          <span
                            className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 ring-2 ring-amber-300 dark:ring-amber-800"
                            title="Philippine Holiday"
                          />
                        )}
                      </div>
                      <div
                        className={`text-xs sm:text-sm print:text-xs font-semibold ${isHoliday
                            ? 'text-amber-600 dark:text-amber-400'
                            : isWeekend
                              ? 'text-red-500'
                              : ''
                          }`}
                      >
                        {format(day, 'd')}
                      </div>
                    </th>
                  );
                })}
                {!hideTotalHours && (
                  <th className="px-3 sm:px-4 py-2 print:hidden text-center font-bold text-gray-700 dark:text-gray-300 border-b border-l border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 md:sticky md:right-0 md:z-30 min-w-[70px] sm:min-w-[80px]">
                    Total Hrs
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {!isLoading && Object.keys(groupedUsers).length === 0 && (
                <tr>
                  <td
                    colSpan={days.length + (hideTotalHours ? 1 : 2)}
                    className="px-4 py-12 text-center text-sm text-gray-500 dark:text-gray-400"
                  >
                    No employees found matching your search or filters.
                  </td>
                </tr>
              )}
              {(Object.entries(groupedUsers) as [string, User[]][]).sort((a, b) => {
                const order = [
                  'IT Regular',
                  'Audio/Visual and Stock Management',
                  'Technical Support',
                  'Network Management',
                  'HOMIS Support',
                  'System Development'
                ];
                const indexA = order.indexOf(a[0]);
                const indexB = order.indexOf(b[0]);
                if (indexA !== -1 && indexB !== -1) return indexA - indexB;
                if (indexA !== -1) return -1;
                if (indexB !== -1) return 1;
                return a[0].localeCompare(b[0]);
              }).map(([dept, deptUsers]) => (
                <React.Fragment key={dept}>
                  <tr className="bg-gray-100 dark:bg-gray-900/50 print:bg-gray-100 print-dept-header print:break-after-avoid">
                    <td colSpan={days.length + (hideTotalHours ? 1 : 2)} className={`p-0 border-y border-gray-200 dark:border-gray-700 print:border-none print:bg-gray-100 print:text-gray-900 ${!hideTotalHours ? 'print:hidden' : ''}`}>
                      <div className="sticky left-0 print:static inline-flex items-center px-2 sm:px-4 py-1.5 sm:py-2 print:py-1 print:px-1.5 print:text-[11px] print:text-gray-800 font-semibold text-gray-700 dark:text-gray-300">
                        {dept}
                      </div>
                    </td>
                    {!hideTotalHours && (
                      <td colSpan={days.length + 1} className="p-0 border-y border-gray-200 dark:border-gray-700 hidden print:table-cell print:border-none print:bg-gray-100 print:text-gray-900">
                        <div className="sticky left-0 print:static inline-flex items-center px-2 sm:px-4 py-1.5 print:py-1 print:px-1.5 print:text-[11px] print:text-gray-800 font-semibold text-gray-700 dark:text-gray-300">
                          {dept}
                        </div>
                      </td>
                    )}
                  </tr>
                  {deptUsers.map(u => {
                    let totalHours = 0;
                    let scheduledHours = 0;
                    days.forEach(day => {
                      const dateStr = format(day, 'yyyy-MM-dd');
                      const key = `${u.id}-${dateStr}`;
                      const activeData = pendingChanges[key] || shifts[key];
                      const isHoliday = holidayDates.has(dateStr);
                      if (activeData) {
                        const shiftType = AVAILABLE_SHIFTS.find(s => s.type === activeData.shift) || SHIFTS['on-leave'];
                        const baseShiftKey = shiftType && shiftType.type !== 'free' ? activeData.shift : 'free';
                        const attendanceOpts = showAttendanceOverlay
                          ? { attendanceStatus: activeData.attendance_status, lateMinutes: activeData.late_minutes }
                          : undefined;
                        if (showAttendanceOverlay) {
                          const scheduledShiftKey = activeData.shift === 'absent' ? 'free' : baseShiftKey;
                          scheduledHours += calculateRenderedHours(scheduledShiftKey, dateStr, isHoliday);
                          totalHours += calculateRenderedHours(baseShiftKey, dateStr, isHoliday, activeData.hours, attendanceOpts);
                        } else {
                          totalHours += calculateRenderedHours(baseShiftKey, dateStr, isHoliday, activeData.hours);
                        }
                      } else {
                        const baseH = calculateRenderedHours(undefined, dateStr, isHoliday);
                        totalHours += baseH;
                        scheduledHours += baseH;
                      }
                    });
                    const hasAttendanceDeduction = showAttendanceOverlay && Math.abs(totalHours - scheduledHours) > 1e-6;
                    const isExactTarget = Math.abs(totalHours - 176) < 1e-6;

                    return (
                      <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 group print:bg-transparent">
                        <td className="px-2 sm:px-4 py-1.5 sm:py-2 print:px-1.5 print:py-0.5 print:align-middle border-b border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 sticky left-0 z-10 print:static print:w-[170px] print:min-w-[155px] print:max-w-[185px] group-hover:bg-gray-50 dark:group-hover:bg-gray-700/30 print:border-none print:bg-transparent shadow-[1px_0_0_0_rgba(0,0,0,0.05)]">
                          <div className="flex items-center justify-between gap-1 sm:gap-2 print:block">
                            <div className="font-medium text-gray-900 dark:text-white truncate print:block print:w-full print:max-w-[175px] print:overflow-visible print:whitespace-normal print:text-clip print:text-[11px] print:leading-tight print:text-gray-900 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-1.5 min-w-0" title={`${u.firstName} ${u.lastName}`}>
                              <div className="flex items-center gap-1 min-w-0 print:block">
                                <span className="truncate text-xs sm:text-sm print:block print:whitespace-normal print:overflow-visible print:text-clip print:break-words print:text-[11px] print:leading-tight">{u.firstName} {u.lastName}</span>
                                {u.gender && (
                                  <span className={`text-[9px] sm:text-[10px] px-1 py-0.2 rounded font-semibold flex-shrink-0 print:hidden ${u.gender === 'Female'
                                      ? 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300'
                                      : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                                    }`}>
                                    {u.gender === 'Female' ? 'F' : 'M'}
                                  </span>
                                )}
                              </div>
                              {!hideTotalHours && (
                                <span className={`text-[10px] font-bold md:hidden flex-shrink-0 print:hidden ${isExactTarget && !hasAttendanceDeduction ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                                  }`}>
                                  {formatHours(totalHours)}h
                                </span>
                              )}
                            </div>
                            {!readOnly && onDuplicate && (
                              <button
                                onClick={() => onDuplicate(u.id)}
                                title="Copy schedule from previous month"
                                className="text-gray-400 hover:text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 sm:p-1 print:hidden flex-shrink-0"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        {days.map(day => {
                          const dateStr = format(day, 'yyyy-MM-dd');
                          const key = `${u.id}-${dateStr}`;
                          const activeData = pendingChanges[key] || shifts[key];

                          let cellContent: React.ReactNode = '-';
                          let cellColor = '';
                          let attendanceTooltip: string | null = null;
                          const isHolidayCell = holidayDates.has(dateStr);
                          const isLateOverlay = showAttendanceOverlay && isDayLate(activeData);
                          const isAbsentOverlay = showAttendanceOverlay && isDayAbsent(activeData);

                          if (isLateOverlay && activeData) {
                            const lateMins = Number(activeData.late_minutes) || 0;
                            const cellNetHours = calculateRenderedHours(
                              activeData.shift,
                              dateStr,
                              isHolidayCell,
                              activeData.hours,
                              { attendanceStatus: activeData.attendance_status, lateMinutes: lateMins }
                            );
                            cellColor = LATE_DISPLAY_CONFIG.colorClass;
                            cellContent = (
                              <div className="flex flex-col items-center justify-center leading-none gap-0.5">
                                <span className="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-tight">LATE</span>
                                <span className="text-[8px] sm:text-[9px] font-semibold opacity-95">{lateMins}m</span>
                              </div>
                            );
                            attendanceTooltip = `Late: ${lateMins} min${lateMins === 1 ? '' : 's'} • Shift: ${formatShiftLabel(activeData.shift)} (${formatHours(cellNetHours)}h credited)`;
                          } else if (isAbsentOverlay && activeData) {
                            cellColor = SHIFTS['absent'].colorClass;
                            cellContent = (
                              <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-tight">ABSENT</span>
                            );
                            attendanceTooltip = `Absent • Scheduled: ${formatShiftLabel(activeData.shift)} (0h credited)`;
                          } else if (activeData) {
                            const shiftType = AVAILABLE_SHIFTS.find(s => s.type === activeData.shift) || SHIFTS['on-leave'];
                            if (shiftType && shiftType.type !== 'free') {
                              const isFilteredOut = enableLegendFilter && !activeShiftTypes.has(shiftType.type);
                              cellContent = shiftType.type;
                              cellColor = isFilteredOut
                                ? 'bg-gray-50/50 dark:bg-gray-800/30 text-gray-300 dark:text-gray-600 border border-dashed border-gray-200 dark:border-gray-700 opacity-50'
                                : shiftType.colorClass;
                            }
                          }

                          const dayOfWeek = format(day, 'EEE');
                          const isWeekend = dayOfWeek === 'Sat' || dayOfWeek === 'Sun';
                          if (cellContent === '-' && isWeekend) {
                            cellContent = dayOfWeek.toUpperCase();
                          }

                          const isPending = !!pendingChanges[key];
                          const hasPublicNotes = Boolean(activeData?.public_notes && activeData.public_notes.trim() !== '');
                          const showTooltip = hasPublicNotes || Boolean(attendanceTooltip);

                          return (
                            <td
                              key={dateStr}
                              className={`group/cell relative border-b border-gray-200 dark:border-gray-700 text-center p-0.5 sm:p-1 print:px-[0.5px] print:py-[2px] transition-colors print:border-none ${!readOnly ? 'cursor-pointer' : ''
                                } ${isPending ? 'opacity-80 border-dashed border-2 border-indigo-400' : ''
                                } ${isWeekend && !activeData ? 'bg-gray-50 dark:bg-gray-800/80 print:bg-transparent' : ''}`}
                              onMouseDown={() => !readOnly && onCellMouseDown?.(u.id, dateStr)}
                              onMouseEnter={() => !readOnly && onCellMouseEnter?.(u.id, dateStr)}
                              onClick={() => !readOnly && onCellClick?.(u.id, dateStr)}
                            >
                              <div
                                className={`w-full h-7 sm:h-8 print:h-5 flex items-center justify-center rounded text-[11px] sm:text-xs print:text-[8.5px] print:tracking-tight print:whitespace-nowrap print:px-[1px] font-semibold relative select-none ${cellColor || 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400 print:text-gray-600'}`}
                              >
                                {cellContent}
                                {hasPublicNotes && (
                                  <div className={`absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full print:hidden shadow-sm ${isLateOverlay ? 'bg-white' : 'bg-indigo-500 dark:bg-indigo-400'}`} />
                                )}
                                {showTooltip && (
                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover/cell:block w-max max-w-[220px] bg-gray-900 dark:bg-gray-700 text-white text-xs rounded p-2 z-[60] shadow-lg text-left whitespace-normal break-words pointer-events-none space-y-1">
                                    {attendanceTooltip && (
                                      <div className={isLateOverlay ? 'font-semibold text-red-300' : 'font-semibold text-gray-200'}>
                                        {attendanceTooltip}
                                      </div>
                                    )}
                                    {hasPublicNotes && (
                                      <div className={attendanceTooltip ? 'pt-1 border-t border-gray-700 dark:border-gray-600' : ''}>
                                        {activeData.public_notes}
                                      </div>
                                    )}
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900 dark:border-t-gray-700" />
                                  </div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                        {!hideTotalHours && (
                          <td className={`px-2 sm:px-4 py-2 print:hidden border-b border-l border-gray-200 dark:border-gray-700 text-center font-bold md:sticky md:right-0 bg-white dark:bg-gray-800 group-hover:bg-gray-50 dark:group-hover:bg-gray-700/30 ${isExactTarget && !hasAttendanceDeduction ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                            }`}>
                            <div className="flex flex-col items-center justify-center leading-tight">
                              <div className="flex items-center justify-center gap-1 text-xs sm:text-sm">
                                {formatHours(totalHours)}h
                                {!showAttendanceOverlay && !isExactTarget && (
                                  <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 print:hidden flex-shrink-0" aria-label="Must be exactly 176 hours" />
                                )}
                              </div>
                              {hasAttendanceDeduction && (
                                <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500">
                                  /{formatHours(scheduledHours)}h
                                </span>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}
              {/* Daily Coverage Summary */}
              {!readOnly && !showAttendanceOverlay && !hideCoverageSummary && (() => {
                const allUsers = Object.values(groupedUsers).flat();
                return (
                  <>
                    <tr className="bg-gray-100 dark:bg-gray-900/50 print:hidden">
                      <td colSpan={days.length + (hideTotalHours ? 1 : 2)} className="p-0 border-y border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-900/50">
                        <div className="sticky left-0 inline-flex items-center px-2 sm:px-4 py-1.5 font-semibold text-gray-700 dark:text-gray-300 text-xs">
                          Daily Shift Coverage
                        </div>
                      </td>
                    </tr>
                    <tr className="print:hidden">
                      <td className="px-2 sm:px-4 py-1 border-b border-r border-gray-200 dark:border-gray-700 bg-amber-50 dark:bg-amber-900/20 sticky left-0 z-10 text-xs font-semibold text-amber-800 dark:text-amber-300 shadow-[1px_0_0_0_rgba(0,0,0,0.05)]">
                        12h-m
                      </td>
                      {days.map(day => {
                        const dateStr = format(day, 'yyyy-MM-dd');
                        let count = 0;
                        allUsers.forEach(u => {
                          const key = `${u.id}-${dateStr}`;
                          const data = pendingChanges[key] || shifts[key];
                          if (data?.shift === '12h-m') count++;
                        });
                        const isOk = count >= 2;
                        return (
                          <td key={dateStr} className={`border-b border-gray-200 dark:border-gray-700 text-center p-0.5 sm:p-1`}>
                            <div className={`w-full h-6 flex items-center justify-center rounded text-xs font-bold ${isOk ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300' :
                                'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                              }`}>
                              {count}
                            </div>
                          </td>
                        );
                      })}
                      {!hideTotalHours && <td className="border-b border-l border-gray-200 dark:border-gray-700 md:sticky md:right-0 bg-white dark:bg-gray-800"></td>}
                    </tr>
                    <tr className="print:hidden">
                      <td className="px-2 sm:px-4 py-1 border-b border-r border-gray-200 dark:border-gray-700 bg-blue-50 dark:bg-blue-900/20 sticky left-0 z-10 text-xs font-semibold text-blue-800 dark:text-blue-300 shadow-[1px_0_0_0_rgba(0,0,0,0.05)]">
                        12h-e
                      </td>
                      {days.map(day => {
                        const dateStr = format(day, 'yyyy-MM-dd');
                        let count = 0;
                        allUsers.forEach(u => {
                          const key = `${u.id}-${dateStr}`;
                          const data = pendingChanges[key] || shifts[key];
                          if (data?.shift === '12h-e') count++;
                        });
                        const isOk = count === 2;
                        return (
                          <td key={dateStr} className={`border-b border-gray-200 dark:border-gray-700 text-center p-0.5 sm:p-1`}>
                            <div className={`w-full h-6 flex items-center justify-center rounded text-xs font-bold ${count === 0 ? 'text-gray-300 dark:text-gray-600' :
                                isOk ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300' :
                                  'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                              }`}>
                              {count}
                            </div>
                          </td>
                        );
                      })}
                      {!hideTotalHours && <td className="border-b border-l border-gray-200 dark:border-gray-700 md:sticky md:right-0 bg-white dark:bg-gray-800"></td>}
                    </tr>
                    <tr className="print:hidden">
                      <td className="px-2 sm:px-4 py-1 border-b border-r border-gray-200 dark:border-gray-700 bg-rose-50 dark:bg-rose-900/20 sticky left-0 z-10 text-xs font-semibold text-rose-800 dark:text-rose-300 shadow-[1px_0_0_0_rgba(0,0,0,0.05)]">
                        Day Off
                      </td>
                      {days.map(day => {
                        const dateStr = format(day, 'yyyy-MM-dd');
                        let count = 0;
                        allUsers.forEach(u => {
                          const key = `${u.id}-${dateStr}`;
                          const data = pendingChanges[key] || shifts[key];
                          if (data?.shift === 'off') count++;
                        });
                        return (
                          <td key={dateStr} className={`border-b border-gray-200 dark:border-gray-700 text-center p-0.5 sm:p-1`}>
                            <div className={`w-full h-6 flex items-center justify-center rounded text-xs font-bold ${count === 0 ? 'text-gray-300 dark:text-gray-600' :
                                'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                              }`}>
                              {count}
                            </div>
                          </td>
                        );
                      })}
                      {!hideTotalHours && <td className="border-b border-l border-gray-200 dark:border-gray-700 md:sticky md:right-0 bg-white dark:bg-gray-800"></td>}
                    </tr>
                  </>
                );
              })()}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`mt-8 text-sm ${hideSignatories ? 'block' : 'hidden print:block'} print:mt-4 signatories-container`}>
        <div className="font-bold mb-2 print:text-xs">LEGEND:</div>
        <div className="flex flex-wrap gap-4 print:gap-2 mb-12 print:mb-6">
          {AVAILABLE_SHIFTS.filter(s => s.type !== 'free' && s.type !== 'N/A' && s.type !== 'on-leave' && s.type !== 'absent').map(st => {
            const isActive = activeShiftTypes.has(st.type);
            return (
              <div
                key={st.type}
                className={`flex items-center gap-2 print:gap-1 print:text-xs ${enableLegendFilter ? 'cursor-pointer hover:opacity-80 transition-opacity select-none' : ''} ${!isActive && enableLegendFilter ? 'opacity-40 grayscale' : ''}`}
                onClick={() => {
                  if (!enableLegendFilter) return;
                  setActiveShiftTypes(prev => {
                    const next = new Set(prev);
                    if (next.has(st.type)) next.delete(st.type);
                    else next.add(st.type);
                    return next;
                  });
                }}
              >
                <div className={`w-8 h-6 print:w-auto print:min-w-6 print:h-4 print:px-1.5 print:whitespace-nowrap rounded flex items-center justify-center text-xs print:text-[9px] font-semibold ${st.colorClass.split(' ').filter(c => !c.includes('hover')).join(' ')}`}>
                  {st.type}
                </div>
                <span>- {st.label}</span>
              </div>
            );
          })}
        </div>

        {!hideSignatories && (
          <div className="flex justify-between items-end mt-16 print:mt-10 print:text-xs">
            <div>
              <div className="mb-2">Prepared by:</div>
              <div className="h-14 print:h-12" />
              <div className="border-t border-black min-w-[250px] print:min-w-[200px] pt-1 inline-block">
                <div className="font-bold">VLADIMIR M . PIANDO, MIS</div>
                <div>CMT III, Head, IMISS-IT Office</div>
              </div>
            </div>
            <div>
              <div className="mb-2">Approved by:</div>
              <div className="h-14 print:h-12" />
              <div className="border-t border-black min-w-[350px] print:min-w-[280px] pt-1 inline-block">
                <div className="font-bold">ERIC RAYMOND N. RABORAR, MD, MPA - HEDM, MMHoA, FPS MS</div>
                <div>Medical Center Chief II</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
