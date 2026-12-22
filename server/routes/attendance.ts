import express, { Request, Response } from 'express';
import { authenticateToken, requireAdminOrDeveloper } from '../auth.js';
import {
  AttendanceActionStatus,
  updateEmployeeAttendance
} from '../services/attendanceService.js';

interface AuthenticatedUser {
  id: number;
  role: string;
}

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

interface AttendanceUpdateBody {
  userId?: unknown;
  date?: unknown;
  status?: unknown;
  lateMinutes?: unknown;
  fallbackShift?: unknown;
}

const router = express.Router();

router.put('/', authenticateToken, requireAdminOrDeveloper, async (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user;
  if (!actor) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const body = (req.body || {}) as AttendanceUpdateBody;
  const userId = Number(body.userId);
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const status = body.status as AttendanceActionStatus;
  const lateMinutes = body.lateMinutes !== undefined ? Number(body.lateMinutes) : undefined;
  const fallbackShift = typeof body.fallbackShift === 'string' ? body.fallbackShift : undefined;

  try {
    const result = await updateEmployeeAttendance(actor.id, {
      userId,
      date,
      status,
      lateMinutes,
      fallbackShift
    });

    if (result.error) {
      return res.status(result.error.statusCode).json({
        success: false,
        error: result.error.message
      });
    }

    return res.json({
      success: true,
      data: result.data
    });
  } catch (error: unknown) {
    console.error('Error updating attendance:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

export default router;
