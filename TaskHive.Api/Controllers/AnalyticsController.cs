using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TaskHive.Api.Data;
using TaskHive.Api.Models;

namespace TaskHive.Api.Controllers;

[ApiController]
[Route("api/analytics")]
[Authorize]
public class AnalyticsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;

    public AnalyticsController(AppDbContext db, UserManager<ApplicationUser> userManager)
    {
        _db = db;
        _userManager = userManager;
    }

    private async Task<string> CurrentUserId()
    {
        var user = await _userManager.GetUserAsync(User);
        return user!.Id;
    }

    [HttpGet("summary")]
    public async Task<IActionResult> Summary([FromQuery] int days = 14)
    {
        days = Math.Clamp(days, 7, 90);

        var userId = await CurrentUserId();
        var from = DateTime.UtcNow.Date.AddDays(-days + 1);

        var tasks = await _db.Tasks.AsNoTracking()
            .Where(t => t.UserId == userId)
            .ToListAsync();

        var completed = tasks.Where(t => t.CompletedAtUtc != null && t.CompletedAtUtc >= from).ToList();

        var byDay = completed
            .GroupBy(t => t.CompletedAtUtc!.Value.Date)
            .ToDictionary(g => g.Key, g => g.Count());

        var series = Enumerable.Range(0, days)
            .Select(i =>
            {
                var day = from.AddDays(i).Date;
                byDay.TryGetValue(day, out var c);
                return new { day = day.ToString("yyyy-MM-dd"), completed = c };
            })
            .ToList();

        return Ok(new
        {
            days,
            totals = new
            {
                total = tasks.Count,
                active = tasks.Count(t => !t.Completed),
                completed = tasks.Count(t => t.Completed)
            },
            completedPerDay = series
        });
    }
}