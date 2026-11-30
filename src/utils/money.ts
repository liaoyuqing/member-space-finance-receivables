/** 金额（分）转千分位字符串，如 2480000 → "24,800.00"。整数分运算，不引入浮点累加误差。 */
export function formatFen(fen: number): string {
  if (!Number.isFinite(fen)) return "-";
  const negative = fen < 0;
  const abs = Math.abs(Math.trunc(fen));
  const yuan = Math.floor(abs / 100);
  const cents = abs % 100;
  const grouped = yuan.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const text = grouped + "." + cents.toString().padStart(2, "0");
  return negative ? "-" + text : text;
}
