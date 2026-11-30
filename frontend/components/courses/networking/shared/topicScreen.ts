// Props every topic's Concept / Visualize screen takes. LessonScreen fills them
// in from the learner's real progress, so a screen never types its own URLs,
// XP or header text. See registry.ts.
export type TopicScreenProps = {
  topicId: string;
  /** Where "Continue" goes after this stage is saved (from stageHref) */
  continueHref: string;
  /** Header values: "NETWORKING · MODULE 02 · TOPIC 2.1", the course-map link, the topic's XP */
  tracker: { label: string; exitHref: string; xp: number };
};
