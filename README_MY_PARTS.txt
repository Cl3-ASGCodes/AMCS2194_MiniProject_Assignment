ACG Platform - My Assigned Parts
================================

Included work:
- Module 1: User Profile & Multi-Ethnic Localization
- Module 7: Reporting System
- Extra: Customisable Landing Pages

Changes in this revision:
1. Landing page preference is now applied once per signed-in browser session.
   Opening Home repeatedly no longer redirects the user every time. Logging out
   clears the per-session flag so the next login can apply the preference again.
2. Added GET /api/v1/users/me/age-access to report the signed-in user's age eligibility
   using their saved birth date and country-specific minimum age.
3. Added unit tests for age calculation and mature-age eligibility.

Important integration notes:
- The existing ageGate middleware is available for future mature-content routes.
  There are currently no mature-content reader routes in the base project to guard.
  When those routes are added, apply requireMatureAccess() to those routes.
- Run database migrations in the existing project before testing a fresh database:
  sudo docker compose -f docker-compose.dev.yml exec backend npm run migrate
- Do not replace package.json, .env, docker-compose files, or the team's other modules.

Apply:
1. Extract this ZIP.
2. Copy the extracted frontend/ and backend/ folders into the ROOT of the team's
   existing repository, merging folders and replacing same-named files.
3. Review the Git diff in VS Code before committing.
4. Run backend tests and frontend build in the team's environment.

This ZIP contains source files only. It has not been run against the team's live
GitHub repository or their exact database. Verify the Git diff and tests before push.
