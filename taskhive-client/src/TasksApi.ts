import { api } from "./api";
import type { TaskItem, PriorityLevel, TaskContext } from "./types";

export function getTasks(tag?: string) {
    const q = tag ? `?tag=${encodeURIComponent(tag)}` : "";
    return api<TaskItem[]>(`/api/tasks${q}`);
}

export function createTask(payload: {
    title: string;
    dueDate: string | null;
    priority: PriorityLevel;
    context: TaskContext;
    tags?: string[];          // if you added tags
    reminderAtUtc?: string | null; // if you added reminders
}) {
    return api<TaskItem>("/api/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function updateTask(
    id: string,
    payload: {
        title: string;
        completed: boolean;
        dueDate: string | null;
        priority: PriorityLevel;
        context: TaskContext;
        tags?: string[];
        reminderAtUtc?: string | null;
    }
) {
    return api<TaskItem>(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
    });
}

export function deleteTask(id: string) {
    return api<void>(`/api/tasks/${id}`, { method: "DELETE" });
}
