using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TaskHive.Api.Data;
using TaskHive.Api.Models;

namespace TaskHive.Api.Controllers;

[ApiController]
[Route("api/reminders")]
[Authorize]
public class RemindersController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;

    public RemindersController(AppDbContext db, UserManager<ApplicationUser> userManager)
    {
        _db = db;
        _userManager = userManager;
    }

    private async Task<string> CurrentUserId()
    {
        var user = await _userManager.GetUserAsync(User);
        return user!.Id;
    }

    [HttpGet("due")]
    public async Task<IActionResult> GetDue()
    {
        var userId = await CurrentUserId();
        var now = DateTime.UtcNow;

        var due = await _db.Tasks.AsNoTracking()
            .Where(t => t.UserId == userId && !t.Completed && t.ReminderAtUtc != null && t.ReminderAtUtc <= now)
            .OrderBy(t => t.ReminderAtUtc)
            .Take(20)
            .Select(t => new
            {
                t.Id,
                t.Title,
                t.ReminderAtUtc,
                t.DueDate,
                t.Priority,
                t.Tags
            })
            .ToListAsync();

        return Ok(due);
    }
}