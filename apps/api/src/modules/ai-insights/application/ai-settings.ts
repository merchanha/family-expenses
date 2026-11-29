/** AI Insights settings resolved from env at boot (decisions #45, #46). */
export class AiSettings {
  constructor(
    /** AI_INSIGHTS_ENABLED === "true". Off → every /ai route but status is a 404. */
    readonly enabled: boolean,
    readonly dailyQuestionLimit: number,
    readonly dailySummaryLimit: number,
  ) {}
}
