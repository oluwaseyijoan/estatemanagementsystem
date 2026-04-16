"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Profile } from "@/types/database";

type Tab = "residents" | "guards" | "invite" | "log";

export default function AdminPage() {
  const router = useRouter();
  const supabase = createClient();

  const [tab, setTab] = useState<Tab>("residents");
  const [residents, setResidents] = useState<Profile[]>([]);
  const [guards, setGuards] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<"resident" | "guard">(
    "resident",
  );
  const [inviteUnit, setInviteUnit] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [visitLog, setVisitLog] = useState<any[]>([]);
  const [logLoading, setLogLoading] = useState(false);
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [filterDate, setFilterDate] = useState("");
  const [filterStreet, setFilterStreet] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (tab === "log") loadVisitLog(filterDate, filterStreet);
  }, [tab]);

  async function loadData() {
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push("/login");
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin") {
      router.push("/login");
      return;
    }

    const { data: residentsData } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "resident")
      .order("created_at", { ascending: false });

    const { data: guardsData } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "guard")
      .order("created_at", { ascending: false });

    setResidents(residentsData ?? []);
    setGuards(guardsData ?? []);
    setLoading(false);
  }

  async function loadVisitLog(date?: string, street?: string) {
    setLogLoading(true);

    let query = supabase
      .from("visit_logs")
      .select(
        `
      id,
      checked_in_at,
      checked_out_at,
      visit_requests (
        visitor_name,
        visitor_phone,
        pin_code,
        profiles!visit_requests_resident_id_fkey (
          full_name,
          unit_number
        )
      )
    `,
      )
      .order("checked_in_at", { ascending: false })
      .limit(200);

    // filter by date if set
    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(date);
      end.setHours(23, 59, 59, 999);
      query = query
        .gte("checked_in_at", start.toISOString())
        .lte("checked_in_at", end.toISOString());
    }

    const { data } = await query;

    let logs = (data ?? []) as any[];

    // filter by street client side since it is on a joined table
    if (street) {
      logs = logs.filter((log) =>
        log.visit_requests?.profiles?.unit_number
          ?.toLowerCase()
          .includes(street.toLowerCase()),
      );
    }

    setVisitLog(logs);
    setLogLoading(false);
  }

  async function handleAdminCheckOut(logId: string) {
    setCheckingOut(logId);

    const { error } = await supabase
      .from("visit_logs")
      .update({ checked_out_at: new Date().toISOString() })
      .eq("id", logId);

    if (error) {
      alert("Checkout failed: " + error.message);
      setCheckingOut(null);
      return;
    }

    await loadVisitLog();
    setCheckingOut(null);
  }

  async function handleInvite() {
    setInviteError("");
    setInviteSuccess("");

    if (!inviteEmail.trim()) {
      setInviteError("Please enter an email address");
      return;
    }
    if (!inviteName.trim()) {
      setInviteError("Please enter their full name");
      return;
    }
    if (inviteRole === "resident" && !inviteUnit.trim()) {
      setInviteError("Please enter their street and house number");
      return;
    }

    setInviting(true);

    const response = await fetch("/api/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: inviteEmail,
        full_name: inviteName,
        role: inviteRole,
        unit_number: inviteRole === "resident" ? inviteUnit : null,
      }),
    });

    const result = await response.json();

    if (result.error) {
      setInviteError(result.error);
      setInviting(false);
      return;
    }

    setInviteSuccess(
      `Invite sent to ${inviteEmail}. They will receive a login link to activate their account.`,
    );

    setInviteEmail("");
    setInviteName("");
    setInviteUnit("");
    setInviteRole("resident");
    setInviting(false);

    await loadData();
  }

  async function handleRemove(profileId: string) {
    const confirmed = confirm("Are you sure you want to remove this account?");
    if (!confirmed) return;

    setRemoving(profileId);

    const { error } = await supabase
      .from("profiles")
      .delete()
      .eq("id", profileId);

    if (error) {
      alert("Failed to remove: " + error.message);
      setRemoving(null);
      return;
    }

    setResidents((prev) => prev.filter((r) => r.id !== profileId));
    setGuards((prev) => prev.filter((g) => g.id !== profileId));
    setRemoving(null);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  function getInitials(name: string) {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-gray-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-gray-900">
            Admin dashboard
          </h1>
          <p className="text-xs text-gray-600 mt-0.5">Estate management</p>
        </div>
        <button
          onClick={handleLogout}
          className="text-xs text-gray-600 hover:text-gray-900 cursor-pointer"
        >
          Sign out
        </button>
      </div>

      {/* stats */}
      <div className="max-w-3xl mx-auto px-6 pt-6 grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <p className="text-2xl font-semibold text-gray-900">
            {residents.length}
          </p>
          <p className="text-xs text-gray-600 mt-1">Registered residents</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <p className="text-2xl font-semibold text-gray-900">
            {guards.length}
          </p>
          <p className="text-xs text-gray-600 mt-1">Registered guards</p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-6">
        {/* tabs */}
        <div className="flex gap-1 mb-6 border-b border-gray-200">
          {(["residents", "guards", "invite", "log"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm capitalize border-b-2 -mb-px ${
                tab === t
                  ? "border-gray-900 font-medium text-gray-900"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              {t === "invite" ? "+ Invite" : t === "log" ? "Visit log" : t}
            </button>
          ))}
        </div>

        {/* residents tab */}
        {tab === "residents" && (
          <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
            {residents.length === 0 ? (
              <p className="text-sm text-gray-600 text-center py-10">
                No residents yet. Use the Invite tab to add them.
              </p>
            ) : (
              residents.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between px-5 py-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center text-xs font-medium text-blue-700">
                      {getInitials(r.full_name)}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {r.full_name}
                      </p>
                      <p className="text-xs text-gray-600">{r.unit_number}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemove(r.id)}
                    disabled={removing === r.id}
                    className="text-xs text-red-500 hover:text-red-700 disabled:opacity-40"
                  >
                    {removing === r.id ? "Removing..." : "Remove"}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* guards tab */}
        {tab === "guards" && (
          <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
            {guards.length === 0 ? (
              <p className="text-sm text-gray-600 text-center py-10">
                No guards yet. Use the Invite tab to add them.
              </p>
            ) : (
              guards.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between px-5 py-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center text-xs font-medium text-green-700">
                      {getInitials(g.full_name)}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {g.full_name}
                      </p>
                      <p className="text-xs text-gray-600">Guard</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemove(g.id)}
                    disabled={removing === g.id}
                    className="text-xs text-red-500 hover:text-red-700 disabled:opacity-40"
                  >
                    {removing === g.id ? "Removing..." : "Remove"}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* invite tab */}
        {tab === "invite" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <h2 className="text-sm font-medium text-gray-900 mb-4">
              Invite a new user
            </h2>

            {inviteError && (
              <div className="bg-red-50 border border-red-300 text-red-700 text-xs px-4 py-3 rounded-lg mb-4">
                {inviteError}
              </div>
            )}

            {inviteSuccess && (
              <div className="bg-green-50 border border-green-300 text-green-700 text-xs px-4 py-3 rounded-lg mb-4">
                {inviteSuccess}
              </div>
            )}

            <div className="flex flex-col gap-4">
              <div>
                <label className="text-xs text-gray-600 mb-1 block">
                  They are a
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setInviteRole("resident")}
                    className={`py-2 rounded-lg text-sm border ${
                      inviteRole === "resident"
                        ? "bg-gray-900 text-white border-gray-900"
                        : "border-gray-300 text-gray-700"
                    }`}
                  >
                    Resident
                  </button>
                  <button
                    onClick={() => setInviteRole("guard")}
                    className={`py-2 rounded-lg text-sm border ${
                      inviteRole === "guard"
                        ? "bg-gray-900 text-white border-gray-900"
                        : "border-gray-300 text-gray-700"
                    }`}
                  >
                    Guard
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-600 mb-1 block">
                  Full name
                </label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Mrs. Bello"
                  className="w-full text-gray-900 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-500"
                />
              </div>

              <div>
                <label className="text-xs text-gray-600 mb-1 block">
                  Email address
                </label>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="e.g. bello@gmail.com"
                  className="w-full text-gray-900 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-500"
                />
              </div>

              {inviteRole === "resident" && (
                <div>
                  <label className="text-xs text-gray-600 mb-1 block">
                    Street and house number
                  </label>
                  <input
                    type="text"
                    value={inviteUnit}
                    onChange={(e) => setInviteUnit(e.target.value)}
                    placeholder="e.g. Street 3 House 7"
                    className="w-full text-gray-900 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-500"
                  />
                </div>
              )}

              <button
                onClick={handleInvite}
                disabled={inviting}
                className="bg-gray-900 text-white rounded-lg py-2 text-sm font-medium hover:bg-gray-700 disabled:opacity-50"
              >
                {inviting ? "Sending invite..." : "Send invite"}
              </button>

              <p className="text-xs text-gray-600 text-center">
                They will receive an email with a link to activate their
                account. The link expires after 24 hours.
              </p>
            </div>
          </div>
        )}

        {/* visit log tab */}
        {tab === "log" && (
          <div className="flex flex-col gap-4">
            {/* filter bar */}
            <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="text-xs text-gray-600 mb-1 block font-medium">
                  Filter by date
                </label>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-400 text-gray-900"
                />
              </div>
              <div className="flex-1">
                <label className="text-xs text-gray-600 mb-1 block font-medium">
                  Filter by street
                </label>
                <input
                  type="text"
                  value={filterStreet}
                  onChange={(e) => setFilterStreet(e.target.value)}
                  placeholder="e.g. Street 3"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-400 text-gray-900"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => loadVisitLog(filterDate, filterStreet)}
                  className="bg-gray-900 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-gray-700"
                >
                  Search
                </button>
                <button
                  onClick={() => {
                    setFilterDate("");
                    setFilterStreet("");
                    loadVisitLog();
                  }}
                  className="border border-gray-200 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* results */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              {logLoading ? (
                <p className="text-sm text-gray-600 text-center py-10">
                  Loading...
                </p>
              ) : visitLog.length === 0 ? (
                <p className="text-sm text-gray-600 text-center py-10">
                  No visits found.
                </p>
              ) : (
                visitLog.map((log: any) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between px-5 py-4 border-b border-gray-100 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {log.visit_requests?.visitor_name}
                      </p>
                      <p className="text-xs text-gray-600 mt-0.5">
                        Visiting {log.visit_requests?.profiles?.full_name} ·{" "}
                        {log.visit_requests?.profiles?.unit_number}
                      </p>
                      <p className="text-xs text-gray-600 mt-0.5">
                        In{" "}
                        {new Date(log.checked_in_at).toLocaleString("en-NG", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {log.checked_out_at
                          ? ` · Out ${new Date(
                              log.checked_out_at,
                            ).toLocaleTimeString("en-NG", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}`
                          : " · Still inside"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs px-2 py-1 rounded-full font-medium ${
                          log.checked_out_at
                            ? "bg-gray-100 text-gray-700"
                            : "bg-green-50 text-green-700"
                        }`}
                      >
                        {log.checked_out_at ? "left" : "inside"}
                      </span>
                      {!log.checked_out_at && (
                        <button
                          onClick={() => handleAdminCheckOut(log.id)}
                          disabled={checkingOut === log.id}
                          className="text-xs bg-gray-900 text-white px-3 py-1.5 rounded-lg hover:bg-gray-700 disabled:opacity-40"
                        >
                          {checkingOut === log.id ? "..." : "Check out"}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
