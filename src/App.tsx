import { useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ReceivablesPage } from "./pages/finance/receivables";
import { ContractDetailPage } from "./pages/contracts/ContractDetailPage";
import { DEFAULT_TOKEN } from "./mocks/accounts";

export function App() {
  const [token, setToken] = useState<string>(DEFAULT_TOKEN);
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/finance/receivables" replace />} />
      <Route
        path="/finance/receivables"
        element={<ReceivablesPage token={token} onTokenChange={setToken} />}
      />
      <Route path="/contracts/:contractNo" element={<ContractDetailPage />} />
      <Route path="*" element={<div className="page-error">页面不存在</div>} />
    </Routes>
  );
}
