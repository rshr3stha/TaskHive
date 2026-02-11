export type PriorityLevel = "Low" | "Medium" | "High";
export type TaskContext = "School" | "Personal" | "Both";

export type TaskItem = {
    id: string;
    userId: string;
    title: string;
    completed: boolean;
    dueDate: string | null;
    priority: PriorityLevel;
    context: TaskContext;
    tags: string[];
    reminderAtUtc: string | null;
    createdAtUtc: string;
    updatedAtUtc: string;
    completedAtUtc: string | null;
};
