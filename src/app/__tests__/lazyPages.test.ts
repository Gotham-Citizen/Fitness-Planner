import { describe, expect, it, vi } from "vitest";

import * as lazyPages from "../AppView/lazyPages";

vi.mock("../AccountPage/AccountPage", () => ({ AccountPage: () => null }));
vi.mock("../AuthPage/AuthPage", () => ({ AuthPage: () => null }));
vi.mock("../AddFriendPage/AddFriendPage", () => ({ AddFriendPage: () => null }));
vi.mock("../BalancePage/BalancePage", () => ({ BalancePage: () => null }));
vi.mock("../FriendsPage/FriendsPage", () => ({ FriendsPage: () => null }));
vi.mock("../HistoryPage/HistoryPage", () => ({ HistoryPage: () => null }));
vi.mock("../HomePage/HomePage", () => ({ HomePage: () => null }));
vi.mock("../JournalPage/JournalPage", () => ({ JournalPage: () => null }));
vi.mock("../PersonalRecordsPage/PersonalRecordsPage", () => ({ PersonalRecordsPage: () => null }));
vi.mock("../PkHistoryPage/PkHistoryPage", () => ({ PkHistoryPage: () => null }));
vi.mock("../PkPage/PkPage", () => ({ PkPage: () => null }));
vi.mock("../PkResultPage/PkResultPage", () => ({ PkResultPage: () => null }));
vi.mock("../PlannerPage/PlannerPage", () => ({ PlannerPage: () => null }));
vi.mock("../PointsShopPage/PointsShopPage", () => ({ PointsShopPage: () => null }));
vi.mock("../SessionPage/SessionPage", () => ({ SessionPage: () => null }));
vi.mock("../StreakPage/StreakPage", () => ({ StreakPage: () => null }));
vi.mock("../SummaryPage/SummaryPage", () => ({ SummaryPage: () => null }));
vi.mock("../TimerAlertsPage/TimerAlertsPage", () => ({ TimerAlertsPage: () => null }));
vi.mock("../WorkoutHistoryPage/WorkoutHistoryPage", () => ({ WorkoutHistoryPage: () => null }));
vi.mock("../WorkoutsPage/WorkoutsPage", () => ({ WorkoutsPage: () => null }));
vi.mock("../../components/organisms/MemeView/MemeView", () => ({ MemeView: () => null }));
vi.mock("../../components/organisms/MovementDetail/MovementDetail", () => ({ MovementDetail: () => null }));
vi.mock("../../components/organisms/PlanScheduleView/PlanScheduleView", () => ({ PlanScheduleView: () => null }));
vi.mock("../../components/organisms/QuestionnaireView/QuestionnaireView", () => ({ QuestionnaireView: () => null }));

type LazyLoader = { _payload: { _result: () => Promise<{ default: unknown }> } };

describe("lazyPages", () => {
  it("loads every lazy page and keeps its named export as the default", async () => {
    const entries = Object.entries(lazyPages) as unknown as Array<[string, LazyLoader]>;
    expect(entries).toHaveLength(24);
    for (const [, page] of entries) {
      const loaded = await page._payload._result();
      expect(typeof loaded.default).toBe("function");
    }
  });
});
