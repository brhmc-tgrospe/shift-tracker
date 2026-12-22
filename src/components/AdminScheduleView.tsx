import React, { useState, useEffect, useCallback } from 'react';
import { format, addMonths, subMonths, getDaysInMonth, startOfMonth, addDays } from 'date-fns';
import { ChevronLeft, ChevronRight, Save, Loader2, Paintbrush, Printer, Copy, AlertCircle, Eraser, Undo, XCircle, Search, X } from 'lucide-react';
import { useAuth, User } from '../context/AuthContext';
import { SHIFTS, ShiftType } from '../types';
import { ScheduleGrid } from './ScheduleGrid';
import { MonthlyScheduleGenerator } from '../utils/MonthlyScheduleGenerator';
import { AutoGenerateScheduleModal } from './AutoGenerateScheduleModal';
import toast from 'react-hot-toast';
import { useModal } from '../context/ModalContext';
import { calculateRenderedHours, getMonthlyHolidayDates } from '../utils/hours';

// Schedule planning palette excludes 'on-leave' and 'absent' (attendance status is managed in /admin/attendance)
const AVAILABLE_SHIFTS = Object.values(SHIFTS).filter(s => s.type !== 'on-leave' && s.type !== 'absent');

export function AdminScheduleView() {
  const { token, user } = useAuth();
  const modal = useModal();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [users, setUsers] = useState<User[]>([]);
  const [shifts, setShifts] = useState<Record<string, any>>({});
  const [pendingChanges, setPendingChanges] = useState<Record<string, any>>({});
  const [changeHistory, setChangeHistory] = useState<string[]>([]);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showAutoGenerateModal, setShowAutoGenerateModal] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [genderFilter, setGenderFilter] = useState<string>('All');
  const [employeeSearch, setEmployeeSearch] = useState<string>('');
  
  const [autosaveTimer, setAutosaveTimer] = useState(30);
  
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  
  // Painting / Modal state
  const [selectedShiftType, setSelectedShiftType] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);



  useEffect(() => {
    fetchUsersAndShifts();
  }, [currentDate]);

  const fetchUsersAndShifts = async () => {
    setIsLoading(true);
    try {
      const [usersRes, shiftsRes] = await Promise.all([
        fetch('/api/users?sortBy=lastName', { headers: { 'Authorization': `Bearer ${token}` } }),
        fetch(`/api/shifts/all?month=${format(currentDate, 'yyyy-MM')}`, { headers: { 'Authorization': `Bearer ${token}` } })
      ]);
      
      if (!usersRes.ok || !shiftsRes.ok) throw new Error('Failed to fetch data');
      
      const [usersData, shiftsData] = await Promise.all([usersRes.json(), shiftsRes.json()]);
      
      // Filter out admins and developers
      const regularUsers = usersData.filter((u: User) => u.role === 'User');
      setUsers(regularUsers);

      const shiftsMap: Record<string, any> = {};
      shiftsData.forEach((s: any) => {
        shiftsMap[`${s.user_id}-${s.date}`] = s;
      });
      setShifts(shiftsMap);
      setPendingChanges({});
      setChangeHistory([]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = useCallback(async () => {
    const changesArray = Object.values(pendingChanges);
    if (changesArray.length === 0) return;

    setIsSaving(true);
    try {
      const res = await fetch('/api/shifts/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ shifts: changesArray })
      });
      if (!res.ok) throw new Error('Failed to save shifts');
      
      // Merge pending to shifts and clear pending
      setShifts(prev => ({ ...prev, ...pendingChanges }));
      setPendingChanges({});
      setChangeHistory([]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  }, [pendingChanges, token]);

  useEffect(() => {
    const hasPendingChanges = Object.keys(pendingChanges).length > 0;
    
    if (!hasPendingChanges) {
      setAutosaveTimer(30);
      return;
    }

    setAutosaveTimer(30);

    const timer = setInterval(() => {
      setAutosaveTimer((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [pendingChanges]);

  useEffect(() => {
    if (autosaveTimer === 0 && Object.keys(pendingChanges).length > 0 && !isSaving) {
      handleSave();
    }
  }, [autosaveTimer, pendingChanges, isSaving, handleSave]);



  const updateCell = (userId: number, dateStr: string, shiftTypeId: string) => {
    const shiftInfo = AVAILABLE_SHIFTS.find(s => s.type === shiftTypeId);
    if (!shiftInfo) return;

    const holidayDates = getMonthlyHolidayDates(currentDate.getFullYear(), currentDate.getMonth(), { ...shifts, ...pendingChanges });
    const isHoliday = holidayDates.has(dateStr) || shiftInfo.type === 'holiday';
    const computedHours = calculateRenderedHours(shiftInfo.type, dateStr, isHoliday);

    const key = `${userId}-${dateStr}`;
    const existingCell = pendingChanges[key] || shifts[key];
    const newShift = {
      user_id: userId,
      date: dateStr,
      shift: shiftInfo.type,
      hours: computedHours,
      notes: existingCell?.notes || '',
      public_notes: existingCell?.public_notes || '',
      attendance_status: null,
      late_minutes: 0
    };

    setPendingChanges(prev => ({
      ...prev,
      [key]: newShift
    }));
    setChangeHistory(prev => [...prev, key]);
  };

  const handleCellMouseDown = (userId: number, dateStr: string) => {
    if (!selectedShiftType) return;
    setIsDragging(true);
    updateCell(userId, dateStr, selectedShiftType);
  };

  const handleCellMouseEnter = (userId: number, dateStr: string) => {
    if (!isDragging || !selectedShiftType) return;
    updateCell(userId, dateStr, selectedShiftType);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  const daysInMonth = getDaysInMonth(currentDate);
  const monthStart = startOfMonth(currentDate);
  const days = Array.from({ length: daysInMonth }, (_, i) => addDays(monthStart, i));

  // Get unique departments for the filter
  const departments = ['All', ...Array.from(new Set(users.map(u => u.department_name || 'No Department')))].sort();

  // Group users by department and filter by department, gender, and employee search
  const filteredUsers = users.filter(u => {
    const matchesDept = departmentFilter === 'All' || (u.department_name || 'No Department') === departmentFilter;
    const matchesGender = genderFilter === 'All' || u.gender === genderFilter;
    
    const query = employeeSearch.trim().toLowerCase();
    const fullName = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
    const matchesSearch = !query ||
      fullName.includes(query) ||
      (u.username && u.username.toLowerCase().includes(query));

    return matchesDept && matchesGender && matchesSearch;
  });
  const groupedUsers = filteredUsers.reduce((acc, user) => {
    const dept = user.department_name || 'No Department';
    if (!acc[dept]) acc[dept] = [];
    acc[dept].push(user);
    return acc;
  }, {} as Record<string, User[]>);

  // Modal State for individual clicks
  const [modalOpen, setModalOpen] = useState<{ userId: number, dateStr: string } | null>(null);

  const handleCellClick = (userId: number, dateStr: string) => {
    if (selectedShiftType) {
      updateCell(userId, dateStr, selectedShiftType);
      return;
    }
    setModalOpen({ userId, dateStr });
  };

  const handleDuplicateLastMonth = async (userId: number) => {
    const sourceMonth = format(subMonths(currentDate, 1), 'yyyy-MM');
    const targetMonth = format(currentDate, 'yyyy-MM');
    
    if (!(await modal.confirm(`Copy schedule from ${sourceMonth} for this user?`))) return;

    try {
      const res = await fetch('/api/shifts/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ userId, sourceMonth, targetMonth })
      });
      if (!res.ok) throw new Error('Failed to copy shifts');
      
      // Refetch to get new shifts
      fetchUsersAndShifts();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAutoGenerateClick = () => {
    const nonITUsers = users.filter(u => u.department_name !== 'IT Regular');
    if (nonITUsers.length === 0) {
      toast.error("No users found in non-IT departments to schedule.");
      return;
    }
    setShowAutoGenerateModal(true);
  };

  const handlePerformGeneration = async (exemptEveningUserIds: number[]) => {
    const targetMonthStr = format(currentDate, 'yyyy-MM');
    const existingShifts = Object.values(shifts).filter((s: any) => 
      s.date.startsWith(targetMonthStr)
    );
    
    if (existingShifts.length > 0) {
      const confirm = await modal.confirm("There are already plotted schedules for this month. Do you want to generate a new schedule and overwrite them (you must still click Save to finalize)?");
      if (!confirm) return;
    }

    try {
      const holidayDates = getMonthlyHolidayDates(currentDate.getFullYear(), currentDate.getMonth(), { ...shifts, ...pendingChanges });
      const generated = await MonthlyScheduleGenerator.generate(
        users,
        currentDate.getFullYear(),
        currentDate.getMonth(),
        { exemptEveningUserIds, customHolidayDates: holidayDates }
      );
      const newPending = { ...pendingChanges };
      // Clear any prior pending changes for the target month first
      Object.keys(newPending).forEach(key => {
        if (newPending[key]?.date?.startsWith(targetMonthStr)) {
          delete newPending[key];
        }
      });

      generated.forEach(s => {
        const key = `${s.userId}-${s.dateStr}`;
        const existingCell = shifts[key];
        newPending[key] = {
          user_id: s.userId,
          date: s.dateStr,
          shift: s.shift,
          hours: s.hours,
          notes: existingCell?.notes || '',
          public_notes: existingCell?.public_notes || '',
          attendance_status: null,
          late_minutes: 0
        };
      });
      setPendingChanges(newPending);
      const audit = MonthlyScheduleGenerator.getLastAudit();
      if (audit && audit.isValid) {
        toast.success(`Schedule generated! 100% compliant: Zero deficits (>= 2 on Evening & Morning) across ${audit.totalDays} days, exactly 176h per employee.`);
      } else {
        toast.success("Schedule generated successfully! Review the plotted shifts and click 'Save Changes' to finalize.");
      }
    } catch (err: any) {
      toast.error(err.message, { duration: 6000 });
    }
  };

  const handleClearSchedule = async () => {
    if (users.length === 0) return;
    
    if (!(await modal.confirm("Are you sure you want to clear the schedule for all users for this month? (You must click Save to finalize)"))) {
      return;
    }

    const newPending = { ...pendingChanges };
    
    users.forEach(u => {
      days.forEach(d => {
        const dateStr = format(d, 'yyyy-MM-dd');
        const key = `${u.id}-${dateStr}`;
        const existingCell = shifts[key];
        newPending[key] = {
          user_id: u.id,
          date: dateStr,
          shift: 'free',
          hours: 0,
          notes: existingCell?.notes || '',
          public_notes: existingCell?.public_notes || '',
          attendance_status: null,
          late_minutes: 0
        };
      });
    });
    
    setPendingChanges(newPending);
    setChangeHistory([]);
  };

  const handleUndo = () => {
    setChangeHistory(prevHistory => {
      if (prevHistory.length === 0) return prevHistory;
      const newHistory = [...prevHistory];
      const lastKey = newHistory.pop();
      
      setPendingChanges(prevChanges => {
        const newChanges = { ...prevChanges };
        delete newChanges[lastKey!];
        return newChanges;
      });

      return newHistory;
    });
  };

  const handleCancelChanges = () => {
    setShowCancelModal(true);
  };

  return (
    <div className="p-2.5 sm:p-4 md:p-6 lg:p-8 flex flex-col min-h-0 sm:h-full print:p-0 print:m-0 print:h-auto print:max-h-none print:block print:overflow-visible">
      <div className="flex flex-col gap-3 sm:gap-4 mb-4 sm:mb-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">Monthly Schedule</h2>
          
          <div className="flex items-center gap-1 sm:gap-2 bg-white dark:bg-gray-800 rounded-lg p-1 border border-gray-200 dark:border-gray-700 shadow-xs">
            <button 
              onClick={() => setCurrentDate(subMonths(currentDate, 1))}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-5 h-5 text-gray-600 dark:text-gray-300" />
            </button>
            <span className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white min-w-[110px] sm:min-w-[130px] text-center">
              {format(currentDate, 'MMMM yyyy')}
            </span>
            <button 
              onClick={() => setCurrentDate(addMonths(currentDate, 1))}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-5 h-5 text-gray-600 dark:text-gray-300" />
            </button>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          {(user?.role === 'Developer' || user?.role === 'Admin') && (
            <button
              onClick={handleAutoGenerateClick}
              className="flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors bg-white hover:bg-gray-50 text-indigo-600 border border-indigo-300 dark:bg-gray-800 dark:hover:bg-gray-700 dark:text-indigo-400 dark:border-indigo-700 shadow-xs"
            >
              <Paintbrush className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              Auto-Generate
            </button>
          )}

          <button
            onClick={handleClearSchedule}
            className="flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors bg-white hover:bg-red-50 text-red-600 border border-red-300 dark:bg-gray-800 dark:hover:bg-red-900/30 dark:text-red-400 dark:border-red-800 shadow-xs"
          >
            <Eraser className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            Clear
          </button>

          <button
            onClick={() => {
              const wasDark = document.documentElement.classList.contains('dark');
              if (wasDark) document.documentElement.classList.remove('dark');
              setTimeout(() => {
                window.print();
                if (wasDark) document.documentElement.classList.add('dark');
              }, 150);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 dark:bg-gray-800 dark:hover:bg-gray-700 dark:text-gray-300 dark:border-gray-600 shadow-xs"
          >
            <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            Print
          </button>

          <button
            onClick={handleUndo}
            disabled={changeHistory.length === 0 || isSaving}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors shadow-xs ${
              changeHistory.length > 0 && !isSaving
                ? 'bg-white hover:bg-orange-50 text-orange-600 border border-orange-300 dark:bg-gray-800 dark:hover:bg-orange-900/30 dark:text-orange-400 dark:border-orange-800'
                : 'bg-gray-100 text-gray-400 border border-gray-200 dark:bg-gray-800 dark:text-gray-600 dark:border-gray-700 cursor-not-allowed'
            }`}
          >
            <Undo className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            Undo
          </button>

          <button
            onClick={handleCancelChanges}
            disabled={Object.keys(pendingChanges).length === 0 || isSaving}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors shadow-xs ${
              Object.keys(pendingChanges).length > 0 && !isSaving
                ? 'bg-white hover:bg-red-50 text-red-600 border border-red-300 dark:bg-gray-800 dark:hover:bg-red-900/30 dark:text-red-400 dark:border-red-800'
                : 'bg-gray-100 text-gray-400 border border-gray-200 dark:bg-gray-800 dark:text-gray-600 dark:border-gray-700 cursor-not-allowed'
            }`}
          >
            <XCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            Cancel
          </button>

          <button
            onClick={handleSave}
            disabled={Object.keys(pendingChanges).length === 0 || isSaving}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors shadow-xs sm:ml-auto ${
              Object.keys(pendingChanges).length > 0 && !isSaving
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white font-semibold' 
                : 'bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
            }`}
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" /> : <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            {isSaving 
              ? 'Saving...' 
              : Object.keys(pendingChanges).length > 0 
                ? `Save Changes (${autosaveTimer}s)` 
                : 'Save Changes'
            }
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-2.5 bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-lg border border-gray-200 dark:border-gray-700 print:hidden shadow-xs">
        {/* Paint Mode Controls */}
        <div className="flex flex-wrap gap-1.5 sm:gap-2 items-center">
          <span className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1.5 mr-1">
            <Paintbrush className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Paint Mode:
          </span>
          <button
            onClick={() => setSelectedShiftType(null)}
            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded text-xs sm:text-sm font-medium transition-colors ${
              selectedShiftType === null 
                ? 'bg-indigo-100 text-indigo-700 ring-2 ring-indigo-500 dark:bg-indigo-900/50 dark:text-indigo-300' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
            }`}
          >
            Off (Click to edit)
          </button>
          {AVAILABLE_SHIFTS.map(st => (
            <button
              key={st.type}
              onClick={() => setSelectedShiftType(st.type)}
              className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded text-xs sm:text-sm font-medium transition-colors ${st.colorClass} ${
                selectedShiftType === st.type ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-gray-800' : 'opacity-70 hover:opacity-100'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
        
        {/* Filters Row: Department, Gender, and Employee Search */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 sm:gap-3 pt-2.5 border-t border-gray-100 dark:border-gray-700/60">
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
            <label className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 flex-shrink-0">Department:</label>
            <select 
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="flex-1 sm:flex-initial min-w-0 max-w-full bg-gray-50 border border-gray-300 text-gray-900 text-xs sm:text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 p-1.5 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white truncate"
            >
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
            <label className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 flex-shrink-0">Gender:</label>
            <select 
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              className="flex-1 sm:flex-initial min-w-0 bg-gray-50 border border-gray-300 text-gray-900 text-xs sm:text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 p-1.5 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
            >
              <option value="All">All Genders</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
            </select>
          </div>

          <div className="relative flex items-center w-full sm:w-auto sm:min-w-[200px] flex-1">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400" />
            </div>
            <input
              type="text"
              placeholder="Search employee..."
              value={employeeSearch}
              onChange={(e) => setEmployeeSearch(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 text-xs sm:text-sm bg-gray-50 border border-gray-300 text-gray-900 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white transition-all"
              aria-label="Search employee by name or username"
            />
            {employeeSearch && (
              <button
                type="button"
                onClick={() => setEmployeeSearch('')}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {(employeeSearch || departmentFilter !== 'All' || genderFilter !== 'All') && (
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 self-center">
              {filteredUsers.length} of {users.length} employees
            </span>
          )}
        </div>
      </div>

      <ScheduleGrid
        currentDate={currentDate}
        groupedUsers={groupedUsers}
        shifts={shifts}
        pendingChanges={pendingChanges}
        isLoading={isLoading}
        onCellClick={handleCellClick}
        onCellMouseDown={handleCellMouseDown}
        onCellMouseEnter={handleCellMouseEnter}
        onDuplicate={handleDuplicateLastMonth}
      />

      {modalOpen && (
        <div className="fixed inset-0 bg-gray-500/20 dark:bg-gray-900/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-xl border border-gray-200 dark:border-gray-700 w-64">
            <h4 className="font-medium text-gray-900 dark:text-white mb-4 text-center">Select Shift</h4>
            <div className="flex flex-col gap-2">
              {AVAILABLE_SHIFTS.map(st => (
                <button
                  key={st.type}
                  onClick={() => {
                    updateCell(modalOpen.userId, modalOpen.dateStr, st.type);
                    setModalOpen(null);
                  }}
                  className={`px-4 py-2 rounded font-medium text-sm text-left transition-colors ${st.colorClass} hover:opacity-80`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setModalOpen(null)}
              className="mt-4 w-full px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-sm font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {showCancelModal && (
        <div className="fixed inset-0 bg-gray-500/20 dark:bg-gray-900/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-sm">
            <h4 className="font-medium text-lg text-gray-900 dark:text-white mb-2">Cancel Changes</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">Are you sure you want to cancel all pending changes? This action cannot be undone.</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowCancelModal(false)}
                className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 text-sm font-medium transition-colors"
              >
                No, keep them
              </button>
              <button
                onClick={() => {
                  setPendingChanges({});
                  setChangeHistory([]);
                  setShowCancelModal(false);
                }}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium transition-colors"
              >
                Yes, cancel changes
              </button>
            </div>
          </div>
        </div>
      )}

      <AutoGenerateScheduleModal
        isOpen={showAutoGenerateModal}
        onClose={() => setShowAutoGenerateModal(false)}
        onGenerate={handlePerformGeneration}
        nonItUsers={users.filter(u => u.department_name !== 'IT Regular')}
        monthName={format(currentDate, 'MMMM yyyy')}
        year={currentDate.getFullYear()}
        month={currentDate.getMonth()}
      />

      {/* Floating Save Banner for Mobile */}
      {Object.keys(pendingChanges).length > 0 && (
        <div className="sm:hidden fixed bottom-4 left-3 right-3 z-40 bg-indigo-600 text-white p-3 rounded-xl shadow-2xl flex items-center justify-between gap-2 border border-indigo-500 animate-in fade-in slide-in-from-bottom duration-200">
          <div className="text-xs font-semibold truncate">
            {Object.keys(pendingChanges).length} unsaved {Object.keys(pendingChanges).length === 1 ? 'change' : 'changes'} ({autosaveTimer}s)
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={handleCancelChanges}
              className="px-2.5 py-1 text-xs bg-indigo-700 hover:bg-indigo-800 rounded-lg text-indigo-100 font-medium"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-3 py-1 text-xs bg-white text-indigo-700 font-bold rounded-lg shadow-xs hover:bg-indigo-50 flex items-center gap-1 active:scale-95 transition-transform"
            >
              {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
