import React, { useMemo, useState, useEffect } from 'react';
import { ArrowUp, ArrowDown, Edit2, RotateCcw } from 'lucide-react';
import { formatShiftLabel } from '../types';
import { formatHours } from '../utils/hours';
import { Pagination } from './Pagination';

export interface AttendanceRecordRow {
  key: string;
  userId: number;
  employeeName: string;
  departmentName: string;
  date: string;
  scheduledShift: string;
  status: 'late' | 'absent';
  lateMinutes: number;
  creditedHours: number;
}

type SortKey = 'date' | 'employeeName' | 'departmentName' | 'scheduledShift' | 'status' | 'lateMinutes' | 'creditedHours';

interface AttendanceRecordsTableProps {
  records: AttendanceRecordRow[];
  onEdit: (row: AttendanceRecordRow) => void;
  onClear: (row: AttendanceRecordRow) => void;
}

export function AttendanceRecordsTable({ records, onEdit, onClear }: AttendanceRecordsTableProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'late' | 'absent'>('all');
  const [sortBy, setSortBy] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, rowsPerPage, records.length]);

  const handleSort = (column: SortKey) => {
    if (sortBy === column) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir(column === 'date' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (column: SortKey) => {
    if (sortBy !== column) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 inline ml-1" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 inline ml-1" />
    );
  };

  const filteredAndSorted = useMemo(() => {
    const filtered = statusFilter === 'all'
      ? records
      : records.filter(r => r.status === statusFilter);

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'date':
          cmp = a.date.localeCompare(b.date);
          break;
        case 'employeeName':
          cmp = a.employeeName.localeCompare(b.employeeName);
          break;
        case 'departmentName':
          cmp = a.departmentName.localeCompare(b.departmentName);
          break;
        case 'scheduledShift':
          cmp = a.scheduledShift.localeCompare(b.scheduledShift);
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status);
          break;
        case 'lateMinutes':
          cmp = a.lateMinutes - b.lateMinutes;
          break;
        case 'creditedHours':
          cmp = a.creditedHours - b.creditedHours;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [records, statusFilter, sortBy, sortDir]);

  const totalItems = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const paginatedRows = filteredAndSorted.slice(startIdx, startIdx + rowsPerPage);

  const fromCount = totalItems === 0 ? 0 : startIdx + 1;
  const toCount = Math.min(startIdx + rowsPerPage, totalItems);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">Status:</label>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as 'all' | 'late' | 'absent')}
            className="text-xs sm:text-sm px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="late">Late Only</option>
            <option value="absent">Absent Only</option>
          </select>
        </div>
        <span className="text-xs text-gray-500 dark:text-gray-400">
          Showing {fromCount} to {toCount} of {totalItems} entries
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800/80">
            <tr>
              {(
                [
                  ['date', 'Date'],
                  ['employeeName', 'Employee'],
                  ['departmentName', 'Department'],
                  ['scheduledShift', 'Scheduled Shift'],
                  ['status', 'Status'],
                  ['lateMinutes', 'Minutes Late'],
                  ['creditedHours', 'Credited Hrs']
                ] as [SortKey, string][]
              ).map(([key, label]) => (
                <th
                  key={key}
                  onClick={() => handleSort(key)}
                  className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors whitespace-nowrap"
                >
                  {label} {renderSortIcon(key)}
                </th>
              ))}
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-gray-500 dark:text-gray-400 text-sm">
                  No late or absent records found for this month.
                </td>
              </tr>
            ) : (
              paginatedRows.map(row => (
                <tr key={row.key} className="hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                    {new Date(`${row.date}T12:00:00`).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-gray-900 dark:text-white font-medium">
                    {row.employeeName}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-gray-600 dark:text-gray-300">
                    {row.departmentName}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-gray-600 dark:text-gray-300">
                    {formatShiftLabel(row.scheduledShift)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.status === 'late' ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-600 text-white">
                        Late
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                        Absent
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-semibold text-gray-900 dark:text-white">
                    {row.status === 'late' ? `${row.lateMinutes}m` : '-'}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-semibold text-gray-900 dark:text-white">
                    {formatHours(row.creditedHours)}h
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-colors"
                        title="Edit attendance"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onClear(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg transition-colors"
                        title="Clear tag and restore scheduled shift"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Clear
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        currentPage={safePage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={setRowsPerPage}
        totalItems={totalItems}
      />
    </div>
  );
}
