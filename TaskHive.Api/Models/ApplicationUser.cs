using Microsoft.AspNetCore.Identity;

namespace TaskHive.Api.Models;

public class ApplicationUser : IdentityUser
{
	// Identity already gives Email, PasswordHash, etc.
}