import { SetupForm } from "./SetupForm";

export default function SetupPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-5xl font-light tracking-tight sm:text-6xl">Define run</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          Describe the experiment, declare what can be varied, and say what better means. The
          model designs the first batch from that — and if you already have results, paste them
          and it will start from what you know.
        </p>
      </div>
      <SetupForm />
    </div>
  );
}
