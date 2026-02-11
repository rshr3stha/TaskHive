using System.ComponentModel.DataAnnotations;

namespace TaskHive.Api.Models;

public class TaskItem
{
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required]
    public string Title { get; set; } = string.Empty;

    public bool Completed { get; set; }

    public DateOnly? DueDate { get; set; }

    public PriorityLevel Priority { get; set; } = PriorityLevel.Medium;

    public TaskContext Context { get; set; } = TaskContext.Both;

    // 🔔 Reminder feature
    public DateTime? ReminderAtUtc { get; set; }

    // 📈 Analytics (when completed)
    public DateTime? CompletedAtUtc { get; set; }

    // 🏷 Tags (comma separated for now)
    public string? Tags { get; set; }

    // Relations
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser? User { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public enum PriorityLevel
{
    Low,
    Medium,
    High
}

public enum TaskContext
{
    School,
    Personal,
    Both
}