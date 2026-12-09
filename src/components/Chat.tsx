"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, ImagePlus, Loader2, MessagesSquare, X } from "lucide-react";
import { encodeImage, type EncodedImage } from "@/lib/clientImage";
import { StudyFiles } from "@/components/StudyFiles";
import { Markdown } from "@/components/Markdown";

type Msg = {
  role: "user" | "assistant";
  content: string;
  image?: { mediaType: "image/jpeg"; data: string };
  previewUrl?: string;
};

const SUBJECTS = ["Math", "Science", "English", "History", "Coding", "Languages"];

export function Chat({
  mode,
  greeting,
  placeholder,
  allowSubjects = true,
  initialImage,
  filesPurpose,
}: {
  mode: "tutor" | "solve";
  /** How this page's agent uses the learner's files. */
  filesPurpose: string;
  greeting: string;
  placeholder: string;
  allowSubjects?: boolean;
  initialImage?: EncodedImage | null;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [subject, setSubject] = useState<string | undefined>();
  const [pendingImage, setPendingImage] = useState<EncodedImage | null>(
    initialImage ?? null
  );
  const [materialIds, setMaterialIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatIdRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    bottomRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" });
  }, [messages, busy]);

  async function send(text: string, image: EncodedImage | null) {
    if ((!text.trim() && !image) || busy) return;
    setError(null);
    setBusy(true);

    const userMsg: Msg = {
      role: "user",
      content: text.trim(),
      ...(image
        ? {
            image: { mediaType: image.mediaType, data: image.data },
            previewUrl: image.previewUrl,
          }
        : {}),
    };
    const history = [...messages, userMsg];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setPendingImage(null);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: chatIdRef.current ?? undefined,
          mode,
          subject,
          materialIds,
          messages: history.map((m) => ({
            role: m.role,
            content: m.content,
            image: m.image,
          })),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessages(history);
        setError(data.error ?? "That didn't go through. Try sending it again.");
        return;
      }

      const newChatId = res.headers.get("x-chat-id");
      if (newChatId) chatIdRef.current = newChatId;

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        const snapshot = acc;
        setMessages([...history, { role: "assistant", content: snapshot }]);
      }
    } catch {
      setMessages(history);
      setError("Connection dropped. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPendingImage(await encodeImage(file));
    } catch {
      setError("We couldn't read that image. Try a clearer photo or another file.");
    }
    e.target.value = "";
  }

  return (
    <div className="flex h-[calc(100dvh-21rem)] min-h-[440px] flex-col">
      {allowSubjects && messages.length === 0 && (
        <div role="group" aria-labelledby="subject-label" className="mb-3 flex flex-wrap items-center gap-2">
          <span id="subject-label" className="mr-1 text-sm text-slate-600">
            Subject <span className="text-slate-500">(optional)</span>
          </span>
          {SUBJECTS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={subject === s}
              onClick={() => setSubject(subject === s ? undefined : s)}
              className="choice"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="mb-3">
        <StudyFiles selected={materialIds} onChange={setMaterialIds} purpose={filesPurpose} collapsible />
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-busy={busy}
        aria-label="Conversation"
        className="card flex-1 space-y-4 overflow-y-auto p-4 sm:p-5"
      >
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
              <MessagesSquare className="h-5 w-5" aria-hidden />
            </span>
            <p className="mt-3 max-w-sm whitespace-pre-line text-sm text-slate-600">{greeting}</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] px-4 py-3 leading-relaxed ${
                m.role === "user" ? "bubble-user" : "bubble-ai"
              }`}
            >
              <span className="sr-only">{m.role === "user" ? "You said:" : "Tutor:"}</span>
              {m.previewUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.previewUrl}
                  alt="Your uploaded photo"
                  className="mb-2 max-h-52 rounded-xl"
                />
              )}
              {m.role === "user" ? (
                <div className="whitespace-pre-wrap">{m.content}</div>
              ) : m.content ? (
                <div className="max-w-[70ch] text-[15px]">
                  <Markdown text={m.content} />
                </div>
              ) : busy && i === messages.length - 1 ? (
                <span className="inline-flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Thinking
                </span>
              ) : null}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div role="alert" className="notice mt-2">
          {error}
        </div>
      )}

      {pendingImage && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pendingImage.previewUrl} alt="Photo to send" className="h-12 rounded-md" />
          <span className="text-sm text-slate-600">Photo attached</span>
          <button
            onClick={() => setPendingImage(null)}
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-ink"
            aria-label="Remove photo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <form
        className="sticky bottom-0 -mx-1 mt-2 flex items-end gap-2 bg-canvas px-1 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(input, pendingImage);
        }}
      >
        <input type="file" accept="image/*" hidden ref={fileRef} onChange={onPickFile} tabIndex={-1} />
        <button
          type="button"
          title="Attach a photo"
          onClick={() => fileRef.current?.click()}
          aria-label="Attach a photo"
          className="btn-secondary flex h-[42px] w-[42px] shrink-0 items-center justify-center"
        >
          <ImagePlus className="h-4 w-4" aria-hidden />
        </button>
        <label htmlFor={`${mode}-message`} className="sr-only">
          Your message
        </label>
        <input
          id={`${mode}-message`}
          autoComplete="off"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
          className="input min-w-0 flex-1"
        />
        <button
          type="submit"
          disabled={busy || (!input.trim() && !pendingImage)}
          className="btn-primary inline-flex h-[42px] shrink-0 items-center gap-1.5 px-4 sm:px-5"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              <span className="hidden sm:inline">Sending</span>
            </>
          ) : (
            <>
              <ArrowUp className="h-4 w-4 sm:hidden" aria-hidden />
              <span className="sr-only sm:not-sr-only">Send</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
