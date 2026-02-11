using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TaskHive.Api.Data;
using TaskHive.Api.Models;

namespace TaskHive.Api.Controllers;

[ApiController]
[Route("api/tasks")]
[Authorize]
public class TasksController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;

    public TasksController(AppDbContext db, UserManager<ApplicationUser> userManager)
    {
        _db = db;
        _userManager = userManager;
    }

    private async Task<string> CurrentUserId()
    {
        var user = await _userManager.GetUserAsync(User);
        return user!.Id;
    }

    // ✅ DTOs (what frontend sees)
    public record TaskDto(
        Guid Id,
        string Title,
        bool Completed,
        DateOnly? DueDate,
        PriorityLevel Priority,
        TaskContext Context,
        string[] Tags,
        DateTime? ReminderAtUtc,
        DateTime? CompletedAtUtc,
        DateTime CreatedAtUtc,
        DateTime UpdatedAtUtc
    );

    // ✅ Requests (what frontend sends)
    public record TaskCreateRequest(
        string Title,
        DateOnly? DueDate,
        PriorityLevel Priority,
        TaskContext Context,
        string[]? Tags,
        DateTime? ReminderAtUtc
    );

    public record TaskUpdateRequest(
        string Title,
        bool Completed,
        DateOnly? DueDate,
        PriorityLevel Priority,
        TaskContext Context,
        string[]? Tags,
        DateTime? ReminderAtUtc
    );

    // ---- Tags helpers (DB string <-> API string[]) ----
    private static string[] SplitTags(string? tags)
        => string.IsNullOrWhiteSpace(tags)
            ? Array.Empty<string>()
            : tags.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    private static string? JoinTags(string[]? tags)
    {
        if (tags is null || tags.Length == 0) return null;

        var cleaned = tags
            .Select(t => (t ?? "").Trim())
            .Where(t => t.Length > 0)
            .Select(t => t.ToLowerInvariant())  // ✅ FIXES the ToLower issue
            .Distinct()
            .ToArray();

        return cleaned.Length == 0 ? null : string.Join(",", cleaned);
    }

    private static TaskDto ToDto(TaskItem t) =>
        new(
            t.Id,
            t.Title,
            t.Completed,
            t.DueDate,
            t.Priority,
            t.Context,
            SplitTags(t.Tags),
            t.ReminderAtUtc,
            t.CompletedAtUtc,
            t.CreatedAtUtc,
            t.UpdatedAtUtc
        );

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var userId = await CurrentUserId();

        var tasks = await _db.Tasks
            .AsNoTracking()
            .Where(t => t.UserId == userId)
            .OrderBy(t => t.Completed)
            .ThenBy(t => t.DueDate)
            .ToListAsync();

        return Ok(tasks.Select(ToDto));
    }

    [HttpPost]
    public async Task<IActionResult> Create(TaskCreateRequest req)
    {
        var userId = await CurrentUserId();

        var task = new TaskItem
        {
            UserId = userId,
            Title = req.Title.Trim(),
            DueDate = req.DueDate,
            Priority = req.Priority,
            Context = req.Context,
            Tags = JoinTags(req.Tags),
            ReminderAtUtc = req.ReminderAtUtc,
            Completed = false,
            CompletedAtUtc = null,
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        };

        _db.Tasks.Add(task);
        await _db.SaveChangesAsync();

        return Ok(ToDto(task));
    }

    [HttpPatch("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, TaskUpdateRequest req)
    {
        var userId = await CurrentUserId();

        var task = await _db.Tasks.FirstOrDefaultAsync(t => t.Id == id && t.UserId == userId);
        if (task is null) return NotFound();

        task.Title = req.Title.Trim();
        task.DueDate = req.DueDate;
        task.Priority = req.Priority;
        task.Context = req.Context;
        task.Tags = JoinTags(req.Tags);
        task.ReminderAtUtc = req.ReminderAtUtc;

        // ✅ analytics: set CompletedAtUtc automatically
        if (!task.Completed && req.Completed)
            task.CompletedAtUtc = DateTime.UtcNow;

        if (task.Completed && !req.Completed)
            task.CompletedAtUtc = null;

        task.Completed = req.Completed;
        task.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(ToDto(task));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var userId = await CurrentUserId();

        var task = await _db.Tasks.FirstOrDefaultAsync(t => t.Id == id && t.UserId == userId);
        if (task is null) return NotFound();

        _db.Tasks.Remove(task);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}