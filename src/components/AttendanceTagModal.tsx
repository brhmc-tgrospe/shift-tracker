import React, { useState, useEffect, useMemo } from 'react';
import { X, Clock, UserX, RotateCcw, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { useAuth, User } from '../context/AuthContext';
import {
  DayData,
  formatShiftLabel,
  getMaxShiftMinutes,
  isDayAbsent,
  isDayLate,
  isWorkingShift
} from '../types';
import { calculateRenderedHours, formatHours } from '../utils/hours';

export interface AttendanceShiftMapEntry extends DayData {
  user_id?: number;
}

interface AttendanceTagModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updated: AttendanceShiftMapEntry) => void;
  users: User[];
  initialUserId?: number;
  initialDate?: string;
  defaultMonthDate: Date;
  shiftsMap: Record<string, AttendanceShiftMapEntry>;
  holidayDates: Set<string>;
}

type ModalStatusOption = 'late' | 'absent';

export function AttendanceTagModal({
  isOpen,
  onClose,
  onSaved,
  users,
  initialUserId,
  initialDate,
  defaultMonthDate,
  shiftsMap,
  holidayDates
}: AttendanceTagModalProps) {
  const { token } = useAuth();
  const isLockedSelection = initialUserId !== undefined && Boolean(initialDate);

  const [selectedUserId, setSelectedUserId] = useState<number>(initialUserId ?? users[0]?.id ?? 0);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate ?? format(defaultMonthDate, 'yyyy-MM-dd')
  );
  const [status, setStatus] = useState<ModalStatusOption>('late');
  const [lateMinutesInput, setLateMinutesInput] = useState<string>('15');
  const [fallbackShift, setFallbackShift] = useState<'8h' | '12h-m' | '12h-e'>('8h');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const existingRecord = useMemo(() => {
    if (!selectedUserId || !selectedDate) return undefined;
    return shiftsMap[`${selectedUserId}-${selectedDate}`];
  }, [shiftsMap, selectedUserId, selectedDate]);

  useEffect(() => {
    if (!isOpen) return;
    const nextUserId = initialUserId ?? users[0]?.id ?? 0;
    const nextDate = initialDate ?? format(defaultMonthDate, 'yyyy-MM-dd');
    setSelectedUserId(nextUserId);
    setSelectedDate(nextDate);

    const cell = shiftsMap[`${nextUserId}-${nextDate}`];
    if (isDayAbsent(cell)) {
      setStatus('absent');
      setLateMinutesInput('15');
    } else if (isDayLate(cell)) {
      setStatus('late');
      setLateMinutesInput(String(Number(cell?.late_minutes) || 15));
    } else {
      setStatus('late');
      setLateMinutesInput('15');
    }

    if (cell && isWorkingShift(cell.shift)) {
      setFallbackShift(cell.shift);
    } else {
      setFallbackShift('8h');
    }
  }, [isOpen, initialUserId, initialDate, defaultMonthDate, users, shiftsMap]);

  if (!isOpen) return null;

  const selectedUser = users.find(u => u.id === selectedUserId);
  const hasExistingWorkingShift = Boolean(existingRecord && isWorkingShift(existingRecord.shift));
  const effectiveWorkingShift: '8h' | '12h-m' | '12h-e' =
    existingRecord && isWorkingShift(existingRecord.shift) ? existingRecord.shift : fallbackShift;

  const maxMinutes = getMaxShiftMinutes(effectiveWorkingShift);
  const parsedMinutes = parseInt(lateMinutesInput, 10);
  const validLateMinutes = Number.isInteger(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= maxMinutes;
  const isHoliday = holidayDates.has(selectedDate);

  const baseHours = calculateRenderedHours(effectiveWorkingShift, selectedDate, isHoliday);
  const previewNetHours = validLateMinutes
    ? calculateRenderedHours(effectiveWorkingShift, selectedDate, isHoliday, undefined, {
        attendanceStatus: 'late',
        lateMinutes: parsedMinutes
      })
    : baseHours;

  const existingHasAttendanceTag = isDayLate(existingRecord) || isDayAbsent(existingRecord);

  const formattedDateHeading = selectedDate
    ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      })
    : '';

  const submitUpdate = async (actionStatus: 'late' | 'absent' | 'clear') => {
    if (!selectedUserId || !selectedDate) {
      toast.error('Please select an employee and date.');
      return;
    }

    if (actionStatus === 'late' && !validLateMinutes) {
      toast.error(`Enter a whole number between 1 and ${maxMinutes} minutes.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/attendance', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          userId: selectedUserId,
          date: selectedDate,
          status: actionStatus,
          lateMinutes: actionStatus === 'late' ? parsedMinutes : undefined,
          fallbackShift: actionStatus === 'late' && !hasExistingWorkingShift ? fallbackShift : undefined
        })
      });

      const payload = (await res.json()) as {
        success?: boolean;
        error?: string;
        data?: AttendanceShiftMapEntry;
      };

      if (!res.ok || !payload.success || !payload.data) {
        throw new Error(payload.error || 'Failed to update attendance');
      }

      const name = selectedUser ? `${selectedUser.firstName} ${selectedUser.lastName}` : 'Employee';
      if (actionStatus === 'late') {
        toast.success(`${name} tagged Late (${parsedMinutes}m) on ${selectedDate}.`);
      } else if (actionStatus === 'absent') {
        toast.success(`${name} tagged Absent on ${selectedDate}.`);
      } else {
        toast.success(`Attendance tag cleared for ${name} on ${selectedDate}.`);
      }

      onSaved({
        ...existingRecord,
        ...payload.data
      });
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update attendance');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-modal-title"
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-md overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="min-w-0">
            <h3 id="attendance-modal-title" className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
              Tag Attendance Status
            </h3>
            {isLockedSelection && selectedUser && (
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                {selectedUser.firstName} {selectedUser.lastName} • {formattedDateHeading}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!isLockedSelection && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Employee
                </label>
                <select
                  value={selectedUserId}
                  onChange={e => setSelectedUserId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 outline-none"
                >
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>
            </div>
          )}

          {/* Status Options: Late MUST appear FIRST above all else */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
              Status
            </span>

            <button
              type="button"
              onClick={() => setStatus('late')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
                status === 'late'
                  ? 'bg-red-600 text-white border-red-700 ring-2 ring-red-400 ring-offset-1 dark:ring-offset-gray-800 shadow-sm'
                  : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/30'
              }`}
            >
              <span className="flex items-center gap-2.5 font-semibold text-sm">
                <Clock className="w-4 h-4" />
                Late
              </span>
              <span className={`text-xs font-medium ${status === 'late' ? 'text-red-100' : 'text-red-500 dark:text-red-400'}`}>
                Deduct minutes from work hours
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatus('absent')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
                status === 'absent'
                  ? 'bg-gray-700 text-white border-gray-800 ring-2 ring-gray-400 ring-offset-1 dark:ring-offset-gray-800 shadow-sm'
                  : 'bg-gray-50 dark:bg-gray-700/50 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <span className="flex items-center gap-2.5 font-semibold text-sm">
                <UserX className="w-4 h-4" />
                Absent
              </span>
              <span className={`text-xs font-medium ${status === 'absent' ? 'text-gray-200' : 'text-gray-500 dark:text-gray-400'}`}>
                0 hours credited
              </span>
            </button>
          </div>

          {status === 'late' ? (
            <div className="space-y-3 pt-1">
              {hasExistingWorkingShift ? (
                <div className="text-xs text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-700/50 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700">
                  Scheduled Shift:{' '}
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {formatShiftLabel(existingRecord?.shift)}
                  </span>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Working Shift (no working shift plotted on this date)
                  </label>
                  <select
                    value={fallbackShift}
                    onChange={e => setFallbackShift(e.target.value as '8h' | '12h-m' | '12h-e')}
                    className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 outline-none"
                  >
                    <option value="8h">8am-5pm (8h)</option>
                    <option value="12h-m">12h Morning (12h)</option>
                    <option value="12h-e">12h Evening (12h)</option>
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="late-minutes-input"
                  className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1"
                >
                  Minutes Late
                </label>
                <div className="relative">
                  <input
                    id="late-minutes-input"
                    type="number"
                    min={1}
                    max={maxMinutes}
                    step={1}
                    autoFocus
                    value={lateMinutesInput}
                    onChange={e => setLateMinutesInput(e.target.value)}
                    placeholder="e.g. 15"
                    className="w-full pl-3 pr-20 py-2.5 text-sm font-semibold bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-gray-400 pointer-events-none">
                    minutes
                  </span>
                </div>
                {!validLateMinutes && lateMinutesInput !== '' && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    Enter a whole number between 1 and {maxMinutes} minutes.
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/70 text-xs text-red-800 dark:text-red-200 font-medium">
                {validLateMinutes ? (
                  <>
                    Late by <span className="font-bold">{parsedMinutes} min{parsedMinutes === 1 ? '' : 's'}</span>{' '}
                    (-{formatHours(parsedMinutes / 60)}h) → Credited:{' '}
                    <span className="font-bold">{formatHours(previewNetHours)}h</span>{' '}
                    (from {formatHours(baseHours)}h)
                  </>
                ) : (
                  'Enter minutes late to preview monthly hour deduction.'
                )}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-gray-100 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 text-xs text-gray-700 dark:text-gray-200">
              Employee will be marked <span className="font-bold">Absent</span> for this date (0h credited).
              Scheduled shift ({formatShiftLabel(existingRecord?.shift)}) is preserved if restored later.
            </div>
          )}

          {existingHasAttendanceTag && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => submitUpdate('clear')}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Tag / Mark On-Time (Restore Full Hours)
            </button>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/70 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting || (status === 'late' && !validLateMinutes)}
            onClick={() => submitUpdate(status)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              status === 'late'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-gray-700 hover:bg-gray-800 dark:bg-gray-600 dark:hover:bg-gray-500'
            }`}
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {status === 'late' ? 'Save Late Tag' : 'Save Absent Tag'}
          </button>
        </div>
      </div>
    </div>
  );
}
