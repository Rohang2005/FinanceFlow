import { Navigate, useLocation } from 'react-router-dom';
import { getAuthToken } from '@/app/api/client';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = getAuthToken();
  const location = useLocation();

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

