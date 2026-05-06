import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { getAuthToken } from '@/app/api/client';
import { Sidebar } from '@/app/components/Sidebar';
import { Login } from '@/app/components/Login';
import { Signup } from '@/app/components/Signup';
import { ResetPassword } from '@/app/components/ResetPassword';
import { Dashboard } from '@/app/components/Dashboard';
import { AddTransaction } from '@/app/components/AddTransaction';
import { Budget } from '@/app/components/Budget';
import { ForecastAlerts } from '@/app/components/ForecastAlerts';
import { Analytics } from '@/app/components/Analytics';
import { Profile } from '@/app/components/Profile';
import { LinkedAccounts } from '@/app/components/LinkedAccounts';
import { SmsAutoImport } from '@/app/components/SmsAutoImport';
import { RequireAuth } from '@/app/components/RequireAuth';
import { Admin } from '@/app/components/Admin';
import { RequireAdmin } from '@/app/components/RequireAdmin';
import { BudgetAlertsGate } from '@/app/components/BudgetAlertsGate';
import { CurrencyProvider } from '@/app/currency-context';
import { PreferencesProvider } from '@/app/preferences-context';

function DefaultPage() {
  if (getAuthToken()) return <Navigate to="/dashboard" replace />;
  return <Login />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DefaultPage />} />
        {/* Auth Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        
        {/* App Routes with Sidebar */}
        <Route
          path="/*"
          element={
            <RequireAuth>
              <PreferencesProvider>
                <CurrencyProvider>
                  <AppLayout />
                </CurrencyProvider>
              </PreferencesProvider>
            </RequireAuth>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

function AppLayout() {
  return (
    <div className="flex min-h-screen bg-background transition-colors duration-300">
      <BudgetAlertsGate />
      <Sidebar />
      <main className="flex-1 lg:ml-64 min-h-screen">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/add-transaction" element={<AddTransaction />} />
          <Route path="/accounts" element={<LinkedAccounts />} />
          <Route path="/sms-import" element={<SmsAutoImport />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/forecast-alerts" element={<ForecastAlerts />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/profile" element={<Profile />} />
           <Route
             path="/admin"
             element={
               <RequireAdmin>
                 <Admin />
               </RequireAdmin>
             }
           />
        </Routes>
      </main>
    </div>
  );
}
