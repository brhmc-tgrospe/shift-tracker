import React, { useState, useEffect } from 'react';
import { format, addMonths, subMonths } from 'date-fns';
import { ChevronLeft, ChevronRight, X, Search } from 'lucide-react';
import { useAuth, User } from '../context/AuthContext';
import { ScheduleGrid } from './ScheduleGrid';
import { motion } from 'framer-motion';

interface UserScheduleOverviewModalProps {
  onClose: () => void;
}

export function UserScheduleOverviewModal({ onClose }: UserScheduleOverviewModalProps) {
  const { token, user: currentUser } = useAuth();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [users, setUsers] = useState<User[]>([]);
  const [shifts, setShifts] = useState<Record<string, any>>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [genderFilter, setGenderFilter] = useState<string>('All');
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const isAdminOrDev = currentUser?.role === 'Admin' || currentUser?.role === 'Developer';

  useEffect(() => {
    fetchUsersAndShifts();
  }, [currentDate]);

  const fetchUsersAndShifts = async () => {
    setIsLoading(true);
    try {
      const [usersRes, shiftsRes] = await Promise.all([
        fetch('/api/public/users', { headers: { 'Authorization': `Bearer ${token}` } }),
        fetch(`/api/public/shifts?month=${format(currentDate, 'yyyy-MM')}`, { headers: { 'Authorization': `Bearer ${token}` } })
      ]);
      
      if (!usersRes.ok || !shiftsRes.ok) throw new Error('Failed to fetch data');
      
      const [usersData, shiftsData] = await Promise.all([usersRes.json(), shiftsRes.json()]);
      
      setUsers(usersData);

      const shiftsMap: Record<string, any> = {};
      shiftsData.forEach((s: any) => {
        shiftsMap[`${s.user_id}-${s.date}`] = s;
      });
      setShifts(shiftsMap);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const departments = ['All', ...Array.from(new Set(users.map(u => u.department_name || 'No Department'))) as string[]].sort((a: string, b: string) => {
    if (a === 'All') return -1;
    if (b === 'All') return 1;
    const order = [
      'IT Regular',
      'Audio/Visual and Stock Management',
      'Technical Support',
      'Network Management',
      'HOMIS Support',
      'System Development'
    ];
    const indexA = order.indexOf(a);
    const indexB = order.indexOf(b);
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b);
  });

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredUsers = users.filter(u => {
    const matchesDept = departmentFilter === 'All' || (u.department_name || 'No Department') === departmentFilter;
    const matchesGender = genderFilter === 'All' || u.gender === genderFilter;
    const fullName = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
    const reverseFullName = `${u.lastName || ''} ${u.firstName || ''}`.toLowerCase();
    const matchesSearch =
      !normalizedQuery ||
      fullName.includes(normalizedQuery) ||
      reverseFullName.includes(normalizedQuery) ||
      (u.username && u.username.toLowerCase().includes(normalizedQuery));
    return matchesDept && matchesGender && matchesSearch;
  });
  const groupedUsers = filteredUsers.reduce((acc, user) => {
    const dept = user.department_name || 'No Department';
    if (!acc[dept]) acc[dept] = [];
    acc[dept].push(user);
    return acc;
  }, {} as Record<string, User[]>);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 sm:px-6">
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }} 
        className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm"
        onClick={onClose}
      />
      
      <motion.div 
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.95 }}
        transition={{ type: "spring", duration: 0.5, bounce: 0.3 }}
        className="relative w-full max-w-7xl h-[95vh] sm:h-[90vh] bg-white dark:bg-gray-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between p-3 sm:p-6 border-b border-gray-100 dark:border-gray-700 gap-3 sm:gap-4">
          <div className="flex items-center justify-between w-full lg:w-auto gap-3">
            <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">All Schedules</h3>
            
            <div className="flex items-center gap-1 sm:gap-2 bg-gray-50 dark:bg-gray-900/50 rounded-lg p-1 border border-gray-200 dark:border-gray-700">
              <button 
                onClick={() => setCurrentDate(subMonths(currentDate, 1))}
                className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
                title="Previous Month"
              >
                <ChevronLeft className="w-5 h-5 text-gray-600 dark:text-gray-300" />
              </button>
              <span className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white min-w-[100px] sm:min-w-[120px] text-center">
                {format(currentDate, 'MMMM yyyy')}
              </span>
              <button 
                onClick={() => setCurrentDate(addMonths(currentDate, 1))}
                className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
                title="Next Month"
              >
                <ChevronRight className="w-5 h-5 text-gray-600 dark:text-gray-300" />
              </button>
            </div>

            <button 
              onClick={onClose}
              className="lg:hidden p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 w-full lg:w-auto">
            <div className="relative flex-grow sm:w-60 min-w-0">
              <Search className="w-4 h-4 text-gray-400 dark:text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search employee name..."
                className="bg-gray-50 border border-gray-300 text-gray-900 text-xs sm:text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 pl-8 sm:pl-9 pr-7 sm:pr-8 py-1.5 sm:py-2 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white w-full transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-grow sm:flex-grow-0 min-w-0">
              <label className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 hidden xl:block">Department:</label>
              <select 
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="bg-gray-50 border border-gray-300 text-gray-900 text-xs sm:text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 p-1.5 sm:p-2 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white w-full sm:w-auto truncate max-w-full"
              >
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-1.5 flex-grow sm:flex-grow-0 min-w-0">
              <label className="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 hidden xl:block">Gender:</label>
              <select 
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                className="bg-gray-50 border border-gray-300 text-gray-900 text-xs sm:text-sm rounded-lg focus:ring-indigo-500 focus:border-indigo-500 p-1.5 sm:p-2 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white w-full sm:w-auto"
              >
                <option value="All">All Genders</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>
            <button 
              onClick={onClose}
              className="hidden lg:block p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors flex-shrink-0"
              title="Close"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>
        
        <div className="flex-grow p-2.5 sm:p-6 overflow-hidden flex flex-col relative">
          {error && (
            <div className="mb-4 p-4 text-sm text-red-700 bg-red-100 rounded-lg dark:bg-red-900/30 dark:text-red-400">
              {error}
            </div>
          )}
          <ScheduleGrid
            currentDate={currentDate}
            groupedUsers={groupedUsers}
            shifts={shifts}
            readOnly={true}
            hideSignatories={true}
            hideTotalHours={!isAdminOrDev}
            isLoading={isLoading}
            enableLegendFilter={true}
          />
        </div>
      </motion.div>
    </div>
  );
}
