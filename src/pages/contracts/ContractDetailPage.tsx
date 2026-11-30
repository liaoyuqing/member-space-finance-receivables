import { useParams, useSearchParams, Link } from "react-router-dom";
import { Tabs } from "tdesign-react";

/** 行点击跳转的目标：合同详情的「回款与开票」标签页（由 S3-SALES 合同模块承接，这里给路由壳）。 */
export function ContractDetailPage() {
  const { contractNo = "" } = useParams();
  const [params] = useSearchParams();
  const tab = params.get("tab") ?? "payment-invoice";
  return (
    <div className="contract-detail" data-testid="contract-detail">
      <Link to="/finance/receivables">← 返回应收台账</Link>
      <h1 className="page-title">合同 {decodeURIComponent(contractNo)}</h1>
      <Tabs value={tab} list={[{ value: "payment-invoice", label: "回款与开票" }, { value: "basic", label: "合同信息" }]} />
    </div>
  );
}
