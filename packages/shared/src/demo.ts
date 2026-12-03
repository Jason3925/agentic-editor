/** 部署种子 / 作业演示主作品，禁止删除。 */
export const DEMO_WORK_ID = "a26cbd48-f6d3-45ca-8730-135ffee3e31f";

/** 演示链路初始版（仅私信）。 */
export const DEMO_INITIAL_VERSION_ID = "4823ccda-6fa3-44c6-ae75-8160bc3ffd9b";

/** 界面修改版（客厅 + 按钮）。 */
export const DEMO_UI_VERSION_ID = "ad349403-09b4-4204-842a-f7775594ebf8";

/** 热区版（按钮 → 热区）。 */
export const DEMO_HOTSPOT_VERSION_ID = "b21d9745-5594-4b8f-b098-831ec5da4e19";

/** 最终版（热区 + 世界书）；试玩无 versionId 时默认打开。 */
export const DEMO_FINAL_VERSION_ID = "0bf9753d-0536-4aed-b028-a60daebb8cf0";

/** 演示版本 id → 芯片展示名。 */
export const DEMO_VERSION_LABELS: Record<string, string> = {
  [DEMO_INITIAL_VERSION_ID]: "初始版",
  [DEMO_UI_VERSION_ID]: "界面修改版",
  [DEMO_HOTSPOT_VERSION_ID]: "热区版",
  [DEMO_FINAL_VERSION_ID]: "最终版",
};

export function demoVersionLabel(versionId: string, fallback?: string): string {
  return DEMO_VERSION_LABELS[versionId] ?? fallback ?? versionId.slice(0, 8);
}
