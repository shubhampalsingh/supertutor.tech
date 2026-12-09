import { Chat } from "@/components/Chat";
import { PageHeader } from "@/components/PageHeader";

export const metadata = { title: "Tutor" };

export default function TutorPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Tutor"
        title="What are you stuck on?"
        description="Ask anything, at any level. Your tutor works through it with you, one hint at a time, so the answer is yours and it sticks."
      />
      <div className="pt-6">
        <Chat
          mode="tutor"
          filesPurpose="Pick your syllabus, notes or slides and the tutor answers from them, citing each passage."
          greeting={"Hi. Tell me what you're working on and roughly where you're at, and we'll take it step by step."}
          placeholder="For example: why does recursion need a base case?"
        />
      </div>
    </div>
  );
}
