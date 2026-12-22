import sql from '../db.js';
import { logActivity } from '../utils/activityLogger.js';

export type AttendanceActionStatus = 'late' | 'absent' | 'clear';
export type WorkingShiftType = '8h' | '12h-m' | '12h-e';

export interface UpdateAttendanceInput {
  userId: number;
  date: string;
  status: AttendanceActionStatus;
  lateMinutes?: number;
  fallbackShift?: string;
}

export interface AttendanceShiftRecord {
  user_id: number;
  date: string;
  shift: string;
  hours: number;
  attendance_status: 'late' | 'absent' | null;
  late_minutes: number;
}

export interface AttendanceServiceError {
  statusCode: number;
  message: string;
}

export interface AttendanceServiceResult {
  data?: AttendanceShiftRecord;
  error?: AttendanceServiceError;
}

interface TargetUserRow {
  id: number;
  firstName: string;
  lastName: string;
  role: string;
}

interface ExistingShiftRow {
  shift: string;
  hours: number;
  notes: string | null;
  public_notes: string | null;
  attendance_status: string | null;
  late_minutes: number;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const isWorkingShift = (shift: string | null | undefined): shift is WorkingShiftType =>
  shift === '8h' || shift === '12h-m' || shift === '12h-e';

const getBaseShiftHours = (shift: string): number => {
  if (shift === '12h-m' || shift === '12h-e') return 12;
  if (shift === '8h' || shift === 'holiday' || shift === 'on-leave') return 8;
  return 0;
};

const getMaxShiftMinutes = (shift: WorkingShiftType): number =>
  shift === '8h' ? 480 : 720;

export async function updateEmployeeAttendance(
  actorId: number,
  input: UpdateAttendanceInput
): Promise<AttendanceServiceResult> {
  const { userId, date, status, lateMinutes, fallbackShift } = input;

  if (!Number.isInteger(userId) || userId <= 0) {
    return { error: { statusCode: 400, message: 'A valid employee ID is required.' } };
  }

  if (typeof date !== 'string' || !DATE_PATTERN.test(date)) {
    return { error: { statusCode: 400, message: 'Date must be formatted as YYYY-MM-DD.' } };
  }

  if (status !== 'late' && status !== 'absent' && status !== 'clear') {
    return { error: { statusCode: 400, message: 'Status must be late, absent, or clear.' } };
  }

  const userRows = (await sql`
    SELECT id, "firstName", "lastName", role
    FROM users
    WHERE id = ${userId}
  `) as TargetUserRow[];

  if (userRows.length === 0) {
    return { error: { statusCode: 404, message: 'Employee not found.' } };
  }

  const targetUser = userRows[0];
  if (targetUser.role !== 'User') {
    return { error: { statusCode: 400, message: 'Attendance can only be tagged for standard employees.' } };
  }

  const employeeName = `${targetUser.firstName} ${targetUser.lastName}`.trim();

  const existingRows = (await sql`
    SELECT shift, hours, notes, public_notes, attendance_status, COALESCE(late_minutes, 0) as late_minutes
    FROM shifts
    WHERE user_id = ${userId} AND date = ${date}
  `) as ExistingShiftRow[];

  const existing = existingRows.length > 0 ? existingRows[0] : null;
  const oldShift = existing?.shift || 'free';
  const oldAttendanceStatus = (existing?.attendance_status === 'late' || existing?.attendance_status === 'absent')
    ? existing.attendance_status
    : null;
  const oldLateMinutes = Number(existing?.late_minutes) || 0;
  const existingNotes = existing?.notes || '';
  const existingPublicNotes = existing?.public_notes || '';

  if (status === 'late') {
    const parsedMinutes = Number(lateMinutes);
    if (!Number.isInteger(parsedMinutes) || parsedMinutes < 1) {
      return { error: { statusCode: 400, message: 'Minutes late must be a whole number of at least 1.' } };
    }

    let baseShift: WorkingShiftType = '8h';
    if (existing && isWorkingShift(existing.shift)) {
      baseShift = existing.shift;
    } else if (fallbackShift !== undefined) {
      if (!isWorkingShift(fallbackShift)) {
        return { error: { statusCode: 400, message: 'Fallback shift must be 8h, 12h-m, or 12h-e.' } };
      }
      baseShift = fallbackShift;
    }

    const maxMinutes = getMaxShiftMinutes(baseShift);
    if (parsedMinutes > maxMinutes) {
      return {
        error: {
          statusCode: 400,
          message: `Minutes late cannot exceed ${maxMinutes} minutes for a ${baseShift === '8h' ? '8-hour' : '12-hour'} shift.`
        }
      };
    }

    const baseHours = getBaseShiftHours(baseShift);
    const netHours = Math.max(0, Number((baseHours - parsedMinutes / 60).toFixed(4)));

    await sql`
      INSERT INTO shifts (user_id, date, shift, hours, notes, public_notes, attendance_status, late_minutes)
      VALUES (${userId}, ${date}, ${baseShift}, ${netHours}, ${existingNotes}, ${existingPublicNotes}, 'late', ${parsedMinutes})
      ON CONFLICT (user_id, date) DO UPDATE SET
        shift = EXCLUDED.shift,
        hours = EXCLUDED.hours,
        attendance_status = 'late',
        late_minutes = EXCLUDED.late_minutes
    `;

    const message = `You were marked Late (${parsedMinutes} min${parsedMinutes === 1 ? '' : 's'}) on ${date}.`;
    await sql`
      INSERT INTO notifications (user_id, message)
      VALUES (${userId}, ${message})
    `;

    await logActivity('ATTENDANCE_UPDATED', actorId, userId, {
      date,
      employeeName,
      oldShift,
      newShift: baseShift,
      oldAttendanceStatus,
      newAttendanceStatus: 'late',
      oldLateMinutes,
      lateMinutes: parsedMinutes
    });

    return {
      data: {
        user_id: userId,
        date,
        shift: baseShift,
        hours: netHours,
        attendance_status: 'late',
        late_minutes: parsedMinutes
      }
    };
  }

  if (status === 'absent') {
    const preservedShift = existing && existing.shift !== 'free' ? existing.shift : 'absent';

    await sql`
      INSERT INTO shifts (user_id, date, shift, hours, notes, public_notes, attendance_status, late_minutes)
      VALUES (${userId}, ${date}, ${preservedShift}, 0, ${existingNotes}, ${existingPublicNotes}, 'absent', 0)
      ON CONFLICT (user_id, date) DO UPDATE SET
        shift = EXCLUDED.shift,
        hours = 0,
        attendance_status = 'absent',
        late_minutes = 0
    `;

    const message = `You were marked Absent on ${date}.`;
    await sql`
      INSERT INTO notifications (user_id, message)
      VALUES (${userId}, ${message})
    `;

    await logActivity('ATTENDANCE_UPDATED', actorId, userId, {
      date,
      employeeName,
      oldShift,
      newShift: preservedShift,
      oldAttendanceStatus,
      newAttendanceStatus: 'absent',
      oldLateMinutes,
      lateMinutes: 0
    });

    return {
      data: {
        user_id: userId,
        date,
        shift: preservedShift,
        hours: 0,
        attendance_status: 'absent',
        late_minutes: 0
      }
    };
  }

  // status === 'clear'
  if (!existing) {
    return {
      data: {
        user_id: userId,
        date,
        shift: 'free',
        hours: 0,
        attendance_status: null,
        late_minutes: 0
      }
    };
  }

  const hasNotes = existingNotes.trim().length > 0 || existingPublicNotes.trim().length > 0;
  let finalShift = existing.shift;
  let finalHours = getBaseShiftHours(existing.shift);

  if (existing.shift === 'absent' || existing.shift === 'free') {
    finalShift = 'free';
    finalHours = 0;
    if (!hasNotes) {
      await sql`
        DELETE FROM shifts
        WHERE user_id = ${userId} AND date = ${date}
      `;
    } else {
      await sql`
        UPDATE shifts
        SET shift = 'free', hours = 0, attendance_status = NULL, late_minutes = 0
        WHERE user_id = ${userId} AND date = ${date}
      `;
    }
  } else {
    await sql`
      UPDATE shifts
      SET hours = ${finalHours}, attendance_status = NULL, late_minutes = 0
      WHERE user_id = ${userId} AND date = ${date}
    `;
  }

  await logActivity('ATTENDANCE_UPDATED', actorId, userId, {
    date,
    employeeName,
    oldShift,
    newShift: finalShift,
    oldAttendanceStatus,
    newAttendanceStatus: null,
    oldLateMinutes,
    lateMinutes: 0
  });

  return {
    data: {
      user_id: userId,
      date,
      shift: finalShift,
      hours: finalHours,
      attendance_status: null,
      late_minutes: 0
    }
  };
}
