/** The parts of managing rewards; also what `?tab=` may say. */
export const REWARD_TABS = ["catalogue", "queue", "badges", "certificates", "earning"] as const;
export type RewardTab = (typeof REWARD_TABS)[number];
