// 数据生成规则（企业与到期日），浏览器端与服务端共用。
const ENTERPRISES = [
  "星河智造", "青禾农业", "北岸物流", "云栖数科", "栖木文创", "望舒医疗",
  "景行能源", "拾光教育", "南屿商贸", "同舟建材", "墨澜影视", "澜沧生物",
  "知野食品", "岁寒精工", "雅集会展", "玄石软件", "长庚化学", "白鹭旅游",
  "砚山纺织", "澄海电子", "嵩阳机械", "沐阳宠物", "驿路快递", "秋水广告",
  "磐石安保", "晨曦烘焙", "望江茶业", "叠翠园艺", "流萤照明", "远岫汽配"
];
const INDUSTRY = ["智造", "科技", "商贸", "文创", "医药", "物流"];
const FLOORS = ["3F", "7F", "12F", "18F", "22F"];
export const ADVISORS = [
  { id: "SA01", name: "招商顾问 · 陈立在" },
  { id: "SA02", name: "招商顾问 · 韩雪铜" },
  { id: "SA03", name: "招商顾问 · 柴望之" }
];
export const MANAGERS = [
  { id: "MM01", name: "会员经理 · 顾青汀" },
  { id: "MM02", name: "会员经理 · 沈砚书" },
  { id: "MM03", name: "会员经理 · 苏拾一" }
];

export function pad(n, width) {
  return String(n).padStart(width, "0");
}

export function buildEnterprises() {
  const list = [];
  for (let i = 0; i < ENTERPRISES.length; i += 1) {
    list.push({
      id: "EN" + pad(i + 1, 3),
      name: ENTERPRISES[i] + INDUSTRY[i % INDUSTRY.length],
      contractNo: "HT-2026-" + pad(i + 1, 4),
      sales: ADVISORS[i % 3],
      manager: MANAGERS[i % 3],
      floor: FLOORS[i % FLOORS.length]
    });
  }
  for (let i = 0; i < 70; i += 1) {
    list.push({
      id: "EN" + pad(i + 31, 3),
      name: ENTERPRISES[i % ENTERPRISES.length] + (i % 2 === 0 ? "二号店" : "分公司") + "·" + pad(i + 1, 2),
      contractNo: "HT-2026-" + pad(i + 31, 4),
      sales: ADVISORS[(i + 1) % 3],
      manager: MANAGERS[(i + 2) % 3],
      floor: FLOORS[(i + 2) % FLOORS.length]
    });
  }
  return list;
}

/**
 * 期次到期日（基准日 2026-11-30）：
 * - 期次 1 按企业序号依次落在 11-16 至 12-06，其中 11-30 至 12-06 正好是本周，共 100 条；
 * - 期次 2 从 12-07 起每 3 天一格往后排，保证有足够多的跨月、跨年样本。
 */
export function dueDateFor(contractIndex, periodNo) {
  if (periodNo === 1) {
    const iso = new Date(Date.UTC(2026, 10, 16) + contractIndex * 86400000).toISOString();
    return iso.slice(0, 10);
  }
  const iso = new Date(Date.UTC(2026, 11, 7) + (contractIndex * 4 + periodNo - 2) * 3 * 86400000).toISOString();
  return iso.slice(0, 10);
}
