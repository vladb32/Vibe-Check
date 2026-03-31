import React, { useCallback, useEffect, useRef, useState } from "react";

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const GEMINI_MODEL = "gemini-1.5-pro";

const emptyResult = {
  score: null,
  advice: "",
  label: ""
};

function App() {
  const [isRecording, setIsRecording] = useState(false);
  const [mediaSupported, setMediaSupported] = useState(false);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [textInput, setTextInput] = useState("");
  const [result, setResult] = useState(emptyResult);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [showPricing, setShowPricing] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  useEffect(() => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      setMediaSupported(true);
    }
  }, []);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file (screenshot).");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setUploadPreview(e.target.result);
      setError("");
    };
    reader.readAsDataURL(file);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorder.start();
      mediaRecorderRef.current = mediaRecorder;
      setIsRecording(true);
    } catch (err) {
      console.error(err);
      setError("Microphone access denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (!mediaRecorderRef.current) return;
    mediaRecorderRef.current.stop();
    setIsRecording(false);
  };

  const analyze = useCallback(async () => {
    if (!GEMINI_API_KEY) {
      setError("Missing Gemini API key. Add VITE_GEMINI_API_KEY to your environment.");
      return;
    }

    setIsAnalyzing(true);
    setError("");

    try {
      const audioBlob =
        audioChunksRef.current.length > 0
          ? new Blob(audioChunksRef.current, { type: "audio/webm" })
          : null;

      const parts = [];

      if (textInput.trim()) {
        parts.push({
          text:
            "Analyze the emotional tone and any hidden intentions in this message. Respond with JSON only: " +
            '{"score": number between 0 and 100, "label": short label, "advice": short one-paragraph advice}. ' +
            "Message: " +
            textInput.trim()
        });
      }

      if (uploadPreview) {
        parts.push({
          text:
            "There is also a screenshot attached (not sent to the model here). Consider that there may be visual context increasing emotional intensity."
        });
      }

      if (audioBlob) {
        const arrayBuffer = await audioBlob.arrayBuffer();
        const base64Audio = btoa(
          String.fromCharCode(...new Uint8Array(arrayBuffer))
        );
        parts.push({
          inline_data: {
            mime_type: "audio/webm",
            data: base64Audio
          }
        });
      }

      if (parts.length === 0) {
        setError("Add some text or record audio before analyzing.");
        setIsAnalyzing(false);
        return;
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts
              }
            ]
          })
        }
      );

      if (!response.ok) {
        throw new Error("Gemini API error");
      }

      const data = await response.json();
      const text =
        data?.candidates?.[0]?.content?.parts?.[0]?.text ??
        JSON.stringify(data);

      let parsed = null;
      try {
        const match = text.match(/\{[\s\S]*\}/);
        parsed = JSON.parse(match ? match[0] : text);
      } catch (e) {
        console.warn("Failed to parse JSON response, falling back to defaults.");
      }

      const score = Math.max(
        0,
        Math.min(100, Number(parsed?.score ?? 50))
      );

      setResult({
        score,
        advice:
          parsed?.advice ||
          "Stay grounded, ask clarifying questions, and respond from a calm, honest place.",
        label: parsed?.label || "Mixed"
      });
    } catch (err) {
      console.error(err);
      setError("Unable to analyze right now. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  }, [textInput, uploadPreview]);

  const handleAnalyzeClick = () => {
    analyze();
  };

  const vibeColor =
    result.score == null
      ? "from-slate-800 to-slate-900"
      : result.score < 40
      ? "from-rose-500/80 to-red-600/80"
      : result.score < 70
      ? "from-amber-400/80 to-orange-500/80"
      : "from-emerald-400/80 to-teal-500/80";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 text-slate-100 flex justify-center px-4 py-6 sm:py-10">
      <div className="w-full max-w-xl space-y-6 sm:space-y-8">
        <header className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">
              Emotional Intelligence Toolkit
            </p>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
              Vibe Check
            </h1>
          </div>
          <button
            type="button"
            className="btn-ghost whitespace-nowrap"
            onClick={() => setShowPricing(true)}
          >
            $0.99 / month
          </button>
        </header>

        <main className="space-y-6 sm:space-y-7">
          <section className="glass-panel p-4 sm:p-5 space-y-4 sm:space-y-5">
            <div className="flex flex-col gap-3">
              <label className="text-xs font-medium text-slate-300 uppercase tracking-[0.18em]">
                Screenshot Upload
              </label>
              <label className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/40 px-4 py-6 text-center transition hover:border-slate-500/90 hover:bg-slate-900/70">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="space-y-2">
                  <p className="text-xs text-slate-300">
                    Drop in a screenshot or tap to browse
                  </p>
                  <p className="text-[11px] text-slate-500">
                    We&apos;ll use it as extra context only.
                  </p>
                </div>
              </label>

              {uploadPreview && (
                <div className="mt-2 overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/60">
                  <img
                    src={uploadPreview}
                    alt="Uploaded preview"
                    className="h-44 w-full object-cover"
                  />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <label className="text-xs font-medium text-slate-300 uppercase tracking-[0.18em]">
                  Text + Audio
                </label>
                {mediaSupported && (
                  <button
                    type="button"
                    className={`btn-ghost text-[11px] ${
                      isRecording
                        ? "border-rose-500/80 bg-rose-500/10 text-rose-300"
                        : ""
                    }`}
                    onClick={isRecording ? stopRecording : startRecording}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isRecording
                          ? "bg-rose-400 shadow-[0_0_0_4px_rgba(248,113,113,0.35)] animate-pulse"
                          : "bg-slate-400"
                      }`}
                    />
                    {isRecording ? "Recording..." : "Record"}
                  </button>
                )}
              </div>

              <div className="relative">
                <textarea
                  rows={4}
                  placeholder="Paste the message, email, or chat here. We’ll read between the lines for you."
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  className="w-full resize-none rounded-2xl border border-slate-700/80 bg-slate-900/60 px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                />
                <div className="pointer-events-none absolute inset-x-3.5 bottom-2 flex justify-end">
                  <span className="rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] text-slate-500">
                    Gemini-powered analysis
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-500">
                We never add watermarks or visible branding.
              </p>
              <button
                type="button"
                className="btn-primary w-full sm:w-auto"
                onClick={handleAnalyzeClick}
                disabled={isAnalyzing}
              >
                {isAnalyzing ? "Analyzing..." : "Run Vibe Check"}
              </button>
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-400">{error}</p>
            )}
          </section>

          <section className="space-y-4 sm:space-y-5">
            <div className="glass-panel p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
                    Vibe Meter
                  </p>
                  <p className="text-xs text-slate-400">
                    0% = emotionally flat, 100% = highly charged
                  </p>
                </div>
                {result.score != null && (
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">
                      {result.label}
                    </p>
                    <p className="text-xl font-semibold text-slate-50">
                      {result.score.toFixed(0)}%
                    </p>
                  </div>
                )}
              </div>

              <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-800/80">
                <div
                  className={`absolute left-0 top-0 h-full bg-gradient-to-r ${vibeColor} transition-all duration-500`}
                  style={{
                    width:
                      result.score != null
                        ? `${Math.max(5, result.score)}%`
                        : "0%"
                  }}
                />
              </div>
            </div>

            <div className="glass-panel p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">
                  Advice
                </p>
                <span className="rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] text-slate-400">
                  For guidance only
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-200">
                {result.advice || "Run a vibe check to see tailored advice."}
              </p>
            </div>
          </section>
        </main>

        {showPricing && (
          <PricingModal onClose={() => setShowPricing(false)} />
        )}
      </div>
    </div>
  );
}

function PricingModal({ onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 px-4 pb-5 pt-20 sm:items-center">
      <div className="glass-panel w-full max-w-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
              Simple pricing
            </p>
            <h2 className="text-lg font-semibold text-slate-50">
              $0.99 / month
            </h2>
            <p className="text-xs text-slate-400">
              Unlimited vibe checks, early access to new emotional intelligence
              tools, and priority analysis speed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost px-2 py-1 text-[11px]"
          >
            Close
          </button>
        </div>

        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/70 px-3.5 py-3 space-y-2">
          <ul className="space-y-1.5 text-xs text-slate-200">
            <li>– Cancel anytime, no lock-in.</li>
            <li>– No logos, watermarks, or forced sharing.</li>
            <li>– Built for mobile-first, private use.</li>
          </ul>
        </div>

        <button
          type="button"
          className="btn-primary w-full"
          onClick={() => {
            alert(
              "Subscription flow not wired up yet. Connect this button to your billing provider (Stripe, etc.)."
            );
          }}
        >
          Start for $0.99 / month
        </button>
      </div>
    </div>
  );
}

export default App;

