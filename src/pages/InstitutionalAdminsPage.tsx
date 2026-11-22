import { useState, type FormEvent } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useRequest } from "@/hooks/useRequest"
import { apiRequest } from "@/lib/api"

type UsersResponse = { users: { id: string; name: string; email: string; status: string }[] }
type InstitutionsResponse = { institutions: { id: string; name: string; acronym: string; active: boolean }[] }
type InstitutionalAdminsResponse = {
  institutionalAdmins: {
    id: string
    name: string
    email: string
    status: string
    institution: { name: string; acronym: string } | null
  }[]
}

export function InstitutionalAdminsPage() {
  const [search, setSearch] = useState("")
  const [selectedUserId, setSelectedUserId] = useState("")
  const [selectedInstitutionId, setSelectedInstitutionId] = useState("")
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const users = useRequest<UsersResponse>(`admin/users?limit=50&q=${encodeURIComponent(search.trim())}`, { users: [] })
  const institutions = useRequest<InstitutionsResponse>("admin/institutions", { institutions: [] })
  const admins = useRequest<InstitutionalAdminsResponse>("admin/institutional-admins", { institutionalAdmins: [] })
  const eligibleInstitutions = institutions.data.institutions.filter((institution) => institution.active)

  async function appoint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedUserId || !selectedInstitutionId) return
    setBusy(true)
    setNotice("")
    setError("")
    try {
      await apiRequest(`admin/users/${selectedUserId}/institutional-admin`, {
        method: "POST",
        body: JSON.stringify({ institutionId: selectedInstitutionId }),
      })
      setNotice("Institutional admin appointed.")
      setSelectedUserId("")
      await Promise.all([admins.refetch(), users.refetch()])
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Appointment failed.")
    } finally {
      setBusy(false)
    }
  }

  async function revoke(user: InstitutionalAdminsResponse["institutionalAdmins"][number]) {
    if (!window.confirm(`Revoke institutional admin access for ${user.name}? Their account will remain a customer of ${user.institution?.name ?? "their institution"}.`)) return
    setBusy(true)
    setNotice("")
    setError("")
    try {
      await apiRequest(`admin/users/${user.id}/institutional-admin`, { method: "DELETE" })
      setNotice(`${user.name} is now a customer account.`)
      await admins.refetch()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Access could not be revoked.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-[-0.045em]">Institution admins</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Appoint an active customer to oversee one institution’s overview. To change their institution, revoke access and appoint them again.
        </p>
      </header>
      {notice ? <p role="status" className="rounded-xl bg-[#e8eee7] px-4 py-3 text-sm text-[#456b50]">{notice}</p> : null}
      {error || users.error || institutions.error || admins.error ? (
        <p role="alert" className="rounded-xl bg-[#f5e5e2] px-4 py-3 text-sm text-[#963f34]">{error || users.error || institutions.error || admins.error}</p>
      ) : null}
      <Card className="gap-0 rounded-2xl shadow-none">
        <CardHeader className="px-5 pt-5 pb-2">
          <CardTitle className="text-base">Appoint an institutional admin</CardTitle>
          <p className="text-sm text-muted-foreground">The role and institution assignment are saved together.</p>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          <form onSubmit={(event) => void appoint(event)} className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium" htmlFor="institution-admin-search">Find an active customer</label>
              <Input id="institution-admin-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email" />
              <Select value={selectedUserId} onValueChange={(value) => setSelectedUserId(value ?? "")}>
                <SelectTrigger aria-label="Choose customer" className="w-full"><SelectValue placeholder="Choose a customer" /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {users.data.users.filter((user) => user.status === "active").map((user) => (
                      <SelectItem key={user.id} value={user.id}>{user.name} · {user.email}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium">Institution scope</label>
              <Select value={selectedInstitutionId} onValueChange={(value) => setSelectedInstitutionId(value ?? "")}>
                <SelectTrigger aria-label="Choose institution" className="w-full"><SelectValue placeholder="Choose an active institution" /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {eligibleInstitutions.map((institution) => (
                      <SelectItem key={institution.id} value={institution.id}>{institution.name} ({institution.acronym})</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <Button disabled={busy || !selectedUserId || !selectedInstitutionId} type="submit">{busy ? "Saving…" : "Appoint admin"}</Button>
          </form>
        </CardContent>
      </Card>
      <section className="flex flex-col gap-3" aria-labelledby="institutional-admin-list-title">
        <div className="flex items-center justify-between">
          <h2 id="institutional-admin-list-title" className="text-lg font-semibold tracking-[-0.03em]">Current appointments</h2>
          <Badge variant="outline">{admins.data.institutionalAdmins.length}</Badge>
        </div>
        {admins.data.institutionalAdmins.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">No institutional admins have been appointed.</p>
        ) : admins.data.institutionalAdmins.map((admin) => (
          <Card className="rounded-2xl shadow-none" key={admin.id}>
            <CardContent className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">{admin.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{admin.email}</p>
                <p className="mt-2 text-xs">{admin.institution?.name ?? "Institution unavailable"} {admin.institution?.acronym ? `(${admin.institution.acronym})` : ""}</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={admin.status === "active" ? "secondary" : "outline"}>{admin.status}</Badge>
                <Button disabled={busy} onClick={() => void revoke(admin)} size="sm" variant="outline">Revoke access</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  )
}
