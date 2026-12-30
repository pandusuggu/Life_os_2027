import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { DailyRoutinePage } from './pages/DailyRoutinePage';
import { StudyTrackerPage } from './pages/StudyTrackerPage';
import { HeatmapPage } from './pages/HeatmapPage';
import { GamificationPage } from './pages/GamificationPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { FlashcardsPage } from './pages/FlashcardsPage';
import { JournalPage } from './pages/JournalPage';
import { EntertainmentPage } from './pages/EntertainmentPage';
import { MoviePickerPage } from './pages/MoviePickerPage';
import { MovieCollectionPage } from './pages/MovieCollectionPage';
import { CareerPage } from './pages/CareerPage';
import { SettingsPage } from './pages/SettingsPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b1120]">
        <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#2f7cf6] border-t-transparent" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <Layout>{children}</Layout>;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
              <Route path="/routine" element={<ProtectedRoute><DailyRoutinePage /></ProtectedRoute>} />
              <Route path="/study" element={<ProtectedRoute><StudyTrackerPage /></ProtectedRoute>} />
              <Route path="/heatmap" element={<ProtectedRoute><HeatmapPage /></ProtectedRoute>} />
              <Route path="/gamification" element={<ProtectedRoute><GamificationPage /></ProtectedRoute>} />
              <Route path="/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
              <Route path="/flashcards" element={<ProtectedRoute><FlashcardsPage /></ProtectedRoute>} />
              <Route path="/journal" element={<ProtectedRoute><JournalPage /></ProtectedRoute>} />
              <Route path="/entertainment" element={<ProtectedRoute><EntertainmentPage /></ProtectedRoute>} />
              <Route path="/movie-picker" element={<ProtectedRoute><MoviePickerPage /></ProtectedRoute>} />
              <Route path="/movies" element={<ProtectedRoute><MovieCollectionPage /></ProtectedRoute>} />
              <Route path="/career" element={<ProtectedRoute><CareerPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
