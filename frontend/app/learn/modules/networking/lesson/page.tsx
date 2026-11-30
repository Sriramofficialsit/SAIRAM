import { Suspense } from "react";
import LessonScreen from "@/components/courses/networking/lesson/LessonScreen";

// Every topic and stage: /learn/modules/networking/lesson?topic=2-1&stage=story
export default function Page() {
  return (
    <Suspense fallback={null}>
      <LessonScreen />
    </Suspense>
  );
}
