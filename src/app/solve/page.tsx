import { Chat } from "@/components/Chat";
import { PageHeader } from "@/components/PageHeader";

export const metadata = { title: "Solve from a photo" };

export default function SolvePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Problem solver"
        title="Snap a problem, see every step"
        description="Take a photo of a question, or type it out. You get a clear, numbered walkthrough, and you can ask about any step you want to understand better."
      />
      <div className="pt-6">
        <Chat
          mode="solve"
          filesPurpose="Pick your course files and the walkthrough uses the methods and notation your course teaches."
          allowSubjects={false}
          greeting={"Send a photo of a maths, science or language problem, or type it below. I'll walk you through it."}
          placeholder="Attach a photo, or type the problem"
        />
      </div>
    </div>
  );
}
