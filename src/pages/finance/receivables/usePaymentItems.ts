import { useQuery } from "@tanstack/react-query";
import type { PaymentItemListResult, PaymentItemQuery } from "../../../types";
import { fetchPaymentItems } from "./api";

/** 分期列表查询钩子：筛选、排序、分页变化都会重新请求，不读渲染层旧数组。 */
export function usePaymentItems(query: PaymentItemQuery, token: string) {
  return useQuery<PaymentItemListResult>({
    queryKey: ["payment-items", query, token],
    queryFn: ({ signal }) => fetchPaymentItems(query, token, signal),
    staleTime: 0,
    refetchOnWindowFocus: false
  });
}
