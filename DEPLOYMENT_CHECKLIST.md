# Deployment Checklist

## Build
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run test:e2e`

## Supabase
- [ ] Apply all migrations in `supabase/migrations`.
- [ ] Confirm RLS is enabled on every public table.
- [ ] Set auth redirect URLs for production domain.
- [ ] Create storage buckets and policies if file storage is enabled.
- [ ] Confirm service role key is only used server-side.

## Environment variables
- [ ] `NEXT_PUBLIC_SUPABASE_URL`
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY`
- [ ] `AI_DEFAULT_PROVIDER`
- [ ] `AI_DEFAULT_MODEL`
- [ ] Provider keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`)
- [ ] Rate limit settings

## Vercel
- [ ] Import project without deploying.
- [ ] Set all environment variables in Vercel.
- [ ] Confirm Node.js version matches project.
- [ ] Confirm build command is `npm run build`.
- [ ] Confirm output is Next.js.

## Service worker and offline
- [ ] Verify manifest and icons load.
- [ ] Verify offline page loads after first visit.
- [ ] Verify downloaded lessons load offline.
- [ ] Verify local notes remain after refresh.

## Device checks
- [ ] Windows Chrome
- [ ] Windows Edge
- [ ] iPhone Safari
- [ ] iPad Safari

## Final approval
- [ ] Review all changes.
- [ ] Approve deployment and GitHub push.