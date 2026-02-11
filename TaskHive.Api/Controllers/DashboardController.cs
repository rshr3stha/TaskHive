using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TaskHive.Api.Data;
using TaskHive.Api.Models;

namespace TaskHive.Api.Controllers;

[ApiController]
[Route("api/tasks/dashboard")]
[Authorize]
public class DashboardController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;

    public DashboardController(AppDbContext db, UserManager<ApplicationUser> userManager)
    {
        _db = db;
        _userManager = userManager;
    }

    private async Task<string> CurrentUserId()
    {
        var user = await _userManager.GetUserAsync(User);
        return user!.Id;
    }

    // What we return to the frontend
    public record TaskCard(
        Guid Id,
        string Title,
        bool Completed,
        DateOnly? DueDate,
        PriorityLevel Priority,
        TaskContext Context,
        int UrgencyScore,
        DateTime CreatedAtUtc,
        DateTime UpdatedAtUtc
    );

    public record Counts(int Total, int Active, int Completed);

    public record DashboardResponse(
        List<TaskCard> Overdue,
        List<TaskCard> DueToday,
        List<TaskCard> DueSoon,
        List<TaskCard> NextActions,
        Counts Counts
    );

    [HttpGet]
    public async Task<IActionResult> GetDashboard()
    {
        var userId = await CurrentUserId();

        // Use UTC date to be consistent with your timestamps
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var soonCutoff = today.AddDays(7);

        var tasks = await _db.Tasks
            .AsNoTracking()
            .Where(t => t.UserId == userId)
            .ToListAsync();

        // Helper: compute score (simple + explainable)
        int Score(TaskItem t)
        {
            var priorityScore = t.Priority switch
            {
                PriorityLevel.High => 3,
                PriorityLevel.Medium => 2,
                _ => 1
            };

            var dateBonus = 0;

            if (!t.Completed && t.DueDate is not null)
            {
                if (t.DueDate.Value < today) dateBonus = 5;          // overdue
                else if (t.DueDate.Value == today) dateBonus = 4;    // today
                else if (t.DueDate.Value == today.AddDays(1)) dateBonus = 3; // tomorrow
                else if (t.DueDate.Value <= soonCutoff) dateBonus = 2;       // within 7 days
            }

            // Completed tasks should not be "next actions"
            if (t.Completed) return 0;

            return priorityScore + dateBonus;
        }

        TaskCard ToCard(TaskItem t) =>
            new(
                t.Id,
                t.Title,
                t.Completed,
                t.DueDate,
                t.Priority,
                t.Context,
                Score(t),
                t.CreatedAtUtc,
                t.UpdatedAtUtc
            );

        var active = tasks.Where(t => !t.Completed).ToList();

        var overdue = active
            .Where(t => t.DueDate is not null && t.DueDate.Value < today)
            .OrderByDescending(Score)
            .ThenBy(t => t.DueDate)
            .Select(ToCard)
            .ToList();

        var dueToday = active
            .Where(t => t.DueDate is not null && t.DueDate.Value == today)
            .OrderByDescending(Score)
            .Select(ToCard)
            .ToList();

        var dueSoon = active
            .Where(t => t.DueDate is not null && t.DueDate.Value > today && t.DueDate.Value <= soonCutoff)
            .OrderBy(t => t.DueDate)
            .ThenByDescending(Score)
            .Select(ToCard)
            .ToList();

        var nextActions = active
            .OrderByDescending(Score)
            .ThenBy(t => t.DueDate is null) // due date tasks come first
            .ThenBy(t => t.DueDate)
            .Take(3)
            .Select(ToCard)
            .ToList();

        var counts = new Counts(
            Total: tasks.Count,
            Active: tasks.Count(t => !t.Completed),
            Completed: tasks.Count(t => t.Completed)
        );

        return Ok(new DashboardResponse(overdue, dueToday, dueSoon, nextActions, counts));
    }
}