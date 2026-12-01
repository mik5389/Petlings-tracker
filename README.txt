Petlings four-farm update (Land, Sea, Space, Sky)

1. Back up your current database and GitHub repository.
2. In the CORRECT Petlings Supabase project, run 01_space_and_sky_farms.sql. If you already ran the earlier Space SQL, this expands the constraints to include Sky.
3. Replace index.html in repository root. Replace assets/02-supabase.js, assets/personal-sync.js, assets/farm-ui.js.
4. Commit all four GitHub files together.
5. Test Land/Sea inventory, Space inventory/discovery, and empty Sky farm; verify cloud sync on a noncritical account first.

Internal identifiers stay main, sea, space, sky. Sky is configured as a merge farm provisionally. No Sky pets or recipes are invented.

IMPORTANT: The existing code has not been end-to-end tested against your live Supabase project. Backups and staged verification are strongly recommended.
