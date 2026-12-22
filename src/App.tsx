import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Login } from './components/Login';
import { ShiftTracker } from './components/ShiftTracker';
import { AdminLayout } from './components/AdminLayout';
import { UsersView } from './components/UsersView';
import { DepartmentsView } from './components/DepartmentsView';
import { AdminScheduleView } from './components/AdminScheduleView';
import { AdminAttendanceView } from './components/AdminAttendanceView';
import { Profile } from './components/Profile';
import { AdminDashboard } from './components/AdminDashboard';
import { ScheduleRequestsAdminView } from './components/ScheduleRequestsAdminView';
import { ActivityLogsView } from './components/ActivityLogsView';
import { Toaster } from 'react-hot-toast';
import { ModalProvider } from './context/ModalContext';

function ProtectedRoute({ children, roles }: { children: React.ReactNode, roles?: string[] }) {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (savedTheme === 'light') {
      document.documentElement.classList.remove('dark');
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    }
  }, []);

  return (
    <AuthProvider>
      <ModalProvider>
        <Toaster position="top-right" />
        <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Navigate to="/login" replace />} />
          
          <Route 
            path="/admin" 
            element={
              <ProtectedRoute roles={['Admin', 'Developer']}>
                <AdminLayout />
              </ProtectedRoute>
            } 
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="users" element={<UsersView />} />
            <Route path="departments" element={<DepartmentsView />} />
            <Route path="schedule" element={<AdminScheduleView />} />
            <Route path="attendance" element={<AdminAttendanceView />} />
            <Route path="requests" element={<ScheduleRequestsAdminView />} />
            <Route path="logs" element={<ActivityLogsView />} />
          </Route>

          <Route 
            path="/" 
            element={
              <ProtectedRoute>
                <ShiftTracker />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/profile" 
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            } 
          />
        </Routes>
      </BrowserRouter>
      </ModalProvider>
    </AuthProvider>
  );
}
