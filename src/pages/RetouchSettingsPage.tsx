import { useEffect, useState, type FormEvent } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { apiRequest } from "@/lib/api"

type RetouchSettings = {
  enabled: boolean
  pricePerImageMinor: number | null
  currency: "NGN"
  version: number
  updatedAt?: string
}

export function RetouchSettingsPage() {
  const [settings, setSettings] = useState<RetouchSettings | null>(null)
  const [price, setPrice] = useState("")
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  async function loadSettings() {
    const result = await apiRequest<{ settings: RetouchSettings }>("admin/retouch/settings")
    setSettings(result.settings)
    setPrice(result.settings.pricePerImageMinor === null ? "" : String(result.settings.pricePerImageMinor / 100))
    setEnabled(result.settings.enabled)
  }

  useEffect(() => {
    void loadSettings().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Settings could not be loaded."))
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setNotice("")
    const majorPrice = Number(price)
    if (!Number.isFinite(majorPrice) || majorPrice <= 0 || !Number.isSafeInteger(majorPrice * 100)) {
      setError("Enter a valid NGN price with at most two decimal places.")
      setBusy(false)
      return
    }
    try {
      await apiRequest("admin/retouch/settings", {
        method: "PATCH",
        body: JSON.stringify({ enabled, pricePerImageMinor: majorPrice * 100 }),
      })
      setNotice("Retouch settings saved. Existing orders keep their quoted price.")
      await loadSettings()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Retouch settings could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-sm text-muted-foreground">Pricing and availability for photo retouching orders</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em]">Retouch</h1>
      </header>
      {notice ? <p role="status" className="rounded-xl bg-[#e8eee7] px-4 py-3 text-sm text-[#456b50]">{notice}</p> : null}
      {error ? <p role="alert" className="rounded-xl bg-[#f5e5e2] px-4 py-3 text-sm text-[#963f34]">{error}</p> : null}
      {!settings && !error ? <p role="status" className="text-sm text-muted-foreground">Loading Retouch settings…</p> : null}
      <Card className="max-w-2xl gap-0 rounded-2xl shadow-none">
        <CardHeader className="px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold">Order settings</CardTitle>
            {settings ? <Badge variant={settings.enabled ? "secondary" : "outline"}>{settings.enabled ? "Accepting orders" : "Paused"}</Badge> : null}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">Customers pay this amount for each unedited photo. One edited reference photo is not billable.</p>
        </CardHeader>
        <CardContent className="border-t border-border/60 px-5 pt-5 pb-5 sm:px-6">
          <form className="flex flex-col gap-5" onSubmit={(event) => void save(event)}>
            <label className="flex max-w-sm flex-col gap-2 text-xs font-medium">
              Price per unedited image (NGN)
              <Input required type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="1500.00" />
              <span className="font-normal text-muted-foreground">The order total is the price multiplied by the number of source photos (1–4). Failed images are refunded at this per-image amount.</span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-border p-4 text-sm">
              <input className="mt-0.5 size-4 accent-[#274d45]" type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
              <span><span className="block font-medium">Accept new orders</span><span className="mt-1 block text-xs text-muted-foreground">Pausing prevents new submissions. Paid and queued orders continue processing.</span></span>
            </label>
            <div>
              <Button disabled={busy || !settings} type="submit" size="sm">{busy ? "Saving…" : "Save settings"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
