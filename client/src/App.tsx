import React, { createContext, useContext, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import CandidatesPage from './pages/CandidatesPage';
import CandidateDetailPage from './pages/CandidateDetailPage';
import MeetingDetailPage from './pages/MeetingDetailPage';
import ApplyPage from './pages/ApplyPage';

interface Session {
  session: string;
  sessionToken: string;
  environment: string;
  scoringUrl: string;
  email: string;
}

interface AppContextType {
  session: Session | null;
  setSession: (s: Session | null) => void;
}

export const AppContext = createContext<AppContextType>({
  session: null,
  setSession: () => {},
});

export function useApp() {
  return useContext(AppContext);
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session } = useApp();
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);

  return (
    <AppContext.Provider value={{ session, setSession }}>
      <BrowserRouter>
        <Routes>
          {/* Public applicant flow */}
          <Route path="/apply" element={<ApplyPage />} />

          {/* Recruiter flow — requires login */}
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/candidates"
            element={<RequireAuth><CandidatesPage /></RequireAuth>}
          />
          <Route
            path="/candidates/:id"
            element={<RequireAuth><CandidateDetailPage /></RequireAuth>}
          />
          <Route
            path="/candidates/:id/meetings/:meetingId"
            element={<RequireAuth><MeetingDetailPage /></RequireAuth>}
          />

          {/* Default: applicants go to /apply, recruiter root goes to /candidates */}
          <Route path="*" element={<Navigate to="/apply" replace />} />
        </Routes>
      </BrowserRouter>
    </AppContext.Provider>
  );
}
