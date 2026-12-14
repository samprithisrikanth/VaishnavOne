import { useState, type ComponentProps } from "react";
import {
  BarChart3,
  CalendarPlus,
  Loader2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { PageHeader } from "@/components/ui/StatCard";
import { CategoryBadge, PriorityBadge } from "@/components/ui/Badges";
import { aiApi } from "@/lib/ai";
import { toast } from "@/lib/toast";
import type { Role } from "@/types";

type ComplaintAnalysis = Awaited<ReturnType<typeof aiApi.analyzeComplaint>>;
type EventDraft = Awaited<ReturnType<typeof aiApi.draftEvent>>;
type CampusInsights = Awaited<ReturnType<typeof aiApi.getInsights>>;

export function AIAssistant({ role }: { role: Role }) {
  const [tab, setTab] = useState<"complaint" | "event" | "insights">(
    "complaint",
  );
  const [input, setInput] = useState("");
  const [complaintTitle, setComplaintTitle] = useState("");
  const [evidence, setEvidence] = useState<File[]>([]);
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [analysis, setAnalysis] = useState<ComplaintAnalysis | null>(null);
  const [eventTopic, setEventTopic] = useState("");
  const [eventCategory, setEventCategory] = useState("Technical");
  const [eventDate, setEventDate] = useState("");
  const [eventStart, setEventStart] = useState("09:00");
  const [eventEnd, setEventEnd] = useState("17:00");
  const [eventCapacity, setEventCapacity] = useState("100");
  const [eventDraft, setEventDraft] = useState<EventDraft | null>(null);
  const [selectedHallId, setSelectedHallId] = useState("");
  const [insights, setInsights] = useState<CampusInsights | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run<T>(task: () => Promise<T>, setter: (value: T) => void) {
    setBusy(true);
    setError("");
    try {
      setter(await task());
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to complete AI request.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitAiComplaint() {
    if (!complaintTitle.trim() || !input.trim()) {
      setError("Enter a complaint title and description.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const uploaded: Awaited<ReturnType<typeof aiApi.uploadEvidence>>[] = [];
      for (const file of evidence.slice(0, 5))
        uploaded.push(await aiApi.uploadEvidence(file));
      const result = await aiApi.createComplaint({
        title: complaintTitle,
        description: input,
        location,
        category: analysis?.category || category || "Other",
        priority: analysis?.priority || "Medium",
        summary: analysis?.summary || "",
        priorityReason: analysis?.priorityReason || "",
        attachments: uploaded,
      });
      toast(`Complaint ${result.code} submitted successfully.`, "success");
      setComplaintTitle("");
      setInput("");
      setEvidence([]);
      setAnalysis(null);
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Unable to submit complaint";
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }
  async function createAiEvent() {
    if (!eventDraft) return;
    setBusy(true);
    setError("");
    try {
      const venueId = selectedHallId;
      if (!venueId)
        throw new Error(
          "No suitable hall is available for this date, time and capacity. Choose another time or use Hall Booking first.",
        );
      const result = await aiApi.createEvent({
        title: eventDraft.title,
        description: eventDraft.description,
        objectives: eventDraft.objectives,
        eventDate,
        startTime: eventStart,
        endTime: eventEnd,
        capacity: Number(eventCapacity),
        category: eventCategory,
        venueId,
      });
      toast(
        `Event proposal ${result.title} submitted for approval.`,
        "success",
      );
      setEventDraft(null);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to create event";
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }
  function downloadEventPoster() {
    if (!eventDraft) return;
    const width = 1080;
    const height = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      toast("Unable to generate the event poster.", "error");
      return;
    }

    const roundedRect = (x: number, y: number, w: number, h: number, radius: number) => {
      context.beginPath();
      context.roundRect(x, y, w, h, radius);
    };
    const wrapText = (text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) => {
      const words = text.trim().split(/\s+/).filter(Boolean);
      let line = "";
      let lineCount = 0;
      for (let i = 0; i < words.length; i += 1) {
        const candidate = line ? `${line} ${words[i]}` : words[i];
        if (line && context.measureText(candidate).width > maxWidth) {
          context.fillText(line, x, y + lineCount * lineHeight);
          lineCount += 1;
          line = words[i];
          if (lineCount === maxLines - 1) {
            const remaining = [line, ...words.slice(i + 1)].join(" ");
            let clipped = remaining;
            while (clipped.length > 0 && context.measureText(`${clipped}…`).width > maxWidth) {
              clipped = clipped.slice(0, -1);
            }
            context.fillText(`${clipped.trimEnd()}…`, x, y + lineCount * lineHeight);
            return;
          }
        } else {
          line = candidate;
        }
      }
      if (line && lineCount < maxLines) context.fillText(line, x, y + lineCount * lineHeight);
    };

    context.fillStyle = "#faf7ff";
    context.fillRect(0, 0, width, height);
    const gradient = context.createLinearGradient(55, 55, 1025, 1295);
    gradient.addColorStop(0, "#3b0764");
    gradient.addColorStop(1, "#a855f7");
    roundedRect(55, 55, 970, 1240, 48);
    context.fillStyle = gradient;
    context.fill();
    context.beginPath();
    context.arc(900, 180, 180, 0, Math.PI * 2);
    context.fillStyle = "rgba(255,255,255,0.09)";
    context.fill();

    context.textAlign = "left";
    context.textBaseline = "top";
    context.fillStyle = "#f3e8ff";
    context.font = "600 30px Arial, sans-serif";
    context.fillText("VAISHNAV ONE PRESENTS", 110, 150);
    context.fillStyle = "#ffffff";
    context.font = "700 76px Arial, sans-serif";
    wrapText(eventDraft.title, 110, 300, 850, 92, 3);
    context.fillStyle = "#f3e8ff";
    context.font = "32px Arial, sans-serif";
    wrapText(eventDraft.description, 110, 610, 850, 46, 5);

    context.fillStyle = "#ffffff";
    context.font = "600 38px Arial, sans-serif";
    context.fillText(`${eventDate}  •  ${eventStart} – ${eventEnd}`, 110, 980);
    context.font = "32px Arial, sans-serif";
    context.fillText(`${eventCategory}  •  ${eventCapacity} participants`, 110, 1050);
    context.fillStyle = "#e9d5ff";
    context.font = "28px Arial, sans-serif";
    context.fillText("Register through Vaishnav One", 110, 1170);

    canvas.toBlob((blob) => {
      if (!blob) {
        toast("Unable to generate the event poster.", "error");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "vaishnav-one-event-poster-1080x1350.png";
      link.click();
      URL.revokeObjectURL(url);
      toast("1080 × 1350 event poster generated.", "success");
    }, "image/png");
  }
  return (
    <div>
      <PageHeader
        title="AI Campus Assistant"
        subtitle="Four focused AI capabilities using OpenRouter with Grok fallback."
      />
      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            { id: "complaint", label: "Complaint Intelligence" },
            { id: "event", label: "Smart Event Creator" },
            { id: "insights", label: "Campus Insights" },
          ] as const
        )
          .filter(
            (x) =>
              x.id === "complaint" ||
              (x.id === "event" &&
                [
                  "super_admin",
                  "campus_admin",
                  "hod",
                  "staff",
                  "event_coordinator",
                ].includes(role)) ||
              (x.id === "insights" &&
                ["super_admin", "campus_admin", "hod"].includes(role)),
          )
          .map((x) => (
            <button
              key={x.id}
              onClick={() => setTab(x.id)}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === x.id ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-600"}`}
            >
              {x.label}
            </button>
          ))}
      </div>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {tab === "complaint" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="card p-5">
            <h3 className="mb-1 text-sm font-semibold">Describe the issue</h3>
            <p className="mb-4 text-xs text-slate-500">
              AI suggests a category, priority and responsible department. A
              human makes the final decision.
            </p>
            <input
              className="input mb-3"
              value={complaintTitle}
              onChange={(e) => setComplaintTitle(e.target.value)}
              placeholder="Complaint title (required)"
            />
            <textarea
              className="input min-h-36 resize-y"
              maxLength={900}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Describe the campus issue..."
            />
            <input
              className="input mt-3"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (optional)"
            />
            <input
              className="input mt-3"
              type="file"
              accept="image/*,.pdf"
              multiple
              onChange={(e) =>
                setEvidence(Array.from(e.target.files || []).slice(0, 5))
              }
            />
            <p className="mt-1 text-xs text-slate-400">
              Attach up to 5 proof files (images or PDF, 10 MB each).
            </p>
            <input
              className="input mt-3"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Existing category (optional)"
            />
            <div className="mt-4 flex justify-between">
              <span className="text-xs text-slate-400">{input.length}/900</span>
              <button
                className="btn-primary"
                disabled={!input.trim() || !complaintTitle.trim() || busy}
                onClick={() =>
                  void run(
                    () =>
                      aiApi.analyzeComplaint({
                        title: complaintTitle,
                        description: input,
                        location,
                        category,
                      }),
                    setAnalysis,
                  )
                }
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}{" "}
                Analyze complaint
              </button>
              {analysis && ["student", "staff"].includes(role) && (
                <button
                  className="btn-primary"
                  disabled={busy || !complaintTitle.trim()}
                  onClick={() => void submitAiComplaint()}
                >
                  Submit complaint with AI suggestions
                </button>
              )}
            </div>
          </section>
          <section className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">Suggested filing</h3>
            {!analysis ? (
              <p className="py-16 text-center text-sm text-slate-400">
                AI recommendations will appear here.
              </p>
            ) : (
              <div className="space-y-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Category</p>
                  <div className="mt-1">
                    <CategoryBadge category={analysis.category as any} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Priority</p>
                  <div className="mt-1">
                    <PriorityBadge priority={analysis.priority as any} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Suggested department</p>
                  <p className="font-medium">
                    {analysis.department || "Manual assignment required"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Summary</p>
                  <p>{analysis.summary}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Priority reasoning</p>
                  <p>
                    {analysis.priorityReason ||
                      "No additional reasoning returned."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(analysis.keywords || []).map((x: string) => (
                    <span key={x} className="badge bg-slate-100 text-slate-600">
                      {x}
                    </span>
                  ))}
                </div>
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                  {analysis.similarCount || 0} similar open issues found in
                  records you are allowed to view. Review before grouping. AI
                  provider: {analysis.provider}. Human review required.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
      {tab === "event" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="card p-5">
            <h3 className="mb-1 text-sm font-semibold">
              Generate event proposal
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Create an event description, objectives, suggested duration and
              venue recommendation.
            </p>
            <input
              className="input"
              value={eventTopic}
              onChange={(e) => setEventTopic(e.target.value)}
              placeholder="e.g. Inter-college AI Innovation Hackathon"
            />
            <input
              className="input mt-3"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input
                className="input"
                type="time"
                value={eventStart}
                onChange={(e) => setEventStart(e.target.value)}
              />
              <input
                className="input"
                type="time"
                value={eventEnd}
                onChange={(e) => setEventEnd(e.target.value)}
              />
            </div>
            <input
              className="input mt-3"
              type="number"
              min="1"
              value={eventCapacity}
              onChange={(e) => setEventCapacity(e.target.value)}
              placeholder="Expected participants"
            />
            <select
              className="input mt-3"
              value={eventCategory}
              onChange={(e) => setEventCategory(e.target.value)}
            >
              <option>Technical</option>
              <option>Cultural</option>
              <option>Sports</option>
              <option>Academic</option>
              <option>Workshop</option>
            </select>
            <button
              className="btn-primary mt-4"
              disabled={
                !eventTopic.trim() ||
                !eventDate ||
                eventEnd <= eventStart ||
                busy
              }
              onClick={() =>
                void run(async () => {
                  const draft = await aiApi.draftEvent({
                    topic: eventTopic,
                    category: eventCategory,
                    eventDate,
                    startTime: eventStart,
                    endTime: eventEnd,
                    capacity: Number(eventCapacity),
                  });
                  const recommended =
                    draft.availableHalls?.find(
                      (h: { name: string }) => h.name === draft.suggestedHall,
                    ) || draft.availableHalls?.[0];
                  setSelectedHallId(recommended?.id || "");
                  return draft;
                }, setEventDraft)
              }
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CalendarPlus className="h-4 w-4" />
              )}{" "}
              Generate proposal
            </button>
          </section>
          <section className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">AI event proposal</h3>
            {!eventDraft ? (
              <p className="py-16 text-center text-sm text-slate-400">
                Your generated proposal will appear here.
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                <h4 className="text-lg font-bold">{eventDraft.title}</h4>
                <p>{eventDraft.description}</p>
                <div>
                  <b>Objectives</b>
                  <ul className="ml-5 list-disc">
                    {(eventDraft.objectives || []).map((x: string) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
                <p>
                  <b>Duration:</b> {eventDraft.suggestedDurationHours} hours
                </p>
                <p>
                  <b>Suggested capacity:</b> {eventDraft.suggestedCapacity}
                </p>
                <p>
                  <b>Suggested hall:</b>{" "}
                  {eventDraft.suggestedHall || "Choose an available hall"}
                </p>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Confirm venue
                  </label>
                  <select
                    className="input"
                    value={selectedHallId}
                    onChange={(e) => setSelectedHallId(e.target.value)}
                  >
                    <option value="">Select available hall</option>
                    {(eventDraft.availableHalls || []).map((hall: { id: string; name: string; location: string; capacity: number }) => (
                      <option key={hall.id} value={hall.id}>
                        {hall.name} · {hall.location} · Capacity {hall.capacity}
                      </option>
                    ))}
                  </select>
                </div>
                <p>
                  <b>Schedule:</b> {eventDraft.suggestedSchedule}
                </p>
                <button
                  className="rounded-lg border px-3 py-2 text-xs font-medium"
                  onClick={() =>
                    void navigator.clipboard?.writeText(
                      [
                        eventDraft.title,
                        eventDraft.description,
                        `Objectives: ${(eventDraft.objectives || []).join("; ")}`,
                        `Date/time: ${eventDate} ${eventStart}-${eventEnd}`,
                        `Suggested hall: ${eventDraft.suggestedHall || "Manual selection"}`,
                      ].join("\n"),
                    )
                  }
                >
                  Copy proposal
                </button>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => void createAiEvent()}
                  >
                    Create event &amp; submit for approval
                  </button>
                  <button
                    className="rounded-lg border px-3 py-2 text-xs font-medium"
                    onClick={downloadEventPoster}
                  >
                    Generate event poster
                  </button>
                </div>
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                  {eventDraft.announcement} The selected venue is rechecked
                  against current bookings and events when submitted. This
                  proposal enters institutional approval; it is not published
                  until approved. Provider: {eventDraft.provider}. Institutional
                  approval is still required.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
      {tab === "insights" && (
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">AI Campus Insights</h3>
              <p className="text-xs text-slate-500">
                Aggregate-only analysis of campus operational data.
              </p>
            </div>
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() => void run(() => aiApi.getInsights(), setInsights)}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BarChart3 className="h-4 w-4" />
              )}{" "}
              Generate insights
            </button>
          </div>
          {!insights ? (
            <p className="py-16 text-center text-sm text-slate-400">
              Generate a management summary from current metrics.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  ["Complaints", insights.metrics.complaints.total],
                  ["Events", insights.metrics.events.total],
                  ["Hall bookings", insights.metrics.hallBookings.total],
                  ["Late arrivals", insights.metrics.latecomers.total],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">{k}</p>
                    <p className="text-2xl font-bold">{v}</p>
                  </div>
                ))}
              </div>
              <div>
                <h4 className="font-semibold">Executive summary</h4>
                <p className="mt-1 text-sm text-slate-700">
                  {insights.insights.executiveSummary}
                </p>
              </div>
              <div>
                <h4 className="font-semibold">Key findings</h4>
                <ul className="ml-5 mt-1 list-disc text-sm">
                  {(insights.insights.keyFindings || []).map((x: string) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="font-semibold">Recommended actions</h4>
                <ul className="ml-5 mt-1 list-disc text-sm">
                  {(insights.insights.recommendedActions || []).map(
                    (x: string) => (
                      <li key={x}>{x}</li>
                    ),
                  )}
                </ul>
              </div>
              <p className="text-xs text-slate-400">
                Scope: {insights.metrics.scope}. Provider: {insights.provider}.
                AI summaries are advisory and based only on the metrics shown.
              </p>
            </div>
          )}
        </section>
      )}
      <p className="mt-4 flex items-center gap-2 text-xs text-slate-400">
        <Sparkles size={14} /> OpenRouter primary · Grok fallback · Short
        prompts · No chat transcript storage
      </p>
    </div>
  );
}
