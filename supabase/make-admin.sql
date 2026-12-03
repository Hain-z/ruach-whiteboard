-- Run in the Supabase SQL Editor after signing up in the app.
-- Replace the address with your own. The result must show exactly one row.
update public.accounts
set is_admin = true, approval_status = 'approved'
where email = lower('YOUR_EMAIL@example.com')
returning email, name, is_admin, approval_status;
