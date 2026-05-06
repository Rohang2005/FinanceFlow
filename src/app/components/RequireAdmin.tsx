import { Navigate } from 'react-router-dom';
import { getAuthRole } from '@/app/api/client';

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const role = getAuthRole();
  if (role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

