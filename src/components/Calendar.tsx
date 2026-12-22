import React, { useState, useMemo } from 'react';
import { getDaysInMonth, getFirstDayOfMonth, formatYYYYMMDD, DAY_NAMES, MONTH_NAMES } from '../utils/date';
import { DayData, SHIFTS, LATE_DISPLAY_CONFIG, isDayLate, isDayAbsent } from '../types';
import { ShiftModal } from './ShiftModal';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, MessageSquare, Globe } from 'lucide-react';
import { calculateRenderedHours, formatHours, getMonthlyHolidayDates } from '../utils/hours';

interface CalendarProps {
  currentYear: number;
  currentMonth: number;
  onChangeMonth: (month: number) => void;
  onChangeYear: (year: number) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onPrevYear: () => void;
  onNextYear: () => void;
  dayDataMap: Record<string, DayData>;
  onUpdateDay: (data: DayData) => void;
  readOnly?: boolean;
  allowNotesEdit?: boolean;
}

export function Calendar({
  currentYear,
  currentMonth,
  onChangeMonth,
  onChangeYear,
  onPrevMonth,
  onNextMonth,
  onPrevYear,
  onNextYear,
  dayDataMap,
  onUpdateDay,
  readOnly = false,
  allowNotesEdit = false
}: CalendarProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDayOfWeek = getFirstDayOfMonth(currentYear, currentMonth);

  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const blanks = Array.from({ length: firstDayOfWeek }, (_, i) => i);
  
  const totalCells = blanks.length + days.length;
  // Ensure the grid always has at least 5 rows (35 cells) and fills the last row completely
  const totalGridCells = Math.max(35, Math.ceil(totalCells / 7) * 7);
  const trailingBlanks = Array.from({ length: totalGridCells - totalCells }, (_, i) => i);

  const holidayDates = useMemo(
    () => getMonthlyHolidayDates(currentYear, currentMonth, dayDataMap),
    [currentYear, currentMonth, dayDataMap]
  );

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col h-full transition-colors">
      {/* Header */}
      <div className="p-3 sm:p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/50">
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button onClick={onPrevYear} className="p-1 sm:p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors" title="Previous Year">
            <ChevronsLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button onClick={onPrevMonth} className="p-1 sm:p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors" title="Previous Month">
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
        
        <div className="flex items-center gap-1 sm:gap-2 flex-1 justify-center min-w-0 mx-1 sm:mx-2">
          <select 
            value={currentMonth}
            onChange={(e) => onChangeMonth(Number(e.target.value))}
            className="text-sm sm:text-base md:text-xl font-bold text-gray-900 dark:text-white bg-transparent outline-none cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md p-0.5 sm:p-1 pr-1 sm:pr-6"
          >
            {MONTH_NAMES.map((name, index) => (
              <option key={index} value={index}>{name}</option>
            ))}
          </select>
          <select
            value={currentYear}
            onChange={(e) => onChangeYear(Number(e.target.value))}
            className="text-sm sm:text-base md:text-xl font-bold text-gray-900 dark:text-white bg-transparent outline-none cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md p-0.5 sm:p-1 pr-1 sm:pr-6"
          >
            {Array.from({ length: 25 }, (_, i) => 2026 + i).map(year => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
        </div>
        
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button onClick={onNextMonth} className="p-1 sm:p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors" title="Next Month">
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button onClick={onNextYear} className="p-1 sm:p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors" title="Next Year">
            <ChevronsRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 p-2 sm:p-4">
        <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1.5 sm:mb-2">
          {DAY_NAMES.map(day => (
            <div key={day} className="text-center text-[10px] sm:text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              {day}
            </div>
          ))}
        </div>
        
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {blanks.map(blank => (
            <div key={`blank-${blank}`} className="aspect-square opacity-0"></div>
          ))}
          
          {days.map(day => {
            const dateStr = formatYYYYMMDD(currentYear, currentMonth, day);
            const data = dayDataMap[dateStr];
            const isHoliday = holidayDates.has(dateStr) || data?.shift === 'holiday';
            const shiftDef = data ? SHIFTS[data.shift] : SHIFTS['free'];
            const late = isDayLate(data);
            const absent = isDayAbsent(data);
            const lateMins = Number(data?.late_minutes) || 0;
            const displayHours = data
              ? calculateRenderedHours(
                  data.shift,
                  dateStr,
                  isHoliday,
                  data.hours > 0 ? data.hours : undefined,
                  { attendanceStatus: data.attendance_status, lateMinutes: lateMins }
                )
              : 0;

            const cellColorClass = late
              ? LATE_DISPLAY_CONFIG.colorClass
              : absent
              ? SHIFTS['absent'].colorClass
              : shiftDef.colorClass;

            const hasPersonalNote = Boolean(data?.notes?.trim());
            const hasPublicNote = Boolean(data?.public_notes?.trim());
            const hasAnyNote = hasPersonalNote || hasPublicNote;
            const showTooltip = hasAnyNote || late || absent;
            
            return (
              <button
                key={day}
                onClick={() => { if (!readOnly || allowNotesEdit) setSelectedDate(dateStr); }}
                className={`group relative aspect-square flex flex-col items-center justify-center rounded-xl border transition-all duration-200 ${(!readOnly || allowNotesEdit) ? 'hover:scale-[1.02] active:scale-95 cursor-pointer' : 'cursor-default opacity-90'} ${cellColorClass}`}
              >
                <span className="text-sm sm:text-base font-medium leading-none">{day}</span>
                {late ? (
                  <>
                    <span className="mt-0.5 sm:mt-1 px-1 py-0.5 rounded bg-white/20 text-[8px] sm:text-[9px] font-bold leading-none whitespace-nowrap">
                      Late • {lateMins}m
                    </span>
                    <span className="text-[8px] sm:text-[9px] font-semibold opacity-90 mt-0.5 leading-none">
                      {formatHours(displayHours)}h
                    </span>
                  </>
                ) : absent ? (
                  <>
                    <span className="mt-0.5 sm:mt-1 text-[8px] sm:text-[9px] font-bold uppercase leading-none">
                      Absent
                    </span>
                    <span className="text-[8px] sm:text-[9px] font-semibold opacity-75 mt-0.5 leading-none">
                      0h
                    </span>
                  </>
                ) : displayHours > 0 ? (
                  <span className="text-[9px] sm:text-[10px] font-bold opacity-70 mt-0.5 sm:mt-1 leading-none">
                    {formatHours(displayHours)}h
                  </span>
                ) : null}
                {hasAnyNote && (
                  <div className="absolute top-1.5 left-1.5 flex items-center gap-0.5">
                    {hasPersonalNote && (
                      <MessageSquare className="w-3.5 h-3.5 opacity-75" />
                    )}
                    {hasPublicNote && (
                      <Globe className={`w-3.5 h-3.5 opacity-90 ${late ? 'text-white' : 'text-indigo-600 dark:text-indigo-300'}`} />
                    )}
                  </div>
                )}
                {showTooltip && (
                  <div className="absolute z-50 invisible group-hover:visible opacity-0 group-hover:opacity-100 bottom-[calc(100%+8px)] w-56 bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900 text-xs text-left rounded-lg p-2.5 shadow-xl transition-all duration-200 pointer-events-none break-words space-y-1.5">
                    {late && (
                      <div className={hasAnyNote ? 'pb-1.5 border-b border-gray-700 dark:border-gray-300' : ''}>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-red-400 dark:text-red-600">
                          Late Record
                        </div>
                        <div className="font-medium">
                          Late by {lateMins} minute{lateMins === 1 ? '' : 's'}
                        </div>
                        <div className="opacity-80">
                          Shift: {shiftDef.label} • Credited: {formatHours(displayHours)}h
                        </div>
                      </div>
                    )}
                    {absent && (
                      <div className={hasAnyNote ? 'pb-1.5 border-b border-gray-700 dark:border-gray-300' : ''}>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                          Absent Record
                        </div>
                        <div className="font-medium">Marked Absent</div>
                        <div className="opacity-80">
                          Scheduled: {shiftDef.label} • 0h credited
                        </div>
                      </div>
                    )}
                    {hasPersonalNote && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                          Personal Note
                        </div>
                        <div>{data?.notes}</div>
                      </div>
                    )}
                    {hasPublicNote && (
                      <div className={hasPersonalNote ? 'pt-1 border-t border-gray-700 dark:border-gray-300' : ''}>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400 dark:text-indigo-600">
                          Public Note
                        </div>
                        <div>{data?.public_notes}</div>
                      </div>
                    )}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900 dark:border-t-gray-100"></div>
                  </div>
                )}
              </button>
            );
          })}
          
          {trailingBlanks.map(blank => (
            <div key={`trailing-${blank}`} className="aspect-square opacity-0 pointer-events-none"></div>
          ))}
        </div>
      </div>

      {/* Modal */}
      {selectedDate && (
        <ShiftModal
          date={selectedDate}
          initialData={dayDataMap[selectedDate]}
          notesOnly={readOnly && allowNotesEdit}
          onSave={(data) => {
            onUpdateDay(data);
            setSelectedDate(null);
          }}
          onClose={() => setSelectedDate(null)}
        />
      )}
    </div>
  );
}
