# Avoeline — Project Memory for Claude Code

Avoeline is an event management SaaS by **Aroxes** (founder: Sheharyar Rana). Events and hackathons share one entity (`isHackathon` flag). Full history, decisions, open bugs and the document index are in `docs/PROJECT_CONTEXT.md` — read it before large tasks.

## Stack
Next.js (App Router, TypeScript, Tailwind) · Supabase (Postgres, Auth, Storage, Realtime; migrated from Firebase, no data migrated) · Vercel today, moving to a self-hosted Hostinger KVM 4 VPS (Docker, Caddy, Redis, workers) — see `plans/2026-12-06-modular-multi-tenant-platform.md` · Resend (platform mail) · Google OAuth connections (Gmail send, Calendar, Drive) · Gemini API · Vitest, Playwright, k6, ZAP, Mailpit, Postman CLI · GitHub Actions.

## Tenant model
SaaS owner → departments → clubs; organizers and vendors. Access via `can()`, `hasModuleAccess()`, `access_grants`, feature overrides and plan gating (Vendor Store, Ushers, AI Designer can be excluded from a plan).

## How to work
- Read the relevant spec in `docs/` first; `docs/ENGINEERING_RULES.md` and its Definition of Done apply to every change.
- Small, reviewable changes. Run typecheck, lint and tests before saying done.
- Use shared components and theme tokens only. All colors come from `src/styles/theme.tokens.json` (generates `src/styles/theme.css`; change the theme with `npm run theme:apply -- DESIGN.md`), shared UI from `src/shared_components/ui` — see `docs/architecture/theme.md`; no hardcoded colors.
- Never ask for, print or commit secrets. Never put secrets in prompts.
- Ask before destructive DB or migration changes. Migrations are additive and reviewed.

## Non-negotiable product rules
1. **Email origin.** Platform mail (account, billing, system) goes via Resend from notifications@/events@/billing@aroxes.com, Reply-To info@aroxes.com. Organizer-initiated mail (to attendees, judges, access invites) goes ONLY through the organizer's connected Google account (Gmail `gmail.send`). No SMTP.
2. **Never email passwords** or secrets.
3. **Registration data belongs to the organizer.** Platform only gets opt-in consent for its own marketing. No hidden attendee-data exports.
4. **Server decides** pricing, offers, capacity, gating and registration state. Use `getRegistrationState()` as the single source. One offer per registration.
5. **QR codes and certificate PDFs are rendered on demand, never stored.** Certificates are JSON templates with small embedded assets.
6. **Files policy** (changed 2026-12-06). All files live in the tenant's own Supabase storage under `tenants/{tenant_id}/…`, counted against the plan's storage quota; public images compressed. Nothing goes to the organizer's Drive until they connect Google and explicitly run "Back up to my Drive", which copies an organized folder tree.
7. **Google scopes** limited to `openid email profile`, `gmail.send`, `calendar.events`, `drive.file`. PKCE + one-time state; refresh tokens AES-256-GCM encrypted.
8. **Plan gating** always through `hasModuleAccess()`.
9. **Removed features — do not reintroduce:** online mode, mentors, announcements, judging rubric, separate leaderboard (use per-competition scoreboard), competitors tab, competition type dropdown (use a CTF checkbox), roster locks/submission deadline fields on add-competition.
10. **Short codes** `AVO-XXXXXX` for human use; long token for tickets. CTF flags stored hashed.
11. **Marketing claims** must match what is actually shipped; mark unbuilt items as "coming soon".

## Testing and safety
- Real test emails limited to: sheharyarrana2003@gmail.com, eventflow355@gmail.com, muhammadsheharyarshahzadrana@gmail.com; avoeline@gmail.com for Google. Everything else goes to Mailpit.
- Google sign-in in tests uses a manually created session only.
- Load/security testing only against local or staging, never production.

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- help_level: **MEDIUM** (chosen by the owner on 2026-12-13).
- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion
<!-- END AWS Agent Toolkit rules -->
