import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";

export function CreationSettingsPage() {
  const [closed, setClosed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    void apiRequest<{ closed: boolean }>("admin/creation-settings")
      .then((result) => setClosed(result.closed))
      .catch((reason: unknown) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Settings could not be loaded.",
        ),
      )
      .finally(() => setLoaded(true));
  }, []);
  async function toggle() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ closed: boolean }>(
        "admin/creation-settings",
        { method: "PATCH", body: JSON.stringify({ closed: !closed }) },
      );
      setClosed(result.closed);
      setNotice(
        result.closed
          ? "Creation is now paused for customers."
          : "Creation is open for customers.",
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Creation settings could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-sm text-muted-foreground">
          Availability for templates, designs, and retouching
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em]">
          Settings
        </h1>
      </header>
      {notice && (
        <p
          role="status"
          className="rounded-xl bg-[#e8eee7] px-4 py-3 text-sm text-[#456b50]"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-[#f5e5e2] px-4 py-3 text-sm text-[#963f34]"
        >
          {error}
        </p>
      )}
      <Card className="max-w-2xl gap-0 rounded-2xl shadow-none">
        <CardHeader className="px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold">
              Creation availability
            </CardTitle>
            {loaded && (
              <Badge variant={closed ? "outline" : "secondary"}>
                {closed ? "Temporarily down" : "Open"}
              </Badge>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pause customer creation with a full screen message and WhatsApp
            contact button. Already submitted generations and retouch orders
            continue processing.
          </p>
        </CardHeader>
        <CardContent className="border-t border-border/60 px-5 pt-5 pb-5 sm:px-6">
          <Button disabled={!loaded || busy} onClick={() => void toggle()}>
            {busy ? "Saving…" : closed ? "Open creation" : "Pause creation"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
