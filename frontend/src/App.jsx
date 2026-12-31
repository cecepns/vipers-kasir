import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { OfflineSyncProvider } from "@/context/OfflineSyncContext";
import AppLayout from "@/components/layout/AppLayout";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import PosPage from "@/pages/PosPage";
import ProductsPage from "@/pages/ProductsPage";
import FinancePage from "@/pages/FinancePage";
import PurchasesPage from "@/pages/PurchasesPage";
import StockOpnamePage from "@/pages/StockOpnamePage";
import ReportsPage from "@/pages/ReportsPage";
import ContactsPage from "@/pages/ContactsPage";
import UsersPage from "@/pages/UsersPage";
import TrashPage from "@/pages/TrashPage";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7]">
        <div className="w-8 h-8 border-4 border-[#1B4332] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <OfflineSyncProvider>
        <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3000,
            style: { borderRadius: "12px", fontSize: "13px" },
          }}
        />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="pos" element={<PosPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="finance" element={<FinancePage />} />
            <Route path="purchases" element={<PurchasesPage />} />
            <Route path="stock-opname" element={<StockOpnamePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="customers" element={<ContactsPage type="customers" />} />
            <Route path="suppliers" element={<ContactsPage type="suppliers" />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="trash" element={<TrashPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </OfflineSyncProvider>
    </AuthProvider>
  );
}
