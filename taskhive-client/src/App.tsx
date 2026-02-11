import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { getTasks, createTask, updateTask, deleteTask } from "./TasksApi"; import type { TaskItem, PriorityLevel, TaskContext } from "./types";

type DashboardResponse = {
    overdue: any[];
    dueToday: any[];
    dueSoon: any[];
    nextActions: any[];
    counts: { total: number; active: number; completed: number };
};

function ymd(d: Date) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function parseTags(text: string) {
    return text
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 20);
}

function toDatetimeLocalValue(isoUtc: string | null) {
    if (!isoUtc) return "";
    const d = new Date(isoUtc);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalToUtcIso(local: string) {
    if (!local) return null;
    const d = new Date(local); // interpreted as local time
    return d.toISOString();
}

export default function App() {
    // Tabs
    const [tab, setTab] = useState<"Tasks" | "Calendar" | "Analytics">("Tasks");

    // Auth
    const [email, setEmail] = useState("ram@gmail.com");
    const [password, setPassword] = useState("Password123!");
    const [error, setError] = useState("");

    // Data
    const [dash, setDash] = useState<DashboardResponse | null>(null);
    const [tasks, setTasks] = useState<TaskItem[]>([]);
    const [loading, setLoading] = useState(false);

    // Analytics
    const [analyticsDays, setAnalyticsDays] = useState(14);
    const [analytics, setAnalytics] = useState<null | {
        days: number;
        totals: { total: number; active: number; completed: number };
        completedPerDay: { day: string; completed: number }[];
    }>(null);

    // Reminders
    const [dueReminders, setDueReminders] = useState<
        { id: string; title: string; reminderAtUtc: string; dueDate: string | null; priority: PriorityLevel; tags: string[] }[]
    >([]);

    // Create form
    const [title, setTitle] = useState("");
    const [hasDueDate, setHasDueDate] = useState(true);
    const [dueDate, setDueDate] = useState<string>(ymd(new Date()));
    const [priority, setPriority] = useState<PriorityLevel>("Medium");
    const [context, setContext] = useState<TaskContext>("Both");
    const [tagsText, setTagsText] = useState("");
    const [reminderLocal, setReminderLocal] = useState(""); // datetime-local
    const [autoPriority, setAutoPriority] = useState(true);

    // Filters
    const [filterContext, setFilterContext] = useState<TaskContext | "All">("All");
    const [showCompleted, setShowCompleted] = useState(false);
    const [tagFilter, setTagFilter] = useState("");

    async function register() {
        setError("");
        await api("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password }) });
    }
    async function login() {
        setError("");
        await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    }

    async function loadAll() {
        setLoading(true);
        setError("");
        try {
            const [d, t, due] = await Promise.all([
                api<DashboardResponse>("/api/tasks/dashboard"),
                getTasks(tagFilter.trim() || undefined),
                getDueReminders(),
            ]);
            setDash(d);
            setTasks(t);
            setDueReminders(due);
        } catch (e: any) {
            setDash(null);
            setTasks([]);
            setDueReminders([]);
            setError(e?.message ?? String(e));
        } finally {
            setLoading(false);
        }
    }

    async function loadAnalytics() {
        setLoading(true);
        setError("");
        try {
            const a = await getAnalytics(analyticsDays);
            setAnalytics(a);
        } catch (e: any) {
            setAnalytics(null);
            setError(e?.message ?? String(e));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const filteredTasks = useMemo(() => {
        let list = tasks.slice();

        if (!showCompleted) list = list.filter((t) => !t.completed);
        if (filterContext !== "All") list = list.filter((t) => t.context === filterContext);

        const prioScore = (p: PriorityLevel) => (p === "High" ? 3 : p === "Medium" ? 2 : 1);

        list.sort((a, b) => {
            if (a.completed !== b.completed) return a.completed ? 1 : -1;

            const ad = a.dueDate ?? "9999-12-31";
            const bd = b.dueDate ?? "9999-12-31";
            if (ad !== bd) return ad < bd ? -1 : 1;

            return prioScore(b.priority) - prioScore(a.priority);
        });

        return list;
    }, [tasks, filterContext, showCompleted]);

    async function onCreateTask() {
        if (!title.trim()) {
            setError("Title is required.");
            return;
        }
        setError("");
        setLoading(true);
        try {
            await createTask({
                title: title.trim(),
                dueDate: hasDueDate ? dueDate : null,
                priority,
                context,
                tags: parseTags(tagsText),
                reminderAtUtc: reminderLocal ? fromDatetimeLocalToUtcIso(reminderLocal) : null,
                autoPriority,
            });

            setTitle("");
            setHasDueDate(true);
            setDueDate(ymd(new Date()));
            setPriority("Medium");
            setContext("Both");
            setTagsText("");
            setReminderLocal("");
            setAutoPriority(true);

            await loadAll();
        } catch (e: any) {
            setError(e?.message ?? String(e));
        } finally {
            setLoading(false);
        }
    }

    async function saveTask(t: TaskItem, patch: Partial<TaskItem> & { autoPriority?: boolean }) {
        setError("");
        setLoading(true);
        try {
            await updateTask(t.id, {
                title: patch.title ?? t.title,
                completed: patch.completed ?? t.completed,
                dueDate: patch.dueDate ?? t.dueDate,
                priority: patch.priority ?? t.priority,
                context: patch.context ?? t.context,
                tags: patch.tags ?? t.tags,
                reminderAtUtc: patch.reminderAtUtc ?? t.reminderAtUtc,
                autoPriority: patch.autoPriority ?? true,
            });
            await loadAll();
        } catch (e: any) {
            setError(e?.message ?? String(e));
        } finally {
            setLoading(false);
        }
    }

    async function onDelete(t: TaskItem) {
        setError("");
        setLoading(true);
        try {
            await deleteTask(t.id);
            await loadAll();
        } catch (e: any) {
            setError(e?.message ?? String(e));
        } finally {
            setLoading(false);
        }
    }

    // Calendar view data (month grid)
    const calendar = useMemo(() => {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

        const startDay = monthStart.getDay(); // 0 Sun
        const totalDays = monthEnd.getDate();

        const cells: { date: string | null; tasks: TaskItem[] }[] = [];

        for (let i = 0; i < startDay; i++) cells.push({ date: null, tasks: [] });
        for (let day = 1; day <= totalDays; day++) {
            const date = ymd(new Date(now.getFullYear(), now.getMonth(), day));
            const dayTasks = tasks.filter((t) => t.dueDate === date && !t.completed);
            cells.push({ date, tasks: dayTasks });
        }

        return {
            title: `${now.toLocaleString(undefined, { month: "long" })} ${now.getFullYear()}`,
            cells,
        };
    }, [tasks]);

    return (
        <div style={{ maxWidth: 1100, margin: "28px auto", fontFamily: "system-ui", padding: 16 }}>
            <header style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
                <div>
                    <h1 style={{ margin: 0 }}>TaskHive</h1>
                    <p style={{ margin: "6px 0 0", color: "#555" }}>
                        Tasks • Calendar • Analytics • Tags • Reminders • Smart Priority
                    </p>
                </div>
                <button onClick={loadAll} disabled={loading} style={{ padding: "10px 12px" }}>
                    {loading ? "Loading..." : "Refresh"}
                </button>
            </header>

            {/* Tabs */}
            <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                {(["Tasks", "Calendar", "Analytics"] as const).map((t) => (
                    <button
                        key={t}
                        onClick={() => setTab(t)}
                        style={{
                            padding: "10px 12px",
                            borderRadius: 999,
                            border: "1px solid #ddd",
                            background: tab === t ? "#222" : "white",
                            color: tab === t ? "white" : "#222",
                        }}
                    >
                        {t}
                    </button>
                ))}
            </div>

            {/* Auth */}
            <section
                style={{
                    marginTop: 14,
                    padding: 14,
                    border: "1px solid #ddd",
                    borderRadius: 12,
                    display: "flex",
                    gap: 10,
                    flexWrap: "wrap",
                    alignItems: "center",
                }}
            >
                <strong style={{ marginRight: 6 }}>Auth</strong>
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email" style={{ padding: 10, minWidth: 220 }} />
                <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password" type="password" style={{ padding: 10, minWidth: 220 }} />

                <button onClick={() => register().then(loadAll).catch((e) => setError(String(e)))} disabled={loading} style={{ padding: "10px 12px" }}>
                    Register
                </button>
                <button onClick={() => login().then(loadAll).catch((e) => setError(String(e)))} disabled={loading} style={{ padding: "10px 12px" }}>
                    Login
                </button>

                <span style={{ color: "#666" }}>(If you already registered in Swagger, just Login)</span>
            </section>

            {error && (
                <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: "#ffe9e9", color: "#7a0000" }}>
                    <strong>Error:</strong> {error}
                </div>
            )}

            {/* Reminders */}
            <section style={{ marginTop: 14, padding: 14, border: "1px solid #ddd", borderRadius: 12 }}>
                <h2 style={{ marginTop: 0 }}>Reminders Due</h2>
                {dueReminders.length === 0 ? (
                    <p style={{ margin: 0, color: "#666" }}>No reminders due right now.</p>
                ) : (
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                        {dueReminders.map((r) => (
                            <li key={r.id}>
                                <strong>{r.title}</strong>{" "}
                                <span style={{ color: "#666" }}>
                                    — reminder {new Date(r.reminderAtUtc).toLocaleString()} — {r.priority}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* DASHBOARD (still shows on all tabs) */}
            <section style={{ marginTop: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <div style={{ padding: 14, border: "1px solid #ddd", borderRadius: 12 }}>
                    <h2 style={{ marginTop: 0 }}>Dashboard</h2>
                    {!dash ? (
                        <p style={{ margin: 0, color: "#666" }}>Login → Refresh to load dashboard.</p>
                    ) : (
                        <>
                            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                                <div><strong>Total:</strong> {dash.counts.total}</div>
                                <div><strong>Active:</strong> {dash.counts.active}</div>
                                <div><strong>Completed:</strong> {dash.counts.completed}</div>
                            </div>

                            <div style={{ marginTop: 10, color: "#555" }}>
                                <div>Overdue: <strong>{dash.overdue.length}</strong></div>
                                <div>Due Today: <strong>{dash.dueToday.length}</strong></div>
                                <div>Due Soon: <strong>{dash.dueSoon.length}</strong></div>
                            </div>
                        </>
                    )}
                </div>

                <div style={{ padding: 14, border: "1px solid #ddd", borderRadius: 12 }}>
                    <h2 style={{ marginTop: 0 }}>Tag Filter</h2>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                        <input
                            value={tagFilter}
                            onChange={(e) => setTagFilter(e.target.value)}
                            placeholder="filter by tag (e.g. school)"
                            style={{ padding: 10, minWidth: 240 }}
                        />
                        <button onClick={loadAll} disabled={loading} style={{ padding: "10px 12px" }}>
                            Apply
                        </button>
                        <button
                            onClick={() => { setTagFilter(""); setTimeout(loadAll, 0); }}
                            disabled={loading}
                            style={{ padding: "10px 12px" }}
                        >
                            Clear
                        </button>
                    </div>
                    <p style={{ margin: "10px 0 0", color: "#666" }}>
                        Tip: tags are comma-separated. Example: <code>school, urgent, reading</code>
                    </p>
                </div>
            </section>

            {/* TASKS TAB */}
            {tab === "Tasks" && (
                <>
                    {/* Create task */}
                    <section style={{ marginTop: 14, padding: 14, border: "1px solid #ddd", borderRadius: 12 }}>
                        <h2 style={{ marginTop: 0 }}>Add a task</h2>

                        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 10 }}>
                            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task title" style={{ padding: 10 }} />

                            <select value={priority} onChange={(e) => setPriority(e.target.value as PriorityLevel)} style={{ padding: 10 }}>
                                <option value="Low">Low</option>
                                <option value="Medium">Medium</option>
                                <option value="High">High</option>
                            </select>

                            <select value={context} onChange={(e) => setContext(e.target.value as TaskContext)} style={{ padding: 10 }}>
                                <option value="School">School</option>
                                <option value="Personal">Personal</option>
                                <option value="Both">Both</option>
                            </select>

                            <button onClick={onCreateTask} disabled={loading} style={{ padding: "10px 12px" }}>
                                Add Task
                            </button>
                        </div>

                        <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
                            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                <input type="checkbox" checked={hasDueDate} onChange={(e) => setHasDueDate(e.target.checked)} />
                                Has due date
                            </label>

                            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} disabled={!hasDueDate} style={{ padding: 10 }} />

                            <input
                                value={tagsText}
                                onChange={(e) => setTagsText(e.target.value)}
                                placeholder="tags: school, urgent, reading"
                                style={{ padding: 10, minWidth: 260 }}
                            />

                            <input
                                type="datetime-local"
                                value={reminderLocal}
                                onChange={(e) => setReminderLocal(e.target.value)}
                                style={{ padding: 10 }}
                            />

                            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                <input type="checkbox" checked={autoPriority} onChange={(e) => setAutoPriority(e.target.checked)} />
                                Smart priority auto-adjust
                            </label>
                        </div>
                    </section>

                    {/* Tasks */}
                    <section style={{ marginTop: 14, padding: 14, border: "1px solid #ddd", borderRadius: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                            <h2 style={{ margin: 0 }}>Tasks</h2>

                            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                                <select value={filterContext} onChange={(e) => setFilterContext(e.target.value as any)} style={{ padding: 10 }}>
                                    <option value="All">All contexts</option>
                                    <option value="School">School</option>
                                    <option value="Personal">Personal</option>
                                    <option value="Both">Both</option>
                                </select>

                                <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                    <input type="checkbox" checked={showCompleted} onChange={(e) => setShowCompleted(e.target.checked)} />
                                    Show completed
                                </label>
                            </div>
                        </div>

                        {filteredTasks.length === 0 ? (
                            <p style={{ color: "#666" }}>No tasks yet. Add one above.</p>
                        ) : (
                            <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                                {filteredTasks.map((t) => (
                                    <TaskRow
                                        key={t.id}
                                        t={t}
                                        loading={loading}
                                        onSave={(patch) => saveTask(t, patch)}
                                        onDelete={() => onDelete(t)}
                                    />
                                ))}
                            </div>
                        )}
                    </section>
                </>
            )}

            {/* CALENDAR TAB */}
            {tab === "Calendar" && (
                <section style={{ marginTop: 14, padding: 14, border: "1px solid #ddd", borderRadius: 12 }}>
                    <h2 style={{ marginTop: 0 }}>Calendar — {calendar.title}</h2>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8, color: "#666" }}>
                        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                            <div key={d} style={{ fontWeight: 700, padding: "6px 4px" }}>{d}</div>
                        ))}
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8, marginTop: 6 }}>
                        {calendar.cells.map((c, idx) => (
                            <div key={idx} style={{ border: "1px solid #eee", borderRadius: 10, padding: 10, minHeight: 90 }}>
                                {!c.date ? null : (
                                    <>
                                        <div style={{ fontWeight: 700 }}>{c.date.slice(-2)}</div>
                                        {c.tasks.slice(0, 3).map((t) => (
                                            <div key={t.id} style={{ marginTop: 6, fontSize: 13 }}>
                                                • {t.title} <span style={{ color: "#666" }}>({t.priority})</span>
                                            </div>
                                        ))}
                                        {c.tasks.length > 3 && (
                                            <div style={{ marginTop: 6, fontSize: 12, color: "#666" }}>+{c.tasks.length - 3} more</div>
                                        )}
                                    </>
                                )}
                            </div>
                        ))}
                    </div>

                    <p style={{ marginTop: 10, color: "#666" }}>
                        Calendar shows <strong>active tasks</strong> by their due date.
                    </p>
                </section>
            )}

            {/* ANALYTICS TAB */}
            {tab === "Analytics" && (
                <section style={{ marginTop: 14, padding: 14, border: "1px solid #ddd", borderRadius: 12 }}>
                    <h2 style={{ marginTop: 0 }}>Productivity analytics</h2>

                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                            Days:
                            <select value={analyticsDays} onChange={(e) => setAnalyticsDays(Number(e.target.value))} style={{ padding: 10 }}>
                                <option value={14}>14</option>
                                <option value={30}>30</option>
                                <option value={60}>60</option>
                            </select>
                        </label>

                        <button onClick={loadAnalytics} disabled={loading} style={{ padding: "10px 12px" }}>
                            {loading ? "Loading..." : "Load analytics"}
                        </button>
                    </div>

                    {!analytics ? (
                        <p style={{ marginTop: 10, color: "#666" }}>Click “Load analytics”. (Requires login)</p>
                    ) : (
                        <>
                            <div style={{ marginTop: 10, display: "flex", gap: 14, flexWrap: "wrap" }}>
                                <div><strong>Total:</strong> {analytics.totals.total}</div>
                                <div><strong>Active:</strong> {analytics.totals.active}</div>
                                <div><strong>Completed:</strong> {analytics.totals.completed}</div>
                            </div>

                            <h3 style={{ marginTop: 14 }}>Completed per day</h3>
                            <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                                {analytics.completedPerDay.map((p) => (
                                    <div key={p.day} style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                        <code style={{ width: 110 }}>{p.day}</code>
                                        <div style={{ height: 12, background: "#eee", borderRadius: 999, overflow: "hidden", flex: 1 }}>
                                            <div style={{ width: `${Math.min(100, p.completed * 15)}%`, height: "100%", background: "#222" }} />
                                        </div>
                                        <strong style={{ width: 30, textAlign: "right" }}>{p.completed}</strong>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </section>
            )}

            <footer style={{ marginTop: 16, color: "#777" }}>
                <small>
                    Backend: <code>http://localhost:5288</code> • Frontend: <code>http://localhost:5173</code>
                </small>
            </footer>
        </div>
    );
}

function TaskRow({
    t,
    loading,
    onSave,
    onDelete,
}: {
    t: TaskItem;
    loading: boolean;
    onSave: (patch: Partial<TaskItem> & { autoPriority?: boolean }) => void;
    onDelete: () => void;
}) {
    const [editing, setEditing] = useState(false);
    const [title, setTitle] = useState(t.title);
    const [tagsText, setTagsText] = useState(t.tags.join(", "));
    const [reminderLocal, setReminderLocal] = useState(toDatetimeLocalValue(t.reminderAtUtc));
    const [autoPriority, setAutoPriority] = useState(true);

    useEffect(() => {
        setTitle(t.title);
        setTagsText(t.tags.join(", "));
        setReminderLocal(toDatetimeLocalValue(t.reminderAtUtc));
    }, [t.title, t.tags, t.reminderAtUtc]);

    return (
        <div
            style={{
                border: "1px solid #ddd",
                borderRadius: 12,
                padding: 12,
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                alignItems: "center",
                background: t.completed ? "#fafafa" : "white",
            }}
        >
            <div style={{ minWidth: 0, flex: 1 }}>
                {!editing ? (
                    <>
                        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                            <strong style={{ textDecoration: t.completed ? "line-through" : "none" }}>{t.title}</strong>
                            <span style={{ color: "#666" }}>
                                {t.priority} • {t.context}
                                {t.dueDate ? ` • due ${t.dueDate}` : " • no due date"}
                                {t.reminderAtUtc ? ` • reminder ${new Date(t.reminderAtUtc).toLocaleString()}` : ""}
                            </span>
                        </div>

                        {t.tags.length > 0 && (
                            <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                                {t.tags.map((tag) => (
                                    <span key={tag} style={{ border: "1px solid #eee", borderRadius: 999, padding: "4px 8px", fontSize: 12 }}>
                                        #{tag}
                                    </span>
                                ))}
                            </div>
                        )}
                    </>
                ) : (
                    <>
                        <input value={title} onChange={(e) => setTitle(e.target.value)} style={{ padding: 10, width: "100%", marginBottom: 8 }} />

                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                            <input
                                value={tagsText}
                                onChange={(e) => setTagsText(e.target.value)}
                                placeholder="tags: school, urgent"
                                style={{ padding: 10, minWidth: 240, flex: 1 }}
                            />
                            <input
                                type="datetime-local"
                                value={reminderLocal}
                                onChange={(e) => setReminderLocal(e.target.value)}
                                style={{ padding: 10 }}
                            />
                            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                <input type="checkbox" checked={autoPriority} onChange={(e) => setAutoPriority(e.target.checked)} />
                                Auto priority
                            </label>
                        </div>
                    </>
                )}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                    onClick={() => onSave({ completed: !t.completed, autoPriority: true })}
                    disabled={loading}
                    style={{ padding: "8px 10px" }}
                >
                    {t.completed ? "Mark active" : "Complete"}
                </button>

                {!editing ? (
                    <button onClick={() => setEditing(true)} disabled={loading} style={{ padding: "8px 10px" }}>
                        Edit
                    </button>
                ) : (
                    <>
                        <button
                            onClick={() => {
                                onSave({
                                    title: title.trim() || t.title,
                                    tags: parseTags(tagsText),
                                    reminderAtUtc: reminderLocal ? fromDatetimeLocalToUtcIso(reminderLocal) : null,
                                    autoPriority,
                                });
                                setEditing(false);
                            }}
                            disabled={loading}
                            style={{ padding: "8px 10px" }}
                        >
                            Save
                        </button>
                        <button onClick={() => { setEditing(false); }} disabled={loading} style={{ padding: "8px 10px" }}>
                            Cancel
                        </button>
                    </>
                )}

                <button onClick={onDelete} disabled={loading} style={{ padding: "8px 10px" }}>
                    Delete
                </button>
            </div>
        </div>
    );
}