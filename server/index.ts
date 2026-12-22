import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import sql, { initDB } from './db.js';
import { JWT_SECRET, authenticateToken, requireDeveloper, requireAdminOrDeveloper } from './auth.js';
import scheduleRequestsRouter from './routes/scheduleRequests.js';
import activityLogsRouter from './routes/activityLogs.js';
import holidaysRouter from './routes/holidays.js';
import attendanceRouter from './routes/attendance.js';
import { logActivity } from './utils/activityLogger.js';
import { categorizeDashboardMetrics, type DashboardMetricUserRow } from './services/dashboardMetricsService.js';

const app = express();
app.use(cors());
app.use(express.json());


let dbInitialized = false;

async function cleanupArchivedRequests() {
  if (!process.env.DATABASE_URL) return;
  try {
    const result = await sql`
      DELETE FROM schedule_requests 
      WHERE is_archived_by_admin = TRUE 
      AND archived_at < NOW() - INTERVAL '30 days'
    `;
    if (result && (result as any).count > 0) {
       console.log(`Cleaned up ${(result as any).count} old archived schedule requests`);
    }
  } catch (error) {
    console.error('Error cleaning up archived requests:', error);
  }
}

app.use(async (req, res, next) => {
  if (!dbInitialized) {
    await initDB();
    dbInitialized = true;
    cleanupArchivedRequests(); // Fire and forget
  }
  next();
});

// Run it once every 24 hours if the server stays alive
setInterval(cleanupArchivedRequests, 24 * 60 * 60 * 1000);

app.post('/api/auth/register', async (req, res) => {
  return res.status(403).json({ error: 'Public registration is disabled. Please contact an administrator to create an account.' });
});

app.get('/api/debug-db', (req, res) => {
  res.json({ dbUrl: process.env.DATABASE_URL ? process.env.DATABASE_URL.substring(0, 20) + '...' : 'undefined' });
});

// Login
app.post('/api/auth/login', async (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Identifier and password are required' });
  }

  try {
    const rows = await sql`SELECT * FROM users WHERE username = ${identifier} OR email = ${identifier}`;
    const user = rows[0];

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user.id, username: user.username, role: user.role, firstName: user.firstName, lastName: user.lastName }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: { id: user.id, username: user.username, role: user.role, firstName: user.firstName, lastName: user.lastName, gender: user.gender, username_changed: user.username_changed } });
  } catch (error: any) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message, cause: error.cause ? String(error.cause) : undefined });
  }
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
  const tokenUser = (req as any).user;
  try {
    const rows = await sql`
      SELECT u.id, u.username, u.email, u."firstName", u."lastName", u.gender, u.role, u.department_id, u.username_changed, d.name as department_name
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.id = ${tokenUser.id}
    `;
    const user = rows[0];
    if (!user) return res.sendStatus(404);
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update own profile
app.put('/api/auth/profile', authenticateToken, async (req, res) => {
  const user = (req as any).user;
  const { email, password, currentPassword, username } = req.body;
  try {
    const userRow = await sql`SELECT username, username_changed, password FROM users WHERE id = ${user.id}`;
    if (!userRow.length) return res.status(404).json({ error: 'User not found' });
    
    let setUsernameChanged = false;
    let newUsername = userRow[0].username;
    
    if (username && username !== userRow[0].username) {
      if (userRow[0].username_changed) {
        return res.status(403).json({ error: 'You have already changed your username once.' });
      }
      newUsername = username;
      setUsernameChanged = true;
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }
      if (!currentPassword) {
        return res.status(400).json({ error: 'Current password is required to change password.' });
      }
      const isMatch = await bcrypt.compare(currentPassword, userRow[0].password);
      if (!isMatch) {
        return res.status(403).json({ error: 'Incorrect current password.' });
      }
      const hash = await bcrypt.hash(password, 10);
      await sql`UPDATE users SET username = ${newUsername}, username_changed = ${setUsernameChanged || userRow[0].username_changed}, email = ${email || null}, password = ${hash} WHERE id = ${user.id}`;
    } else {
      await sql`UPDATE users SET username = ${newUsername}, username_changed = ${setUsernameChanged || userRow[0].username_changed}, email = ${email || null} WHERE id = ${user.id}`;
    }
    
    // Fetch updated user
    const rows = await sql`
      SELECT u.id, u.username, u.email, u."firstName", u."lastName", u.gender, u.role, u.department_id, u.username_changed, d.name as department_name
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.id = ${user.id}
    `;
    res.json(rows[0]);
  } catch (error: any) {
    if (error.code === '23505') {
      return res.status(400).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Impersonate user (Developer Only)
app.post('/api/auth/impersonate', authenticateToken, requireDeveloper, async (req, res) => {
  const { userId } = req.body;
  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  try {
    const rows = await sql`SELECT id, username, email, "firstName", "lastName", gender, role, username_changed FROM users WHERE id = ${userId}`;
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role === 'Admin') {
      return res.status(403).json({ error: 'Cannot impersonate an Admin' });
    }

    const token = jwt.sign({ 
      id: user.id, 
      username: user.username, 
      role: user.role, 
      firstName: user.firstName, 
      lastName: user.lastName 
    }, JWT_SECRET, { expiresIn: '24h' });

    res.json({ token, user });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// User Management (Developer and Admin)

// Get all users (public, read-only view)
app.get('/api/public/users', authenticateToken, async (req, res) => {
  try {
    const rows = await sql`
      SELECT u.id, u.username, u."firstName", u."lastName", u.gender, u.department_id, d.name as department_name
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.role NOT IN ('Admin', 'Developer')
    `;
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get public users (for swapping)
app.get('/api/users/public', authenticateToken, async (req, res) => {
  try {
    const rows = await sql`
      SELECT id, "firstName", "lastName"
      FROM users
      WHERE role = 'User'
    `;
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});
app.get('/api/users', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  try {
    const user = (req as any).user;
    const { search, role, gender, department, sortBy = 'firstName', sortDir = 'asc' } = req.query;

    let query = sql`
      SELECT u.id, u.username, u.email, u."firstName", u."lastName", u.gender, u.role, u.department_id, u.username_changed, d.name as department_name
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE 1=1
    `;

    if (user.role === 'Admin') {
      query = sql`${query} AND u.role != 'Developer'`;
    }

    if (role && role !== 'All') {
      query = sql`${query} AND u.role = ${role as string}`;
    }

    if (gender && gender !== 'All') {
      query = sql`${query} AND u.gender = ${gender as string}`;
    }

    if (department && department !== 'All') {
      query = sql`${query} AND d.name = ${department as string}`;
    }

    if (search) {
      const searchStr = `%${search as string}%`;
      query = sql`${query} AND (
        u.username ILIKE ${searchStr} OR 
        u."firstName" ILIKE ${searchStr} OR 
        u."lastName" ILIKE ${searchStr} OR 
        d.name ILIKE ${searchStr}
      )`;
    }

    // Sorting
    const allowedSortColumns: Record<string, string> = {
      'firstName': 'u."firstName"',
      'lastName': 'u."lastName"',
      'gender': 'u.gender'
    };
    const sortColumn = allowedSortColumns[sortBy as string] || 'u."firstName"';
    const sortDirection = sortDir === 'desc' ? 'DESC' : 'ASC';

    query = sql`${query} ORDER BY ${sql.unsafe(sortColumn)} ${sql.unsafe(sortDirection)}`;

    const rows = await query;
    res.json(rows);
  } catch (error) {
    console.error('Error in GET /api/users:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create user
app.post('/api/users', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { username, email, password, firstName, lastName, gender, role, department_id } = req.body;
  const user = (req as any).user;
  
  if (user.role === 'Admin' && (role === 'Admin' || role === 'Developer')) {
    return res.status(403).json({ error: 'Admins cannot create Admin or Developer accounts' });
  }

  try {
    const validGender = gender === 'Female' ? 'Female' : 'Male';
    const hash = await bcrypt.hash(password, 10);
    const rows = await sql`
      INSERT INTO users (username, email, password, "firstName", "lastName", gender, role, department_id) 
      VALUES (${username}, ${email || null}, ${hash}, ${firstName}, ${lastName}, ${validGender}, ${role || 'User'}, ${department_id || null})
      RETURNING id
    `;
    res.status(201).json({ id: rows[0].id, message: 'User created' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Update user
app.put('/api/users/:id', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { id } = req.params;
  const { username, email, password, firstName, lastName, gender, role, department_id, reset_username_changed } = req.body;
  const currentUser = (req as any).user;
  
  try {
    const targetUser = await sql`SELECT role, gender, username_changed FROM users WHERE id = ${id}`;
    
    if (currentUser.role === 'Admin') {
      if (targetUser.length > 0 && (targetUser[0].role === 'Admin' || targetUser[0].role === 'Developer')) {
        return res.status(403).json({ error: 'Admins cannot edit Admin or Developer accounts' });
      }
      if (role === 'Admin' || role === 'Developer') {
         return res.status(403).json({ error: 'Admins cannot upgrade a user to Admin or Developer' });
      }
    }

    const validGender = gender ? (gender === 'Female' ? 'Female' : 'Male') : (targetUser[0]?.gender || 'Male');
    const newUsernameChanged = reset_username_changed ? false : targetUser[0]?.username_changed;

    if (password) {
      const hash = await bcrypt.hash(password, 10);
      await sql`UPDATE users SET username = ${username}, email = ${email || null}, password = ${hash}, "firstName" = ${firstName}, "lastName" = ${lastName}, gender = ${validGender}, role = ${role}, department_id = ${department_id || null}, username_changed = ${newUsernameChanged} WHERE id = ${id}`;
    } else {
      await sql`UPDATE users SET username = ${username}, email = ${email || null}, "firstName" = ${firstName}, "lastName" = ${lastName}, gender = ${validGender}, role = ${role}, department_id = ${department_id || null}, username_changed = ${newUsernameChanged} WHERE id = ${id}`;
    }
    res.json({ message: 'User updated' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Delete user
app.delete('/api/users/:id', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { id } = req.params;
  const currentUser = (req as any).user;
  
  try {
    if (parseInt(id) === currentUser.id) {
      return res.status(400).json({ error: 'Cannot delete yourself' });
    }
    
    const targetUser = await sql`SELECT role FROM users WHERE id = ${id}`;
    if (targetUser.length > 0 && targetUser[0].role === 'Developer') {
      return res.status(403).json({ error: 'Developer accounts cannot be deleted via the application' });
    }

    if (currentUser.role === 'Admin') {
      if (targetUser.length > 0 && targetUser[0].role === 'Admin') {
        return res.status(403).json({ error: 'Admins cannot delete Admin accounts' });
      }
    }

    await sql`DELETE FROM users WHERE id = ${id}`;
    res.json({ message: 'User deleted' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Bulk create users (Admin/Developer only)
app.post('/api/users/bulk', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { users: bulkUsers } = req.body;
  const currentUser = (req as any).user;
  
  if (!Array.isArray(bulkUsers)) {
    return res.status(400).json({ error: 'Expected users array' });
  }

  // Fetch departments to map names to IDs
  const departmentsRows = await sql`SELECT id, name FROM departments`;
  const depMap = new Map(departmentsRows.map((d: any) => [d.name.toLowerCase().trim(), d.id]));

  const results = {
    success: 0,
    errors: [] as string[]
  };

  for (let i = 0; i < bulkUsers.length; i++) {
    const u = bulkUsers[i];
    const rowNum = i + 1; // 1-indexed for user display

    if (!u.username || !u.firstName || !u.lastName || !u.password) {
      results.errors.push(`Row ${rowNum}: Missing required fields (username, firstName, lastName, password).`);
      continue;
    }

    let parsedRole = 'User';
    if (u.role) {
      const lowerRole = u.role.toLowerCase().trim();
      if (lowerRole === 'admin') parsedRole = 'Admin';
      else if (lowerRole === 'developer') parsedRole = 'Developer';
      else parsedRole = 'User'; // Fallback to User for unrecognized strings
    }

    let parsedGender = 'Male';
    if (u.gender) {
      const lowerGender = u.gender.toLowerCase().trim();
      if (lowerGender === 'female' || lowerGender === 'f') parsedGender = 'Female';
      else parsedGender = 'Male';
    }

    if (currentUser.role === 'Admin' && (parsedRole === 'Admin' || parsedRole === 'Developer')) {
      results.errors.push(`Row ${rowNum} (${u.username}): Admins cannot create Admin or Developer accounts.`);
      continue;
    }

    let depId = null;
    if (u.department) {
      const foundId = depMap.get(u.department.toLowerCase().trim());
      if (foundId) {
        depId = foundId;
      } else {
        results.errors.push(`Row ${rowNum} (${u.username}): Department "${u.department}" not found.`);
        continue;
      }
    }

    try {
      const hash = await bcrypt.hash(u.password, 10);
      await sql`
        INSERT INTO users (username, email, password, "firstName", "lastName", gender, role, department_id) 
        VALUES (${u.username}, ${u.email || null}, ${hash}, ${u.firstName}, ${u.lastName}, ${parsedGender}, ${parsedRole}, ${depId})
      `;
      results.success++;
    } catch (error: any) {
      if (error.code === '23505') { // unique violation
        results.errors.push(`Row ${rowNum} (${u.username}): Username or email already exists.`);
      } else {
        results.errors.push(`Row ${rowNum} (${u.username}): Database error ${error.message}`);
      }
    }
  }

  res.json(results);
});

// Departments Endpoints

app.get('/api/departments', async (req, res) => {
  try {
    const rows = await sql`SELECT * FROM departments ORDER BY name ASC`;
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/departments', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    const rows = await sql`INSERT INTO departments (name) VALUES (${name}) RETURNING *`;
    res.status(201).json(rows[0]);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.put('/api/departments/:id', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    await sql`UPDATE departments SET name = ${name} WHERE id = ${id}`;
    res.json({ message: 'Department updated' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/departments/:id', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { id } = req.params;
  try {
    await sql`DELETE FROM departments WHERE id = ${id}`;
    res.json({ message: 'Department deleted' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Shifts Endpoints

// Get shifts for current user
app.get('/api/shifts', authenticateToken, async (req, res) => {
  const user = (req as any).user;
  try {
    const rows = await sql`SELECT date, shift, hours, notes, public_notes, attendance_status, COALESCE(late_minutes, 0) as late_minutes FROM shifts WHERE user_id = ${user.id}`;
    const dayDataMap: Record<string, any> = {};
    for (const shift of rows) {
      dayDataMap[shift.date] = shift;
    }
    res.json(dayDataMap);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/users/:id/shifts', authenticateToken, async (req, res) => {
  const { id } = req.params;
  try {
    const rows = await sql`SELECT date, shift, hours, public_notes, attendance_status, COALESCE(late_minutes, 0) as late_minutes FROM shifts WHERE user_id = ${id}`;
    const dayDataMap: Record<string, any> = {};
    for (const shift of rows) {
      dayDataMap[shift.date] = shift;
    }
    res.json(dayDataMap);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all shifts (public, read-only view)
app.get('/api/public/shifts', authenticateToken, async (req, res) => {
  const { month } = req.query; // YYYY-MM
  try {
    const rows = await sql`
      SELECT s.user_id, s.date, s.shift, s.hours, s.public_notes 
      FROM shifts s
      JOIN users u ON s.user_id = u.id
      WHERE s.date LIKE ${month + '%'} AND u.role NOT IN ('Admin', 'Developer')
    `;
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all shifts (for Monthly Grid, Admin/Developer only)
app.get('/api/shifts/all', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { month } = req.query; // YYYY-MM
  try {
    const rows = await sql`
      SELECT user_id, date, shift, hours, public_notes, attendance_status, COALESCE(late_minutes, 0) as late_minutes
      FROM shifts 
      WHERE date LIKE ${month + '%'}
    `;
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update notes ONLY for a specific shift (safe for standard users)
app.put('/api/shifts/notes', authenticateToken, async (req, res) => {
  const user = (req as any).user;
  const { date, notes, public_notes } = req.body;
  
  if (!date) {
    return res.status(400).json({ error: 'Missing required field: date' });
  }

  const cleanNotes = typeof notes === 'string' ? notes.trim() : '';
  const cleanPublicNotes = typeof public_notes === 'string' ? public_notes.trim() : '';

  try {
    const existing = await sql`SELECT shift, hours, attendance_status, COALESCE(late_minutes, 0) as late_minutes FROM shifts WHERE user_id = ${user.id} AND date = ${date}`;
    const currentShift = existing.length > 0 ? existing[0].shift : 'free';
    const currentHours = existing.length > 0 ? Number(existing[0].hours) : 0;
    const hasAttendance = existing.length > 0 && (Boolean(existing[0].attendance_status) || Number(existing[0].late_minutes) > 0);

    if (currentShift === 'free' && currentHours === 0 && !hasAttendance && !cleanNotes && !cleanPublicNotes) {
      await sql`DELETE FROM shifts WHERE user_id = ${user.id} AND date = ${date}`;
    } else {
      // Upsert but ONLY for notes. If shift doesn't exist, we default to 'free' / 0 hours to hold the note.
      await sql`
        INSERT INTO shifts (user_id, date, shift, hours, notes, public_notes)
        VALUES (${user.id}, ${date}, 'free', 0, ${cleanNotes}, ${cleanPublicNotes})
        ON CONFLICT (user_id, date) DO UPDATE SET
          notes = EXCLUDED.notes,
          public_notes = EXCLUDED.public_notes
      `;
    }
    res.json({ message: 'Notes updated successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update or delete shift for current user
app.post('/api/shifts', authenticateToken, async (req, res) => {
  const user = (req as any).user;
  const { date, shift, hours, notes, public_notes } = req.body;
  
  if (!date || !shift || hours === undefined) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  if (user.role === 'User') {
    return res.status(403).json({ error: 'Users cannot directly edit their schedules. Please submit a schedule request instead.' });
  }

  const cleanNotes = typeof notes === 'string' ? notes.trim() : '';
  const cleanPublicNotes = typeof public_notes === 'string' ? public_notes.trim() : '';

  try {
    if (shift === 'free' && hours === 0 && !cleanNotes && !cleanPublicNotes) {
      const oldRows = await sql`SELECT shift FROM shifts WHERE user_id = ${user.id} AND date = ${date}`;
      const oldShift = oldRows.length > 0 ? oldRows[0].shift : 'free';
      await sql`DELETE FROM shifts WHERE user_id = ${user.id} AND date = ${date}`;
      
      if (oldShift !== 'free') {
        await logActivity('SHIFT_UPDATED', user.id, user.id, { date, oldShift, newShift: 'free' });
      }
    } else {
      const oldRows = await sql`SELECT shift FROM shifts WHERE user_id = ${user.id} AND date = ${date}`;
      const oldShift = oldRows.length > 0 ? oldRows[0].shift : 'free';
      
      await sql`
        INSERT INTO shifts (user_id, date, shift, hours, notes, public_notes)
        VALUES (${user.id}, ${date}, ${shift}, ${hours}, ${cleanNotes}, ${cleanPublicNotes})
        ON CONFLICT (user_id, date) DO UPDATE SET
          shift = EXCLUDED.shift,
          hours = EXCLUDED.hours,
          notes = EXCLUDED.notes,
          public_notes = EXCLUDED.public_notes
      `;
      
      if (oldShift !== shift) {
        await logActivity('SHIFT_UPDATED', user.id, user.id, { date, oldShift, newShift: shift });
      }
    }
    res.json({ message: 'Shift updated' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk upsert shifts (Admin/Developer only) - Optimized with batch operations
app.post('/api/shifts/bulk', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const { shifts } = req.body; // Array of { user_id, date, shift, hours, notes }
  if (!Array.isArray(shifts)) {
    return res.status(400).json({ error: 'Expected shifts array' });
  }

  if (shifts.length === 0) {
    return res.json({ message: 'No shifts to update' });
  }

  const user = (req as any).user;

  try {
    const userIds = Array.from(new Set(shifts.map((s: any) => s.user_id)));
    const targetUserId = userIds.length === 1 ? userIds[0] : null;

    let userMap = new Map<number, any>();
    if (userIds.length > 0) {
      const userRows = await sql`
        SELECT id, username, "firstName", "lastName"
        FROM users
        WHERE id = ANY(${userIds}::int[])
      `;
      userMap = new Map(userRows.map((u: any) => [u.id, u]));
    }

    const shiftUserIds = shifts.map((s: any) => s.user_id);
    const shiftDates = shifts.map((s: any) => s.date);
    const oldShiftsRows = await sql`
      SELECT user_id, date, shift, hours
      FROM shifts
      WHERE (user_id, date) IN (
        SELECT * FROM unnest(${shiftUserIds}::int[], ${shiftDates}::varchar[])
      )
    `;
    const oldShiftMap = new Map(oldShiftsRows.map((o: any) => [`${o.user_id}-${o.date}`, o]));

    const updates = shifts.map((s: any) => {
      const old = oldShiftMap.get(`${s.user_id}-${s.date}`);
      const oldShift = old ? old.shift : 'off';
      const userInfo = userMap.get(s.user_id);
      const employeeName = userInfo ? `${userInfo.firstName} ${userInfo.lastName}`.trim() : undefined;
      return {
        userId: s.user_id,
        employeeName,
        date: s.date,
        oldShift,
        newShift: s.shift,
        hours: s.hours
      };
    });

    const toDelete = shifts.filter(s => s.shift === 'free' && s.hours === 0);
    const toUpsert = shifts.filter(s => !(s.shift === 'free' && s.hours === 0));

    // Batch clear/delete in chunks of 100 (preserve rows that still hold personal or public notes)
    if (toDelete.length > 0) {
      const chunkSize = 100;
      for (let i = 0; i < toDelete.length; i += chunkSize) {
        const chunk = toDelete.slice(i, i + chunkSize);
        const userIds = chunk.map(s => s.user_id);
        const dates = chunk.map(s => s.date);
        await sql`
          DELETE FROM shifts 
          WHERE (user_id, date) IN (
            SELECT * FROM unnest(${userIds}::int[], ${dates}::varchar[])
          )
          AND COALESCE(TRIM(notes), '') = ''
          AND COALESCE(TRIM(public_notes), '') = ''
        `;
        await sql`
          UPDATE shifts
          SET shift = 'free', hours = 0, attendance_status = NULL, late_minutes = 0
          WHERE (user_id, date) IN (
            SELECT * FROM unnest(${userIds}::int[], ${dates}::varchar[])
          )
        `;
      }
    }

    // Batch upsert in chunks of 100 (preserve existing personal and public notes)
    if (toUpsert.length > 0) {
      const chunkSize = 100;
      for (let i = 0; i < toUpsert.length; i += chunkSize) {
        const chunk = toUpsert.slice(i, i + chunkSize);
        const userIds = chunk.map(s => s.user_id);
        const dates = chunk.map(s => s.date);
        const shiftTypes = chunk.map(s => s.shift);
        const hoursList = chunk.map(s => s.hours || 0);
        const notesList = chunk.map(s => s.notes || '');

        await sql`
          INSERT INTO shifts (user_id, date, shift, hours, notes, attendance_status, late_minutes)
          SELECT 
            u.user_id, u.date, u.shift, u.hours, u.notes, NULL, 0
          FROM unnest(
            ${userIds}::int[],
            ${dates}::varchar[],
            ${shiftTypes}::varchar[],
            ${hoursList}::numeric[],
            ${notesList}::text[]
          ) AS u(user_id, date, shift, hours, notes)
          ON CONFLICT (user_id, date) DO UPDATE SET
            shift = EXCLUDED.shift,
            hours = EXCLUDED.hours,
            attendance_status = NULL,
            late_minutes = 0
        `;
      }
    }

    await logActivity('BULK_SHIFT_UPDATE', user.id, targetUserId, {
      totalUpdated: shifts.length,
      upsertedCount: toUpsert.length,
      deletedCount: toDelete.length,
      updates
    });

    res.json({ message: 'Bulk shifts updated successfully' });
  } catch (error: any) {
    console.error('Error in bulk shift update:', error);
    res.status(500).json({ error: error.message });
  }
});

// Dashboard Metrics Endpoint
app.get('/api/dashboard/metrics', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const today = (req.query.date as string) || new Date().toISOString().split('T')[0];
  try {
    const rows = await sql`
      SELECT 
        u.id, u.username, u."firstName", u."lastName", u.department_id, 
        d.name as department_name,
        s.shift, s.hours, s.public_notes, s.attendance_status, COALESCE(s.late_minutes, 0) as late_minutes
      FROM users u
      LEFT JOIN shifts s ON u.id = s.user_id AND s.date = ${today}
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.role NOT IN ('Admin', 'Developer')
      ORDER BY u."firstName" ASC, u."lastName" ASC
    `;

    const metrics = categorizeDashboardMetrics(rows as DashboardMetricUserRow[]);
    res.json(metrics);
  } catch (error: unknown) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Duplicate Shifts Endpoint
app.post('/api/shifts/duplicate', authenticateToken, requireAdminOrDeveloper, async (req, res) => {
  const user = (req as any).user;
  const { userId, sourceMonth, targetMonth } = req.body;
  if (!userId || !sourceMonth || !targetMonth) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const [targetYearStr, targetMonthStr] = targetMonth.split('-');
    const targetYear = parseInt(targetYearStr, 10);
    const targetMonthNum = parseInt(targetMonthStr, 10);
    const daysInTargetMonth = new Date(targetYear, targetMonthNum, 0).getDate();

    const sourceShifts = await sql`
      SELECT date, shift
      FROM shifts 
      WHERE user_id = ${userId} AND date LIKE ${sourceMonth + '%'}
    `;

    const getDefaultShiftHours = (shiftKey: string): number => {
      if (shiftKey === '12h-m' || shiftKey === '12h-e') return 12;
      if (shiftKey === '8h' || shiftKey === 'holiday' || shiftKey === 'on-leave') return 8;
      return 0;
    };

    const newShifts = [];
    for (const shift of sourceShifts) {
      if (shift.shift === 'absent') continue;
      const dayStr = shift.date.split('-')[2];
      const dayNum = parseInt(dayStr, 10);
      if (dayNum <= daysInTargetMonth) {
        const targetDate = `${targetMonth}-${dayStr}`;
        newShifts.push({
          date: targetDate,
          shift: shift.shift,
          hours: getDefaultShiftHours(shift.shift)
        });
      }
    }

    if (newShifts.length > 0) {
      const toDelete = newShifts.filter(s => s.shift === 'free' && s.hours === 0);
      const toUpsert = newShifts.filter(s => !(s.shift === 'free' && s.hours === 0));

      if (toDelete.length > 0) {
        const deleteDates = toDelete.map(s => s.date);
        await sql`
          DELETE FROM shifts 
          WHERE user_id = ${userId} AND date = ANY(${deleteDates})
            AND COALESCE(TRIM(notes), '') = ''
            AND COALESCE(TRIM(public_notes), '') = ''
        `;
        await sql`
          UPDATE shifts
          SET shift = 'free', hours = 0, attendance_status = NULL, late_minutes = 0
          WHERE user_id = ${userId} AND date = ANY(${deleteDates})
        `;
      }

      if (toUpsert.length > 0) {
        const userIds = toUpsert.map(() => userId);
        const dates = toUpsert.map(s => s.date);
        const shiftTypes = toUpsert.map(s => s.shift);
        const hoursList = toUpsert.map(s => s.hours || 0);

        await sql`
          INSERT INTO shifts (user_id, date, shift, hours, notes, attendance_status, late_minutes)
          SELECT 
            u.user_id, u.date, u.shift, u.hours, '', NULL, 0
          FROM unnest(
            ${userIds}::int[],
            ${dates}::varchar[],
            ${shiftTypes}::varchar[],
            ${hoursList}::numeric[]
          ) AS u(user_id, date, shift, hours)
          ON CONFLICT (user_id, date) DO UPDATE SET
            shift = EXCLUDED.shift,
            hours = EXCLUDED.hours,
            attendance_status = NULL,
            late_minutes = 0
        `;
      }

      await logActivity('DUPLICATE_SHIFT_UPDATE', user.id, userId, {
        sourceMonth,
        targetMonth,
        duplicatedCount: newShifts.length
      });
    }

    res.json({ message: 'Shifts duplicated successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.use('/api/requests', scheduleRequestsRouter);
app.use('/api/activity-logs', activityLogsRouter);
app.use('/api/holidays', holidaysRouter);
app.use('/api/attendance', attendanceRouter);

// For Vercel Serverless Functions, we need to export the Express app
export default app;

// For local development
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`API server running on http://localhost:${PORT}`);
  });
}
